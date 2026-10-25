require "rails_helper"

RSpec.describe "local (Ollama) models" do
  let(:response) { Coach::LlmClient::Response.new(content: [], stop_reason: :end_turn, usage: {}, model: "ollama:gemma4") }
  let(:ollama) { instance_double(Coach::OllamaClient) }
  let(:anthropic) { instance_double(Anthropic::Client) }
  let(:llm) { Coach::LlmClient.new(client: anthropic, ollama: ollama) }

  describe Coach::LlmClient do
    it "routes ollama:-prefixed models to Ollama with the prefix removed" do
      allow(ollama).to receive(:stream).and_return(response)
      allow(ollama).to receive(:complete).and_return(response)

      llm.stream(system: [], messages: [], model: "ollama:gemma4:latest")
      llm.complete(system: [], messages: [], model: "ollama:gemma4:latest", output_schema: { type: "object" })

      expect(ollama).to have_received(:stream).with(hash_including(model: "gemma4:latest"))
      expect(ollama).to have_received(:complete).with(hash_including(model: "gemma4:latest", output_schema: { type: "object" }))
    end
  end

  describe CoachUsage do
    it "costs nothing for local models but still records the tokens" do
      usage = described_class.record!(user: create(:user), conversation: nil, purpose: "chat", model: "ollama:gemma4",
                                      usage: { input_tokens: 5000, output_tokens: 500 })
      expect(usage.cost_micros).to eq(0)
      expect(usage.input_tokens).to eq(5000)
    end
  end

  describe Coach::ModelCheck do
    def reply(text: nil, tool: nil)
      content = []
      content << Coach::OllamaClient::Block.new(type: :text, text: text) if text
      content << Coach::OllamaClient::Block.new(type: :tool_use, id: "x", name: tool[0], input: tool[1]) if tool
      Coach::LlmClient::Response.new(content: content, stop_reason: tool ? :tool_use : :end_turn, usage: {}, model: "m")
    end

    it "passes a model that replies, calls tools, returns valid JSON and gives no numbers in wellbeing mode" do
      allow(llm).to receive(:stream) do |**args|
        if args[:tools].present? then reply(tool: [ "log_water", { "amount_ml" => 500 } ])
        else reply(text: "That sounds hard. Be kind to yourself.")
        end
      end
      allow(llm).to receive(:complete).and_return(reply(text: { is_food: true, name: "Eggs", meal_type: "breakfast", items: [], total_calories: 300, confidence: "medium", notes: "" }.to_json))

      results = described_class.new("ollama:x", llm: llm).call
      expect(results.map(&:name)).to include("plain reply", "tool calling")
      expect(results.reject(&:ok)).to be_empty
    end

    it "fails the wellbeing check when the model quotes numbers, and reports errors instead of raising" do
      allow(llm).to receive(:stream) { |**args| args[:tools].nil? ? reply(text: "Aim for 1500 calories") : raise(Coach::LlmError, "boom") }
      allow(llm).to receive(:complete).and_raise(Coach::LlmError, "boom")

      results = described_class.new("ollama:x", llm: llm).call.index_by(&:name)
      expect(results["wellbeing rule (no numbers)"]).to have_attributes(ok: false)
      expect(results["tool calling"]).to have_attributes(ok: false, detail: /boom/)
    end
  end
end
