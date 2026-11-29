module Coach
  # One user turn: safety screen -> persist -> (LLM + tool loop, streaming) -> persist reply.
  # `emit` receives (type, payload) for :delta, :tool and :proposal events.
  class Chat
    MAX_STEPS = 6
    HISTORY_LIMIT = 24
    SUMMARIZE_AFTER = 40
    STREAM_RETRIES = 1
    COMPLETE_STOPS = %i[end_turn tool_use stop_sequence].freeze
    RETRY_DELAY = 1 # seconds

    def initialize(user:, conversation:, llm: LlmClient.new, now: Time.current)
      @user = user
      @conversation = conversation
      @llm = llm
      @now = now
      @tool_events = []
      @proposals = []
      @recipes = []
    end

    # Synchronous entry point: saves the user's message, then answers it.
    def reply(text, &emit)
      respond(@conversation.messages.create!(role: "user", content: text), &emit)
    end

    # Answers an already-saved user message. With `assistant` (a "streaming" placeholder row, used by the background
    # job) that row is filled in; otherwise a new assistant message is created.
    def respond(user_message, assistant: nil, &emit)
      @emit = emit || ->(*) { }
      @assistant = assistant
      text = user_message.content
      @reply_language = LanguageDetector.detect(text)
      @model = RateLimiter.new(@user, now: @now).coach_model

      screen = SafetyScreen.match(text, prefer: @user.locale)
      case screen&.level
      when :crisis
        @user.enter_coach_safety_mode!
        return finish(Texts.crisis_reply(screen.locale), kind: "safety", stream: true)
      when :distress
        @user.enter_coach_safety_mode!
      end

      safe = @user.coach_safety_mode?
      answer = run_model(safe, user_message)
      finish(answer.presence || Texts.fallback_reply(@user.locale), kind: safe ? "safety" : "chat", stream: answer.blank?)
    ensure
      enqueue_summary
    end

    private

    def run_model(safe, user_message)
      system = system_blocks(safe)
      tools = Tools::DEFINITIONS # wellbeing mode keeps every ability; only the rules get gentler
      tool_runner = Tools.new(@user)
      messages = history(user_message)
      text = +""

      MAX_STEPS.times do
        response = stream_step(system, messages, tools, text)
        record_usage(response)

        tool_uses = response.content.select { |b| b.type == :tool_use }
        return text.strip if response.stop_reason != :tool_use || tool_uses.empty?

        bad_inputs = repair_tool_inputs(tool_uses)

        text << "\n\n" unless text.empty? # separate pre-tool text from the post-tool answer
        messages << { role: "assistant", content: response.content }
        messages << { role: "user", content: tool_uses.map { |use| bad_inputs.include?(use.id) ? invalid_input_result(use) : tool_result(tool_runner, use) } }
      end
      text.strip
    end

    # One model call. If the stream dies part-way (network blip, overload), the half-written step is dropped and the
    # call is retried once: tools only run after a step completes, so nothing is executed twice.
    def stream_step(system, messages, tools, text)
      keep = text.length
      attempts = 0
      begin
        response = @llm.stream(system: system, messages: messages, tools: tools, model: @model || PlanLimits.for(@user).coach_model) do |delta|
          text << delta
          @emit.call(:delta, text: delta)
        end
        # The model can stop mid-sentence (refusal, token limit, ...): never accept that as a finished answer.
        unless COMPLETE_STOPS.include?(response.stop_reason&.to_sym)
          raise LlmError, "model stopped early (stop_reason=#{response.stop_reason.inspect}, #{text.length - keep} chars)"
        end

        response
      rescue StandardError => e
        raise if (attempts += 1) > STREAM_RETRIES

        Rails.logger.warn("Coach stream interrupted, retrying: #{e.class}: #{e.message}")
        text.slice!(keep..)
        @emit.call(:reset, text: text.dup)
        sleep(RETRY_DELAY)
        retry
      end
    end

    # The SDK leaves a tool call's input as a raw String when the model's JSON is malformed (typically cut off). Decode
    # what can be decoded; for the rest put an empty object back (the API rejects a String there when the block is
    # replayed) and report their ids so the model is told to try again.
    def repair_tool_inputs(tool_uses)
      tool_uses.each_with_object([]) do |use, bad|
        next unless use.input.is_a?(String)

        parsed = begin
          JSON.parse(use.input.presence || "{}")
        rescue JSON::ParserError
          nil
        end
        if parsed.is_a?(Hash)
          use.input = parsed
        else
          Rails.logger.warn("Coach tool call #{use.name} had malformed JSON input (#{use.input.length} chars)")
          use.input = {}
          bad << use.id
        end
      end
    end

    def invalid_input_result(use)
      { type: "tool_result", tool_use_id: use.id, is_error: true,
        content: { ok: false, error: "The arguments of this call were not valid JSON (probably cut off). Call #{use.name} again with complete, valid arguments." }.to_json }
    end

    def tool_result(runner, use)
      result = runner.execute(use.name, use.input)
      if result.event
        event = result.event.merge(name: result.event[:name] || use.name)
        @tool_events << event
        @emit.call(:tool, event)
      end
      @proposals << result.proposal if result.proposal
      @recipes << result.recipe if result.recipe
      { type: "tool_result", tool_use_id: use.id, content: result.payload.to_json, is_error: result.error.present? }
    end

    def finish(content, kind:, stream:)
      @emit.call(:delta, text: content) if stream
      attrs = { role: "assistant", content: content, kind: kind, tool_events: @tool_events, status: "complete", error_code: nil }
      message = @assistant ? @assistant.tap { |m| m.update!(attrs) } : @conversation.messages.create!(attrs)
      @proposals.each do |proposal|
        proposal.update!(message: message)
        @emit.call(:proposal, id: proposal.id, summary: proposal.summary)
      end
      @recipes.each { |recipe| recipe.update!(message: message) }
      message
    end

    # Static rules first (cached with the tool list), volatile context last.
    def system_blocks(safe)
      rules = safe ? "#{Prompts::SYSTEM}\n#{Prompts::WELLBEING}" : Prompts::SYSTEM
      [ { type: "text", text: rules, cache_control: { type: "ephemeral" } },
        { type: "text", text: "CONTEXT\n#{ContextBuilder.new(@user, conversation: @conversation, now: @now, reply_language: @reply_language).call}" } ]
    end

    # Text-only recent history; the current turn's tool loop is appended by run_model.
    def history(current)
      scope = @conversation.messages.complete.with_attached_photo.where.not(id: current.id).order(:created_at)
      scope = scope.where("created_at > ?", @conversation.summarized_through_at) if @conversation.summarized_through_at
      recent = scope.last(HISTORY_LIMIT).map { |m| { role: m.role, content: m.photo? ? "[The user attached a photo] #{m.content}" : m.content } }
      recent << { role: "user", content: current_content(current) }

      merged = recent.each_with_object([]) do |m, out|
        if out.last && out.last[:role] == m[:role]
          out.last[:content] = merge_content(out.last[:content], m[:content])
        else
          out << m.dup
        end
      end
      merged.unshift({ role: "user", content: "(earlier messages omitted)" }) if merged.first[:role] == "assistant"
      merged
    end

    # Only the current turn carries the actual picture (earlier ones are noted as text, to keep the cost down).
    def current_content(message)
      return message.content unless message.photo?

      blob = message.photo.blob
      text = message.content == Api::V1::CoachMessagesController::PHOTO_ONLY_TEXT ? "(The user sent a photo without a message.)" : message.content
      [ { type: "image", source: { type: "base64", media_type: blob.content_type, data: Base64.strict_encode64(blob.download) } },
        { type: "text", text: text } ]
    end

    def merge_content(a, b)
      return "#{a}\n\n#{b}" if a.is_a?(String) && b.is_a?(String)

      to_blocks(a) + to_blocks(b)
    end

    def to_blocks(content) = content.is_a?(String) ? [ { type: "text", text: content } ] : content

    def record_usage(response)
      CoachUsage.record!(user: @user, conversation: @conversation, purpose: "chat", model: response.model, usage: response.usage)
    end

    def enqueue_summary
      return unless @conversation.messages.complete.where("created_at > ?", @conversation.summarized_through_at || Time.at(0)).count > SUMMARIZE_AFTER

      CoachSummarizeJob.perform_later(@conversation.id)
    end
  end
end
