module Coach
  # Thin wrapper over the Anthropic SDK so the rest of the coach (and the specs) never touch it directly.
  class LlmClient
    Response = Struct.new(:content, :stop_reason, :usage, :model, keyword_init: true)

    DEFAULT_MODEL = ENV.fetch("COACH_MODEL", "claude-opus-5-5")
    SUMMARY_MODEL = ENV.fetch("COACH_SUMMARY_MODEL", "claude-haiku-5-5")
    EFFORT = ENV.fetch("COACH_EFFORT", "medium")

    def initialize(client: nil)
      @client = client
    end

    # Streams text deltas to the block; returns the final Response (content blocks can be replayed as-is).
    def stream(system:, messages:, tools: [], model: DEFAULT_MODEL, max_tokens: 4096, effort: EFFORT)
      params = base_params(system, messages, tools, model, max_tokens, effort)
      stream = client.messages.stream(**params)
      stream.each { |event| yield event.text if block_given? && event.type == :text }
      build_response(stream.accumulated_message)
    end

    # output_schema: a JSON Schema hash; the reply is then guaranteed to be JSON matching it.
    def complete(system:, messages:, model: SUMMARY_MODEL, max_tokens: 1024, effort: "low", output_schema: nil)
      params = base_params(system, messages, [], model, max_tokens, effort)
      params[:output_config][:format_] = { type: :json_schema, schema: output_schema } if output_schema
      build_response(client.messages.create(**params))
    end

    private

    def client = @client ||= Anthropic::Client.new

    def base_params(system, messages, tools, model, max_tokens, effort)
      { model: model.to_sym, max_tokens: max_tokens, system_: system, messages: messages, output_config: { effort: effort.to_sym } }
        .merge(tools.any? ? { tools: tools } : {})
    end

    def build_response(message)
      u = message.usage
      Response.new(
        content: message.content, stop_reason: message.stop_reason, model: message.model.to_s,
        usage: { input_tokens: u.input_tokens, output_tokens: u.output_tokens,
                 cache_read_tokens: u.cache_read_input_tokens, cache_creation_tokens: u.cache_creation_input_tokens }
      )
    end
  end
end
