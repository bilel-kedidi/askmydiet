module Api
  module V1
    class CoachConversationsController < BaseController
      PAGE = 50
      HISTORY_LIMIT = 100

      # A chat, newest page first (client reverses). Without `conversation_id` it is the user's current chat.
      # `before` = ISO timestamp for older pages.
      def show
        conversation = Conversation.for(current_user, params[:conversation_id])
        render json: page_for(conversation)
      rescue ArgumentError
        render_error("bad_request", "Invalid before timestamp", status: :bad_request)
      end

      # Past chats, most recent first. Empty chats are left out.
      def index
        current_id = Conversation.current_for(current_user).id
        chats = current_user.conversations.with_messages.order(Arel.sql("conversations.last_message_at DESC NULLS LAST")).limit(HISTORY_LIMIT)
        render json: { data: chats.map { |c| summary(c, current_id) } }
      end

      # "New chat": an empty conversation that becomes the current one.
      def create
        conversation = Conversation.start_new_for(current_user)
        render json: page_for(conversation), status: :created
      end

      # Deletes one chat and its messages. Deleting the current chat just makes the next newest one current.
      def destroy_one
        conversation = current_user.conversations.find(params[:id])
        conversation.destroy!
        head :no_content
      end

      # Permanently deletes the whole chat history (messages, summary, pending proposals' links).
      def destroy
        current_user.conversations.destroy_all
        current_user.plan_change_proposals.pending.destroy_all
        head :no_content
      end

      private

      def page_for(conversation)
        scope = conversation.messages.includes(:plan_change_proposals, :recipes).order(created_at: :desc)
        scope = scope.where(created_at: ...Time.iso8601(params[:before])) if params[:before]
        messages = scope.limit(PAGE + 1).to_a

        {
          id: conversation.id,
          safety_mode: current_user.coach_safety_mode?,
          has_more: messages.size > PAGE,
          data: JSON.parse(MessageResource.new(messages.first(PAGE).reverse).serialize)
        }
      end

      def summary(conversation, current_id)
        first = conversation.messages.where(role: "user").order(:created_at).first
        {
          id: conversation.id,
          title: conversation.title.presence || first&.content.to_s.squish.truncate(Conversation::TITLE_LENGTH),
          last_message_at: conversation.last_message_at,
          current: conversation.id == current_id
        }
      end
    end
  end
end
