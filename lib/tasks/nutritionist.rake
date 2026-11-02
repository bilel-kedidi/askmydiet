namespace :nutritionist do
  desc "Create or update a nutritionist: rake 'nutritionist:save[email,password,Full Name,pro,365]' (plan: starter, pro or studio; days optional)"
  task :save, [ :email, :password, :name, :plan, :days ] => :environment do |_, args|
    n = Nutritionist.find_or_initialize_by(email: args.fetch(:email).to_s.strip.downcase)
    n.password = args[:password] if args[:password].present?
    n.name = args[:name] if args[:name].present?
    n.plan = args[:plan] if args[:plan].present?
    n.plan_expires_at = Integer(args[:days]).days.from_now if args[:days].present?
    n.save!
    puts "#{n.email}: #{n.plan} plan, #{n.client_limit} places#{", until #{n.plan_expires_at}" if n.plan_expires_at}"
  end
end
