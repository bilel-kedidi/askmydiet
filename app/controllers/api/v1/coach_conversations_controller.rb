module Api
  module V1
    class CoachConversationsController < BaseController
      PAGE = 50

      # The user's ongoing chat, newest page first (client reverses). `before` = ISO timestamp for older pages.
      def show
        conversation = Conversation.current_for(current_user)
        scope = conversation.messages.includes(:plan_change_proposals, :recipes).order(created_at: :desc)
        scope = scope.where(created_at: ...Time.iso8601(params[:before])) if params[:before]
        messages = scope.limit(PAGE + 1).to_a
        has_more = messages.size > PAGE

        render json: {
          id: conversation.id,
          safety_mode: current_user.coach_safety_mode?,
          has_more: has_more,
          data: JSON.parse(MessageResource.new(messages.first(PAGE).reverse).serialize)
        }
      rescue ArgumentError
        render_error("bad_request", "Invalid before timestamp", status: :bad_request)
      end

      # Permanently deletes the whole chat history (messages, summary, pending proposals' links).
      def destroy
        current_user.conversations.destroy_all
        current_user.plan_change_proposals.pending.destroy_all
        head :no_content
      end
    end
  end
end
