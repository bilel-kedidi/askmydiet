namespace :coach do
  desc "Measured AI cost per plan: rake 'coach:cost_report[30]' (PRICE_MONTHLY=9.99 STORE_FEE=0.15 to model your price)"
  task :cost_report, [ :days ] => :environment do |_, args|
    report = CoachCostReport.new(days: Integer(args[:days] || 30),
                                 price_monthly: ENV.fetch("PRICE_MONTHLY", 9.99), store_fee: ENV.fetch("STORE_FEE", 0.15))
    puts report.to_text
  end

  desc "Check a model for coach use: rake 'coach:check_model[ollama:gemma4:latest]' (defaults to the free plan's coach model)"
  task :check_model, [ :model ] => :environment do |_, args|
    model = args[:model].presence || PlanLimits.for_plan("free").coach_model
    puts "Checking #{model} (this calls the model a few times)..."
    results = Coach::ModelCheck.new(model).call
    results.each { |r| puts format("  %-4s %-30s %5.1fs  %s", r.ok ? "PASS" : "FAIL", r.name, r.seconds, r.detail) }
    puts results.all?(&:ok) ? "All checks passed." : "Some checks failed: try a larger model, or keep this plan on a Claude model."
  end

  desc "Ask the coach as a user, from the server: rake 'coach:chat[user@example.com,Dis moi un plat tunisien sain]' (writes to that user's real chat; use a test account)"
  task :chat, [ :email, :message ] => :environment do |_, args|
    user = User.find_by!(email: args[:email].to_s.strip.downcase)
    text = args[:message].presence or abort("Usage: rake 'coach:chat[email,message]'")

    # Prints each model call's stop reason, the thing that reveals a reply cut short.
    llm = Coach::LlmClient.new
    probe = Object.new
    probe.define_singleton_method(:stream) do |**opts, &blk|
      llm.stream(**opts, &blk).tap { |r| puts "\n[model call ended: stop_reason=#{r.stop_reason.inspect}, output_tokens=#{r.usage[:output_tokens]}]" }
    end

    conversation = Conversation.current_for(user)
    started = Time.current
    reply = I18n.with_locale(user.locale) do
      Coach::Chat.new(user: user, conversation: conversation, llm: probe).reply(text) do |type, payload|
        case type
        when :delta then print payload[:text]
        when :tool then puts "\n[tool: #{payload[:summary]}]"
        when :reset then puts "\n[stream interrupted, retrying]"
        end
      end
    end
    puts "\n\n--- saved: status=#{reply.status} chars=#{reply.content.length} in #{(Time.current - started).round(1)}s, recipes=#{reply.recipes.count}"
  end
end
