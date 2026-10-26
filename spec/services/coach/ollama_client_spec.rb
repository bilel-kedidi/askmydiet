require "rails_helper"
require "socket"

# Exercises the real HTTP code against a tiny fake Ollama server.
RSpec.describe Coach::OllamaClient do
  let(:requests) { [] }
  let(:capabilities) { [ "completion" ] }
  let(:chat_status) { 200 }
  let(:chat_body) do
    [ { message: { role: "assistant", content: "Hel" }, done: false },
      { message: { role: "assistant", content: "lo" }, done: false },
      { message: { role: "assistant", content: "" }, done: true, done_reason: "stop", prompt_eval_count: 12, eval_count: 3 } ].map { |l| "#{l.to_json}\n" }.join
  end
  let(:server) { TCPServer.new("127.0.0.1", 0) }
  let(:client) { described_class.new(host: "http://127.0.0.1:#{server.addr[1]}", read_timeout: 5) }

  before do
    described_class::THINKING_MODELS.clear
    Thread.new do
      loop do
        socket = server.accept
        request_line = socket.gets
        headers = +""
        headers << socket.gets until headers.end_with?("\r\n\r\n")
        body = JSON.parse(socket.read(headers[/content-length: (\d+)/i, 1].to_i))
        path = request_line.split[1]
        requests << { path: path, body: body }
        status, payload = path == "/api/show" ? [ 200, { capabilities: capabilities }.to_json ] : [ chat_status, body["stream"] == false ? chat_body.lines.last : chat_body ]
        socket.write("HTTP/1.1 #{status} X\r\nContent-Type: application/json\r\nConnection: close\r\n\r\n#{payload}")
        socket.close
      end
    rescue IOError
      nil
    end
  end

  after { server.close }

  let(:chat_requests) { requests.select { |r| r[:path] == "/api/chat" } }
  let(:system) { [ { type: "text", text: "Rules", cache_control: { type: "ephemeral" } }, { type: "text", text: "Context" } ] }

  it "streams deltas and reports usage, with the model marked as local" do
    deltas = []
    response = client.stream(system: system, messages: [ { role: "user", content: "hi" } ], model: "gemma4") { |d| deltas << d }

    expect(deltas).to eq(%w[Hel lo])
    expect(response.content.map(&:text)).to eq([ "Hello" ])
    expect(response.stop_reason).to eq(:end_turn)
    expect(response.model).to eq("ollama:gemma4")
    expect(response.usage).to include(input_tokens: 12, output_tokens: 3, cache_read_tokens: 0)
    body = chat_requests.first[:body]
    expect(body["messages"].first).to eq("role" => "system", "content" => "Rules\n\nContext")
    expect(body["options"]).to include("num_ctx" => described_class::NUM_CTX, "num_predict" => 4096)
  end

  context "when the model streams a lone space as a token" do
    let(:chat_body) do
      [ { message: { content: "logged" }, done: false }, { message: { content: " " }, done: false },
        { message: { content: "250ml" }, done: false }, { message: { content: "" }, done: true } ].map { |l| "#{l.to_json}\n" }.join
    end

    it "keeps the space" do
      response = client.stream(system: system, messages: [ { role: "user", content: "hi" } ], model: "gemma4")
      expect(response.content.map(&:text)).to eq([ "logged 250ml" ])
    end
  end

  context "when the model calls a tool" do
    let(:chat_body) do
      [ { message: { role: "assistant", content: "", tool_calls: [ { function: { name: "log_water", arguments: { amount_ml: 500 } } } ] }, done: false },
        { message: { content: "" }, done: true, done_reason: "stop" } ].map { |l| "#{l.to_json}\n" }.join
    end

    it "returns a tool_use block and sends tool definitions in Ollama's format" do
      tools = [ { name: "log_water", description: "Log water", input_schema: { type: "object", properties: {} } } ]
      response = client.stream(system: system, messages: [ { role: "user", content: "drank 500ml" } ], model: "gemma4", tools: tools)

      use = response.content.find { |b| b.type == :tool_use }
      expect(response.stop_reason).to eq(:tool_use)
      expect(use.name).to eq("log_water")
      expect(use.input).to eq("amount_ml" => 500)
      expect(use.id).to start_with("call_")
      expect(chat_requests.first[:body]["tools"]).to eq([ { "type" => "function", "function" => { "name" => "log_water", "description" => "Log water", "parameters" => { "type" => "object", "properties" => {} } } } ])
    end

    it "replays the tool round trip as assistant tool_calls and a tool message" do
      first = client.stream(system: system, messages: [ { role: "user", content: "drank" } ], model: "gemma4")
      use = first.content.find { |b| b.type == :tool_use }
      client.stream(system: system, model: "gemma4", messages: [
        { role: "user", content: "drank" },
        { role: "assistant", content: first.content },
        { role: "user", content: [ { type: "tool_result", tool_use_id: use.id, content: "{\"ok\":true}" } ] }
      ])

      sent = chat_requests.last[:body]["messages"]
      expect(sent[2]["tool_calls"]).to eq([ { "function" => { "name" => "log_water", "arguments" => { "amount_ml" => 500 } } } ])
      expect(sent[3]).to eq("role" => "tool", "tool_name" => "log_water", "content" => "{\"ok\":true}")
    end
  end

  it "sends images and constrains JSON output with the schema in #complete" do
    schema = { type: "object", properties: { total: { type: "integer" } }, required: [ "total" ] }
    messages = [ { role: "user", content: [ { type: "image", source: { type: "base64", media_type: "image/jpeg", data: "QUJD" } }, { type: "text", text: "estimate" } ] } ]
    client.complete(system: system, messages: messages, model: "gemma4", output_schema: schema)

    body = chat_requests.first[:body]
    expect(body["stream"]).to be(false)
    expect(body["format"]).to eq(JSON.parse(schema.to_json))
    expect(body["messages"].last).to include("content" => "estimate", "images" => [ "QUJD" ])
  end

  context "when the reply is cut off and contains a think block" do
    let(:chat_body) { "#{{ message: { content: "<think>hmm</think>Answer" }, done: true, done_reason: "length" }.to_json}\n" }

    it "maps the cut-off to :max_tokens and strips the think block" do
      response = client.stream(system: system, messages: [ { role: "user", content: "hi" } ], model: "gemma4")
      expect(response.stop_reason).to eq(:max_tokens)
      expect(response.content.map(&:text)).to eq([ "Answer" ])
    end
  end

  describe "thinking models" do
    let(:capabilities) { %w[completion thinking] }

    it "turns thinking off by default" do
      client.stream(system: system, messages: [ { role: "user", content: "hi" } ], model: "qwen3")
      expect(chat_requests.first[:body]["think"]).to be(false)
    end

    it "lets OLLAMA_THINK override" do
      stub_const("ENV", ENV.to_h.merge("OLLAMA_THINK" => "true"))
      client.stream(system: system, messages: [ { role: "user", content: "hi" } ], model: "qwen3")
      expect(chat_requests.first[:body]["think"]).to be(true)
    end
  end

  it "does not send think for models without the capability" do
    client.stream(system: system, messages: [ { role: "user", content: "hi" } ], model: "llama3")
    expect(chat_requests.first[:body]).not_to have_key("think")
  end

  context "when Ollama answers with an error" do
    let(:chat_status) { 404 }
    let(:chat_body) { { error: "model 'nope' not found" }.to_json }

    it "raises a LlmError with the server's message" do
      expect { client.complete(system: system, messages: [ { role: "user", content: "hi" } ], model: "nope") }
        .to raise_error(Coach::LlmError, /model 'nope' not found/)
    end
  end

  it "raises a friendly LlmError when the server isn't running" do
    closed = TCPServer.new("127.0.0.1", 0)
    port = closed.addr[1]
    closed.close
    offline = described_class.new(host: "http://127.0.0.1:#{port}")
    expect { offline.complete(system: system, messages: [ { role: "user", content: "hi" } ], model: "gemma4") }
      .to raise_error(Coach::LlmError, /Is it running/)
  end
end
