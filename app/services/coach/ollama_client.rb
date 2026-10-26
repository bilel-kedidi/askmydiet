require "net/http"

module Coach
  # Raised by any model client when the model can't be reached or refuses the request.
  class LlmError < StandardError; end

  # Talks to a local Ollama server (https://ollama.com) with the same interface and the same Anthropic-style message
  # shapes as Coach::LlmClient, so the chat, tools, estimator and summariser work on either unchanged.
  # Selected by a model name starting with "ollama:" (e.g. COACH_MODEL=ollama:gemma4:latest).
  #
  # Notes: Ollama's default context window is small, so num_ctx is raised (OLLAMA_NUM_CTX); tool calls arrive whole
  # rather than as streamed JSON; there is no prompt caching and no cost.
  class OllamaClient
    Block = Struct.new(:type, :text, :id, :name, :input, keyword_init: true)

    NUM_CTX = Integer(ENV.fetch("OLLAMA_NUM_CTX", 8192))

    def initialize(host: ENV.fetch("OLLAMA_HOST", "http://localhost:11434"), read_timeout: 300)
      @uri = URI(host)
      @read_timeout = read_timeout
    end

    # Streams text deltas to the block; returns a Coach::LlmClient::Response whose content blocks can be replayed as-is.
    def stream(system:, messages:, model:, tools: [], max_tokens: 4096, effort: nil)
      text = +""
      calls = []
      final = nil

      post_ndjson(request_body(system, messages, tools, model, max_tokens, stream: true)) do |chunk|
        message = chunk["message"] || {}
        if message["content"].to_s.length.positive?
          text << message["content"]
          yield message["content"] if block_given?
        end
        calls.concat(Array(message["tool_calls"]))
        final = chunk if chunk["done"]
      end
      build_response(model, text, calls, final)
    end

    # One-shot completion. `output_schema` (a JSON Schema hash) makes Ollama constrain the reply to that shape.
    def complete(system:, messages:, model:, max_tokens: 1024, effort: nil, output_schema: nil)
      body = request_body(system, messages, [], model, max_tokens, stream: false)
      body[:format] = output_schema if output_schema
      json = post_json(body)
      build_response(model, json.dig("message", "content").to_s, Array(json.dig("message", "tool_calls")), json)
    end

    private

    # --- request ----------------------------------------------------------------------------------------------------

    def request_body(system, messages, tools, model, max_tokens, stream:)
      body = {
        model: model, stream: stream, messages: convert(system, messages),
        options: { num_predict: max_tokens, num_ctx: NUM_CTX }, keep_alive: ENV.fetch("OLLAMA_KEEP_ALIVE", "30m")
      }
      body[:tools] = tools.map { |t| { type: "function", function: { name: t[:name], description: t[:description], parameters: t[:input_schema] } } } if tools.any?
      think = think_setting(model)
      body[:think] = think unless think.nil?
      body
    end

    # A coach that "texts" shouldn't spend most of its time reasoning: on models that support thinking it is turned off
    # by default (a one-line reply drops from ~16s to ~1s on a laptop). OLLAMA_THINK=true|false overrides this.
    def think_setting(model)
      explicit = ENV["OLLAMA_THINK"]
      return explicit == "true" if explicit.present?

      thinking_model?(model) ? false : nil
    end

    THINKING_MODELS = Concurrent::Map.new

    def thinking_model?(model)
      THINKING_MODELS.compute_if_absent("#{@uri}|#{model}") do
        response = http.request(Net::HTTP::Post.new("/api/show", "Content-Type" => "application/json").tap { |r| r.body = { model: model }.to_json })
        response.is_a?(Net::HTTPSuccess) && Array(JSON.parse(response.body)["capabilities"]).include?("thinking")
      rescue StandardError
        false # unknown: don't send the setting
      end
    end

    # Anthropic-style system blocks and messages -> Ollama chat messages.
    def convert(system, messages)
      out = []
      system_text = Array(system).map { |b| get(b, :text) || b }.select { |t| t.is_a?(String) }.join("\n\n")
      out << { role: "system", content: system_text } if system_text.present?
      tool_names = {}

      messages.each do |message|
        role = get(message, :role).to_s
        content = get(message, :content)
        next out << { role: role, content: content } if content.is_a?(String)

        blocks = Array(content)
        if role == "assistant"
          texts = blocks.select { |b| get(b, :type).to_s == "text" }.map { |b| get(b, :text) }
          uses = blocks.select { |b| get(b, :type).to_s == "tool_use" }
          uses.each { |u| tool_names[get(u, :id)] = get(u, :name) }
          msg = { role: "assistant", content: texts.join }
          msg[:tool_calls] = uses.map { |u| { function: { name: get(u, :name), arguments: (get(u, :input) || {}).to_h } } } if uses.any?
          out << msg
        else
          blocks.each do |b|
            case get(b, :type).to_s
            when "tool_result" then out << { role: "tool", tool_name: tool_names[get(b, :tool_use_id)], content: get(b, :content).to_s }
            end
          end
          texts = blocks.select { |b| get(b, :type).to_s == "text" }.map { |b| get(b, :text) }
          images = blocks.select { |b| get(b, :type).to_s == "image" }.map { |b| get(get(b, :source), :data) }
          out << { role: "user", content: texts.join("\n"), **(images.any? ? { images: images } : {}) } if texts.any? || images.any?
        end
      end
      out
    end

    def get(obj, key)
      return obj[key] || obj[key.to_s] if obj.is_a?(Hash)

      obj.respond_to?(key) ? obj.public_send(key) : nil
    end

    # --- http -------------------------------------------------------------------------------------------------------

    def post_json(body)
      response = http.request(request(body))
      raise_for_status!(response)
      JSON.parse(response.body)
    rescue *NETWORK_ERRORS => e
      raise unreachable(e)
    end

    def post_ndjson(body)
      buffer = +""
      http.request(request(body)) do |response|
        raise_for_status!(response)
        response.read_body do |data|
          buffer << data
          while (line = buffer.slice!(/\A.*\n/))
            yield JSON.parse(line) unless line.strip.empty?
          end
        end
      end
      yield JSON.parse(buffer) unless buffer.strip.empty?
    rescue *NETWORK_ERRORS => e
      raise unreachable(e)
    end

    NETWORK_ERRORS = [ Errno::ECONNREFUSED, Errno::ECONNRESET, SocketError, Net::OpenTimeout, Net::ReadTimeout, EOFError ].freeze

    def http
      Net::HTTP.new(@uri.host, @uri.port).tap do |h|
        h.use_ssl = @uri.scheme == "https"
        h.open_timeout = 5
        h.read_timeout = @read_timeout
      end
    end

    def request(body)
      Net::HTTP::Post.new("/api/chat", "Content-Type" => "application/json").tap { |r| r.body = body.to_json }
    end

    def raise_for_status!(response)
      return if response.is_a?(Net::HTTPSuccess)

      message = (JSON.parse(response.body)["error"] rescue nil) || "HTTP #{response.code}"
      raise LlmError, "Ollama: #{message}"
    end

    def unreachable(error)
      LlmError.new("Can't reach Ollama at #{@uri} (#{error.class}). Is it running?")
    end

    # --- response ---------------------------------------------------------------------------------------------------

    def build_response(model, text, calls, final)
      text = text.gsub(%r{<think>.*?</think>}m, "").strip if text.include?("<think>")
      blocks = []
      blocks << Block.new(type: :text, text: text) if text.present?
      calls.each do |call|
        fn = call["function"] || {}
        blocks << Block.new(type: :tool_use, id: "call_#{SecureRandom.hex(6)}", name: fn["name"], input: parse_arguments(fn["arguments"]))
      end

      stop = if calls.any? then :tool_use
      elsif final&.dig("done_reason") == "length" then :max_tokens
      else :end_turn
      end
      LlmClient::Response.new(content: blocks, stop_reason: stop, model: "#{LlmClient::OLLAMA_PREFIX}#{model}",
                              usage: { input_tokens: final&.dig("prompt_eval_count").to_i, output_tokens: final&.dig("eval_count").to_i,
                                       cache_read_tokens: 0, cache_creation_tokens: 0 })
    end

    def parse_arguments(args)
      return args.to_h if args.respond_to?(:to_h) && !args.is_a?(String)

      JSON.parse(args.to_s)
    rescue JSON::ParserError
      {}
    end
  end
end
