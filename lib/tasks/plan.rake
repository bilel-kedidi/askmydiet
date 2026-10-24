namespace :plan do
  desc "Set a user's plan: rake 'plan:set[email,premium,30]' (days optional; omit for open-ended)"
  task :set, [ :email, :plan, :days ] => :environment do |_, args|
    user = User.find_by!(email: args[:email].to_s.downcase)
    expires = args[:days].present? ? Integer(args[:days]).days.from_now : nil
    user.apply_entitlement!(plan: args.fetch(:plan), expires_at: expires)
    puts "#{user.email}: #{user.effective_plan}#{" until #{user.plan_expires_at}" if user.plan_expires_at}"
  end
end
