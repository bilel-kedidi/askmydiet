namespace :admin do
  desc "Give a user access to /admin: rake 'admin:grant[email]'"
  task :grant, [ :email ] => :environment do |_, args|
    User.find_by!(email: args[:email].to_s.strip.downcase).update!(admin: true)
    puts "#{args[:email]} is now an admin."
  end

  desc "Remove a user's access to /admin: rake 'admin:revoke[email]'"
  task :revoke, [ :email ] => :environment do |_, args|
    User.find_by!(email: args[:email].to_s.strip.downcase).update!(admin: false)
    puts "#{args[:email]} is no longer an admin."
  end
end
