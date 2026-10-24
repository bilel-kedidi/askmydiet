# Scripted stand-in for Coach::LlmClient. Each call consumes the next scripted response.
class FakeLlm
  Block = Struct.new(:type, :text, :id, :name, :input, keyword_init: true)
  Usage = { input_tokens: 1000, output_tokens: 100, cache_read_tokens: 0, cache_creation_tokens: 0 }.freeze

  attr_reader :calls

  def self.text(str) = Block.new(type: :text, text: str)
  def self.tool(name, input, id: "toolu_#{SecureRandom.hex(4)}") = Block.new(type: :tool_use, id: id, name: name, input: input)

  # script: array of arrays of blocks, one per model call.
  def initialize(*script)
    @script = script
    @calls = []
  end

  def stream(system:, messages:, tools: [], **opts)
    @calls << { system: system, messages: messages.map(&:dup), tools: tools, opts: opts }
    blocks = @script.shift or raise "FakeLlm: unexpected extra call"
    blocks.each { |b| yield b.text if b.type == :text && block_given? }
    respond(blocks)
  end

  def complete(system:, messages:, **opts)
    @calls << { system: system, messages: messages, tools: [], opts: opts }
    respond(@script.shift || [ self.class.text("ok") ])
  end

  private

  def respond(blocks)
    stop = blocks.any? { |b| b.type == :tool_use } ? :tool_use : :end_turn
    Coach::LlmClient::Response.new(content: blocks, stop_reason: stop, usage: Usage.dup, model: "claude-opus-5-5")
  end
end
