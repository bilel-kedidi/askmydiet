module Coach
  # Thin wrapper over the Anthropic SDK so the rest of the coach (and the specs) never touch it directly.
  class LlmClient
    Response = Struct.new(:content, :stop_reason, :usage, :model, keyword_init: true)

    # Models named "ollama:<name>" run on a local Ollama server instead of the Anthropic API.
    OLLAMA_PREFIX = "ollama:"

    DEFAULT_MODEL = ENV.fetch("COACH_MODEL", "claude-sonnet-5-5")
    SUMMARY_MODEL = ENV.fetch("COACH_SUMMARY_MODEL", "claude-haiku-5-5")
    EFFORT = ENV.fetch("COACH_EFFORT", "medium")

    # Seconds one attempt may take from start to finish (for a stream, until its last event). The SDK's own default is
    # 600 s with 2 retries, long enough for a hung call to hold a web or job thread for many minutes.
    STREAM_TIMEOUT = 120
    COMPLETE_TIMEOUT = 60
    MAX_RETRIES = 1

    def initialize(client: nil, ollama: nil)
      @client = client
      @ollama = ollama
    end

    # Streams text deltas to the block; returns the final Response (content blocks can be replayed as-is).
    def stream(system:, messages:, tools: [], model: DEFAULT_MODEL, max_tokens: 16_000, effort: EFFORT, &block)
      return ollama.stream(system: system, messages: messages, tools: tools, model: local_name(model), max_tokens: max_tokens, &block) if local?(model)

      params = base_params(system, messages, tools, model, max_tokens, effort)
      # With tools one reply can take several calls, each repeating everything before it. This second cache point (the
      # first is on the static rules) is placed by the API on the last block and moves forward with every step, so a
      # step reads the previous one's prompt from the cache. A reply with no tool step pays a small cache write for
      # nothing: compare cache_read_tokens and cache_creation_tokens in coach_usages.
      params[:cache_control] = { type: :ephemeral } if tools.any?
      stream = client.messages.stream(**params, request_options: request_options(STREAM_TIMEOUT, MAX_RETRIES))
      stream.each { |event| yield event.text if block_given? && event.type == :text }
      build_response(stream.accumulated_message)
    end

    # output_schema: a JSON Schema hash; the reply is then guaranteed to be JSON matching it.
    def complete(system:, messages:, model: SUMMARY_MODEL, max_tokens: 1024, effort: "low", output_schema: nil,
                 timeout: COMPLETE_TIMEOUT, max_retries: MAX_RETRIES)
      if local?(model)
        return ollama.complete(system: system, messages: messages, model: local_name(model), max_tokens: max_tokens, output_schema: output_schema)
      end

      params = base_params(system, messages, [], model, max_tokens, effort)
      params[:output_config][:format_] = { type: :json_schema, schema: output_schema } if output_schema
      build_response(client.messages.create(**params, request_options: request_options(timeout, max_retries)))
    end

    private

    def local?(model) = model.to_s.start_with?(OLLAMA_PREFIX)
    def local_name(model) = model.to_s.delete_prefix(OLLAMA_PREFIX)
    def ollama = @ollama ||= OllamaClient.new

    def client = @client ||= Anthropic::Client.new

    def request_options(timeout, max_retries) = { timeout: timeout.to_f, max_retries: max_retries }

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
