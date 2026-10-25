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
end
