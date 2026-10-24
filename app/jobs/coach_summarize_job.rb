class CoachSummarizeJob < ApplicationJob
  queue_as :default

  def perform(conversation_id, llm: Coach::LlmClient.new)
    conversation = Conversation.find_by(id: conversation_id)
    Coach::Summarizer.new(conversation, llm: llm).call if conversation
  end
end
