class CoachUsage < ApplicationRecord
  # USD per million tokens == micro-USD per token. Keep in sync with Anthropic pricing.
  PRICES = {
    "claude-opus-5-5" => { input: 4.0, output: 20.0, cache_read: 0.2, cache_write: 5.0 },
    "claude-sonnet-5-5" => { input: 2.0, output: 10.0, cache_read: 0.2, cache_write: 2.5 },
    "claude-haiku-5-5" => { input: 0.1, output: 0.5, cache_read: 0.01, cache_write: 0.125 }
  }.freeze

  belongs_to :user
  belongs_to :conversation, optional: true

  scope :since, ->(time) { where(created_at: time..) }

  def self.cost_micros(model, input:, output:, cache_read: 0, cache_write: 0)
    return 0 if model.to_s.start_with?(Coach::LlmClient::OLLAMA_PREFIX) # local models cost nothing per call

    p = PRICES[model.to_s] || PRICES.fetch("claude-opus-5-5") # unknown model: assume the most expensive
    ((input * p[:input]) + (output * p[:output]) + (cache_read * p[:cache_read]) + (cache_write * p[:cache_write])).round
  end

  def self.record!(user:, conversation:, purpose:, model:, usage:)
    input = usage[:input_tokens].to_i
    output = usage[:output_tokens].to_i
    cache_read = usage[:cache_read_tokens].to_i
    cache_write = usage[:cache_creation_tokens].to_i
    create!(user: user, plan: user.effective_plan, conversation: conversation, purpose: purpose, model: model.to_s, input_tokens: input,
            output_tokens: output, cache_read_tokens: cache_read, cache_creation_tokens: cache_write,
            cost_micros: cost_micros(model, input: input, output: output, cache_read: cache_read, cache_write: cache_write))
  end
end
