module Coach
  # Folds old messages into conversation.summary so requests stay small.
  class Summarizer
    KEEP_RECENT = 12

    def initialize(conversation, llm: LlmClient.new)
      @conversation = conversation
      @llm = llm
    end

    def call
      scope = @conversation.messages.complete.order(:created_at)
      scope = scope.where("created_at > ?", @conversation.summarized_through_at) if @conversation.summarized_through_at
      old = scope.to_a[0...-KEEP_RECENT] || []
      return if old.empty?

      transcript = old.map { |m| "#{m.role == 'user' ? 'User' : 'Coach'}: #{m.content}" }.join("\n")
      prompt = "Previous summary:\n#{@conversation.summary.presence || '(none)'}\n\nOlder messages:\n#{transcript}"
      response = @llm.complete(system: Prompts::SUMMARY, messages: [ { role: "user", content: prompt } ])
      CoachUsage.record!(user: @conversation.user, conversation: @conversation, purpose: "summary", model: response.model, usage: response.usage)

      summary = response.content.select { |b| b.type == :text }.map(&:text).join.strip
      @conversation.update!(summary: summary, summarized_through_at: old.last.created_at) if summary.present?
    end
  end
end
