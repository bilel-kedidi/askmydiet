# config/puma.rb

app_dir = "/var/www/askmydiet"

directory app_dir
environment "production"

# Puma needs a state file for pumactl phased-restart
pidfile     "#{app_dir}/tmp/pids/puma.pid"
state_path  "#{app_dir}/tmp/pids/puma.state"

# Logs
stdout_redirect "#{app_dir}/log/puma.access.log",
                "#{app_dir}/log/puma.error.log",
                true

# Threads per worker
max_threads = Integer(ENV.fetch("RAILS_MAX_THREADS", 16))
min_threads = Integer(ENV.fetch("RAILS_MIN_THREADS", 4))
threads min_threads, max_threads

# Cluster mode
workers Integer(ENV.fetch("WEB_CONCURRENCY", 4))

# Preload app for copy-on-write and faster worker boot
preload_app!

# Bind to UNIX socket (ensure directory exists and permissions are correct)
bind "unix://#{app_dir}/tmp/sockets/puma.sock"

# Worker boot/restart hooks (important with preload_app!)
before_fork do
  # Disconnect DB connections in master before forking (ActiveRecord)
  if defined?(ActiveRecord::Base)
    ActiveRecord::Base.connection_pool.disconnect! rescue nil
  end
end

on_worker_boot do
  # Reconnect DB in each worker after forking
  if defined?(ActiveRecord::Base)
    ActiveRecord::Base.establish_connection rescue nil
  end
end

# Reasonable timeouts
worker_timeout Integer(ENV.fetch("PUMA_WORKER_TIMEOUT", 60))

# Optional: Allow Puma to be restarted by `rails restart` (tmp_restart)
plugin :tmp_restart
