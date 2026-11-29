require "rails_helper"
require "socket"

# Exercises the real Anthropic SDK against a local fake of the streaming Messages API.
RSpec.describe Coach::LlmClient do
  SSE = [
    [ "message_start", { type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5", content: [], stop_reason: nil, stop_sequence: nil,
                                                          usage: { input_tokens: 10, output_tokens: 1, cache_read_input_tokens: 4, cache_creation_input_tokens: 2 } } } ],
    [ "content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } } ],
    [ "content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Hel" } } ],
    [ "content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "lo" } } ],
    [ "content_block_stop", { type: "content_block_stop", index: 0 } ],
    [ "content_block_start", { type: "content_block_start", index: 1, content_block: { type: "tool_use", id: "toolu_1", name: "log_meal", input: {} } } ],
    [ "content_block_delta", { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: "{\"name\":\"Egg\"," } } ],
    [ "content_block_delta", { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: "\"calories\":100}" } } ],
    [ "content_block_stop", { type: "content_block_stop", index: 1 } ],
    [ "message_delta", { type: "message_delta", delta: { stop_reason: "tool_use", stop_sequence: nil }, usage: { output_tokens: 20 } } ],
    [ "message_stop", { type: "message_stop" } ]
  ].freeze

  let(:bodies) { [] }
  let(:server) { TCPServer.new("127.0.0.1", 0) }
  let(:sdk_client) { Anthropic::Client.new(api_key: "test-key", base_url: "http://127.0.0.1:#{server.addr[1]}", max_retries: 0) }
  let(:llm) { described_class.new(client: sdk_client) }

  before do
    Thread.new do
      loop do
        socket = server.accept
        headers = +""
        headers << socket.gets until headers.end_with?("\r\n\r\n")
        length = headers[/content-length: (\d+)/i, 1].to_i
        bodies << JSON.parse(socket.read(length))
        body = SSE.map { |event, data| "event: #{event}\ndata: #{data.to_json}\n\n" }.join
        socket.write("HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nConnection: close\r\n\r\n#{body}")
        socket.close
      end
    rescue IOError
      nil
    end
  end

  after { server.close }

  let(:system) { [ { type: "text", text: "rules", cache_control: { type: "ephemeral" } }, { type: "text", text: "ctx" } ] }

  it "streams text deltas and returns tool_use blocks with parsed input and usage" do
    deltas = []
    response = llm.stream(system: system, messages: [ { role: "user", content: "hi" } ], tools: Coach::Tools::DEFINITIONS) { |t| deltas << t }

    expect(deltas).to eq(%w[Hel lo])
    expect(response.stop_reason).to eq(:tool_use)
    tool = response.content.find { |b| b.type == :tool_use }
    expect([ tool.id, tool.name, tool.input.to_h.deep_stringify_keys ]).to eq([ "toolu_1", "log_meal", { "name" => "Egg", "calories" => 100 } ])
    expect(response.usage).to eq(input_tokens: 10, output_tokens: 20, cache_read_tokens: 4, cache_creation_tokens: 2)
    expect(response.model).to eq("claude-opus-5-5")
  end

  it "sends the expected request, and can replay the assistant turn plus a tool_result" do
    first = llm.stream(system: system, messages: [ { role: "user", content: "hi" } ], tools: Coach::Tools::DEFINITIONS)
    messages = [ { role: "user", content: "hi" }, { role: "assistant", content: first.content },
                 { role: "user", content: [ { type: "tool_result", tool_use_id: "toolu_1", content: "{\"ok\":true}", is_error: false } ] } ]
    llm.stream(system: system, messages: messages, tools: Coach::Tools::DEFINITIONS)

    request = bodies.last
    expect(request).to include("model" => "claude-sonnet-5-5", "stream" => true)
    expect(request["output_config"]).to eq("effort" => "medium")
    expect(request["system"].first).to include("cache_control" => { "type" => "ephemeral" })
    expect(request["tools"].map { |t| t["name"] }).to include("propose_plan_change")
    assistant = request["messages"][1]["content"]
    expect(assistant.map { |b| b["type"] }).to eq(%w[text tool_use])
    expect(assistant.last).to include("id" => "toolu_1", "input" => { "name" => "Egg", "calories" => 100 })
    expect(request["messages"][2]["content"].first).to include("type" => "tool_result", "tool_use_id" => "toolu_1")
    expect(request).not_to have_key("temperature")
    expect(request).not_to have_key("thinking")
  end

  it "adds a moving cache point for the tool loop, next to the one on the static rules" do
    llm.stream(system: system, messages: [ { role: "user", content: "hi" } ], tools: Coach::Tools::DEFINITIONS)
    expect(bodies.last["cache_control"]).to eq("type" => "ephemeral")
    expect(bodies.last["system"].first).to include("cache_control")

    llm.stream(system: system, messages: [ { role: "user", content: "hi" } ])
    expect(bodies.last).not_to have_key("cache_control") # no tools, no second step to reuse it

    bodies.clear
    expect { llm.complete(system: "s", messages: [ { role: "user", content: "x" } ]) }.to raise_error(StandardError)
    expect(bodies.last).not_to have_key("cache_control")
  end

  it "sends a JSON schema as structured output format" do
    bodies.clear
    schema = { type: "object", additionalProperties: false, required: %w[a], properties: { a: { type: "string" } } }
    expect { llm.complete(system: "s", messages: [ { role: "user", content: "x" } ], output_schema: schema) }.to raise_error(StandardError)
    expect(bodies.last["output_config"]).to include("effort" => "low", "format" => { "type" => "json_schema", "schema" => JSON.parse(schema.to_json) })
  end

  it "supports non-streaming completions for summaries" do
    bodies.clear
    expect { llm.complete(system: "s", messages: [ { role: "user", content: "x" } ]) }.to raise_error(StandardError) # fake server only speaks SSE
    expect(bodies.last).to include("model" => "claude-haiku-5-5")
  end

  it "gives up on a call that hangs instead of waiting for the SDK's 600 s default" do
    silent = TCPServer.new("127.0.0.1", 0) # accepts the connection and never answers
    hung = described_class.new(client: Anthropic::Client.new(api_key: "test-key", base_url: "http://127.0.0.1:#{silent.addr[1]}"))
    started = Process.clock_gettime(Process::CLOCK_MONOTONIC)

    expect { hung.complete(system: "s", messages: [ { role: "user", content: "x" } ], timeout: 0.5, max_retries: 0) }
      .to raise_error(Anthropic::Errors::APITimeoutError)
    expect(Process.clock_gettime(Process::CLOCK_MONOTONIC) - started).to be < 5
  ensure
    silent&.close
  end

  it "puts a deadline and a single retry on streams and completions" do
    messages = sdk_client.messages
    allow(sdk_client).to receive(:messages).and_return(messages)
    allow(messages).to receive(:stream).and_call_original
    llm.stream(system: system, messages: [ { role: "user", content: "hi" } ])

    expect(messages).to have_received(:stream).with(hash_including(request_options: { timeout: 120.0, max_retries: 1 }))
    expect(bodies.last).not_to have_key("request_options")
  end
end
