require "rails_helper"

RSpec.describe Coach::Chat do
  let(:user) { create(:user) }
  let(:conversation) { Conversation.current_for(user) }
  let(:events) { [] }

  def chat(llm) = described_class.new(user: user, conversation: conversation, llm: llm)
  def run(llm, text) = chat(llm).reply(text) { |type, payload| events << [ type, payload ] }

  it "streams a plain reply, persists both messages and records usage" do
    llm = FakeLlm.new([ FakeLlm.text("Nice work today!") ])
    reply = run(llm, "I walked 30 minutes")

    expect(reply).to have_attributes(role: "assistant", content: "Nice work today!", kind: "chat")
    expect(conversation.messages.order(:created_at).pluck(:role)).to eq(%w[user assistant])
    expect(events).to include([ :delta, { text: "Nice work today!" } ])
    usage = CoachUsage.last
    expect(usage).to have_attributes(user_id: user.id, purpose: "chat", input_tokens: 1000, output_tokens: 100)
    expect(usage.cost_micros).to eq(4000 + 2000)
  end

  it "retries a stream that dies part-way and drops the half-written text" do
    llm = FakeLlm.new([ FakeLlm.text("Voici ton plan.") ])
    calls = 0
    allow(llm).to receive(:stream).and_wrap_original do |orig, **args, &blk|
      calls += 1
      if calls == 1
        blk.call("Je dois cor")
        raise StandardError, "connection reset"
      end
      orig.call(**args, &blk)
    end
    allow_any_instance_of(described_class).to receive(:sleep)

    reply = run(llm, "plan pour aujourd'hui")

    expect(reply.content).to eq("Voici ton plan.")
    expect(events).to include([ :reset, { text: "" } ])
  end

  it "treats a model that stops early (refusal, token limit) as interrupted, not as a finished reply" do
    llm = FakeLlm.new([ FakeLlm.text("Voici ton plan complet.") ])
    calls = 0
    allow(llm).to receive(:stream).and_wrap_original do |orig, **args, &blk|
      calls += 1
      next orig.call(**args, &blk) unless calls == 1

      blk.call("Je dois cor")
      Coach::LlmClient::Response.new(content: [], stop_reason: :refusal, usage: FakeLlm::Usage.dup, model: "m")
    end
    allow_any_instance_of(described_class).to receive(:sleep)

    expect(run(llm, "plan").content).to eq("Voici ton plan complet.")
    expect(calls).to eq(2)
  end

  it "survives a tool call whose JSON arrived malformed and lets the model try again" do
    bad = FakeLlm.tool("save_recipe", '{"title": "Ojja", "ingredients": [')
    llm = FakeLlm.new([ bad ], [ FakeLlm.text("Voici ta recette.") ])

    reply = run(llm, "Dis moi un plat tunisien sain")

    expect(reply.content).to eq("Voici ta recette.")
    sent = llm.calls.last[:messages]
    expect(sent[-2][:content].first.input).to eq({})
    expect(sent.last[:content].first).to include(is_error: true)
    expect(sent.last[:content].first[:content]).to include("not valid JSON")
  end

  it "gives up after one retry" do
    llm = FakeLlm.new
    allow(llm).to receive(:stream).and_raise(StandardError, "down")
    allow_any_instance_of(described_class).to receive(:sleep)
    expect { run(llm, "hi") }.to raise_error(StandardError, "down")
    expect(llm).to have_received(:stream).twice
  end

  it "uses a cheaper coach model on the free plan and the premium model on premium, recording the plan" do
    llm = FakeLlm.new([ FakeLlm.text("ok") ])
    run(llm, "hi")
    expect(llm.calls.first[:opts]).to include(model: "claude-haiku-5-5")
    expect(CoachUsage.order(:created_at).last.plan).to eq("free")

    user.apply_entitlement!(plan: "premium")
    llm = FakeLlm.new([ FakeLlm.text("ok") ])
    run(llm, "hi again")
    expect(llm.calls.first[:opts]).to include(model: "claude-sonnet-5-5")
    expect(CoachUsage.order(:created_at).last.plan).to eq("premium")
  end

  it "tells the coach which units the user prefers" do
    user.update!(unit_system: "imperial")
    llm = FakeLlm.new([ FakeLlm.text("ok") ])
    run(llm, "hi")
    expect(llm.calls.first[:system].last[:text]).to include("imperial (lb, ft/in, fl oz)")
  end

  it "tells the coach the user's goal type" do
    user.profile.update!(goal_type: "gain", height_cm: 178, start_weight_kg: 65, target_weight_kg: 70)
    llm = FakeLlm.new([ FakeLlm.text("ok") ])
    run(llm, "hi")
    expect(llm.calls.first[:system].last[:text]).to include("Goal: Gain weight, 65.0 -> 70.0 kg")
    expect(llm.calls.first[:system].first[:text]).to include("Coach toward THAT goal")

    user.profile.update!(goal_type: "maintain", target_weight_kg: 65)
    llm = FakeLlm.new([ FakeLlm.text("ok") ])
    run(llm, "hi again")
    expect(llm.calls.first[:system].last[:text]).to include("Goal: maintain weight around 65.0 kg")
  end

  it "sends the static rules with cache_control, a context block, and the tool list" do
    llm = FakeLlm.new([ FakeLlm.text("ok") ])
    run(llm, "hi")

    call = llm.calls.first
    expect(call[:system].first).to include(type: "text", cache_control: { type: "ephemeral" })
    expect(call[:system].first[:text]).to include(Profile::CALORIE_FLOOR.to_s)
    expect(call[:system].last[:text]).to start_with("CONTEXT")
    expect(call[:tools].map { |t| t[:name] }).to include("log_meal", "log_workout", "log_weight", "get_today_summary", "get_week_summary", "propose_plan_change")
  end

  it "runs tools and feeds results back until the model answers" do
    llm = FakeLlm.new(
      [ FakeLlm.text("Logging it."), FakeLlm.tool("log_meal", { name: "Pasta", calories: 700, meal_type: "dinner" }, id: "t1") ],
      [ FakeLlm.text("Done, 700 kcal logged.") ]
    )
    reply = run(llm, "I had pasta for dinner")

    expect(user.meal_logs.last).to have_attributes(name: "Pasta", calories: 700)
    expect(reply.content).to eq("Logging it.\n\nDone, 700 kcal logged.")
    expect(reply.tool_events.first).to include("name" => "log_meal", "summary" => "Logged dinner: Pasta (700 kcal)")
    expect(events.map(&:first)).to include(:tool)

    followup = llm.calls.last[:messages].last
    expect(followup[:role]).to eq("user")
    expect(followup[:content].first).to include(type: "tool_result", tool_use_id: "t1", is_error: false)
    expect(CoachUsage.where(user: user).count).to eq(2)
  end

  it "reports tool errors to the model with is_error" do
    llm = FakeLlm.new([ FakeLlm.tool("log_meal", { name: "x", calories: -1, meal_type: "lunch" }, id: "t1") ], [ FakeLlm.text("Hmm, that failed.") ])
    run(llm, "log something")
    expect(llm.calls.last[:messages].last[:content].first).to include(is_error: true)
  end

  it "attaches proposals to the reply without changing the plan" do
    item = create(:plan_item, user: user, kind: "workout", title: "Run")
    llm = FakeLlm.new(
      [ FakeLlm.tool("propose_plan_change", { summary: "Walk instead", changes: [ { action: "update", plan_item_id: item.id, fields: { title: "Walk" } } ] }) ],
      [ FakeLlm.text("I suggested swapping it for a walk.") ]
    )
    reply = run(llm, "I'm tired, can I swap my run?")

    proposal = reply.plan_change_proposals.first
    expect(proposal).to be_pending
    expect(item.reload.title).to eq("Run")
    expect(events).to include([ :proposal, { id: proposal.id, summary: "Walk instead" } ])
  end

  it "stops looping after the step limit" do
    looping = Array.new(described_class::MAX_STEPS) { [ FakeLlm.tool("get_today_summary", {}) ] }
    reply = run(FakeLlm.new(*looping), "hello")
    expect(reply.content).to eq(Coach::Texts.fallback_reply("en"))
  end

  describe "safety" do
    it "answers crisis messages without calling the model and enters wellbeing mode" do
      llm = FakeLlm.new
      reply = run(llm, "I want to die")

      expect(llm.calls).to be_empty
      expect(reply).to have_attributes(kind: "safety", content: Coach::Texts.crisis_reply("en"))
      expect(user.reload.coach_safety_mode?).to be(true)
    end

    it "answers a crisis message in the user's language without calling the model" do
      user.update!(locale: "fr")
      llm = FakeLlm.new
      reply = run(llm, "J'ai envie de mourir")

      expect(llm.calls).to be_empty
      expect(reply.content).to eq(Coach::Texts.crisis_reply("fr"))
      expect(reply.content).to include("3114")
    end

    it "adds the gentler wellbeing rules after disordered-eating signals, keeping every tool" do
      llm = FakeLlm.new([ FakeLlm.text("That sounds really hard. Would you consider talking to someone?") ])
      reply = run(llm, "I made myself throw up after dinner again")

      call = llm.calls.first
      expect(call[:tools]).to eq(Coach::Tools::DEFINITIONS)
      expect(call[:system].first[:text]).to include("WELLBEING MODE", "Never refuse, skip or delay a log")
      expect(call[:system].last[:text]).to include("Wellbeing mode facts")
      expect(reply.kind).to eq("safety")
      expect(user.reload.coach_safety_mode?).to be(true)
    end

    it "still logs what they eat in wellbeing mode" do
      user.enter_coach_safety_mode!
      llm = FakeLlm.new([ FakeLlm.tool("log_meal", { name: "Sandwich", calories: 450, protein_g: 20, carbs_g: 50, fat_g: 15, meal_type: "lunch" }) ], [ FakeLlm.text("Logged your sandwich.") ])
      run(llm, "I ate a sandwich")
      expect(user.meal_logs.last).to have_attributes(name: "Sandwich", calories: 450)
    end

    it "lets the model flag a concern mid-turn" do
      llm = FakeLlm.new([ FakeLlm.tool("flag_wellbeing_concern", { reason: "skipping meals for days" }) ], [ FakeLlm.text("I'm glad you told me.") ])
      run(llm, "I just don't deserve food")
      expect(user.reload.coach_safety_mode?).to be(true)
    end
  end

  describe "history" do
    it "sends recent text history, merging same-role neighbours and dropping a leading assistant turn" do
      conversation.messages.create!(role: "assistant", kind: "checkin", content: "Morning check-in")
      conversation.messages.create!(role: "user", content: "hi")
      conversation.messages.create!(role: "user", content: "also this")
      conversation.messages.create!(role: "assistant", content: "hello")
      llm = FakeLlm.new([ FakeLlm.text("ok") ])
      run(llm, "next")

      expect(llm.calls.first[:messages]).to eq([
        { role: "user", content: "(earlier messages omitted)" }.merge(content: "(earlier messages omitted)"),
        { role: "assistant", content: "Morning check-in" },
        { role: "user", content: "hi\n\nalso this" },
        { role: "assistant", content: "hello" },
        { role: "user", content: "next" }
      ])
    end

    it "excludes messages already folded into the summary and enqueues summarising when long" do
      old = conversation.messages.create!(role: "user", content: "ancient")
      conversation.update!(summary: "They like running.", summarized_through_at: old.created_at)
      llm = FakeLlm.new([ FakeLlm.text("ok") ])
      run(llm, "hello")

      expect(llm.calls.first[:messages].map { |m| m[:content] }).to eq([ "hello" ])
      expect(llm.calls.first[:system].last[:text]).to include("They like running.")
    end

    it "enqueues the summariser once enough unsummarised messages pile up" do
      (described_class::SUMMARIZE_AFTER + 1).times { |i| conversation.messages.create!(role: i.even? ? "user" : "assistant", content: "m#{i}") }
      expect { run(FakeLlm.new([ FakeLlm.text("ok") ]), "one more") }.to have_enqueued_job(CoachSummarizeJob).with(conversation.id)
    end
  end

  describe "language" do
    it "tells the model the user's preferred language and to follow the language they write in" do
      user.update!(locale: "tr")
      llm = FakeLlm.new([ FakeLlm.text("Merhaba!") ])
      run(llm, "Merhaba")

      system = llm.calls.first[:system].map { |b| b[:text] }.join("\n")
      expect(system).to include("Reply in Turkish")
      expect(system).to include("Reply in the language of the user's latest message")
    end

    it "falls back to a message in the user's language when the model gives nothing" do
      user.update!(locale: "de")
      llm = FakeLlm.new([ FakeLlm.text("") ])
      expect(run(llm, "Hallo").content).to eq(Coach::Texts.fallback_reply("de"))
    end
  end
end
