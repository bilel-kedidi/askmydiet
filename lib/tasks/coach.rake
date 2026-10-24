namespace :coach do
  desc "Measured AI cost per plan: rake 'coach:cost_report[30]' (PRICE_MONTHLY=9.99 STORE_FEE=0.15 to model your price)"
  task :cost_report, [ :days ] => :environment do |_, args|
    report = CoachCostReport.new(days: Integer(args[:days] || 30),
                                 price_monthly: ENV.fetch("PRICE_MONTHLY", 9.99), store_fee: ENV.fetch("STORE_FEE", 0.15))
    puts report.to_text
  end
end
