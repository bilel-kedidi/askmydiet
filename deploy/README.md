# Deploying on one Linux server (nginx + systemd)

For a single Ubuntu 24.04 (or Debian 12) server with 2 GB of RAM or more (add 2 GB of swap on a small one). Everything runs
on the machine: nginx in front, Puma (the Rails app), Solid Queue (background jobs) and PostgreSQL.

```
phone app ──https──> api.askmydiet.com ─┐
nutritionists/you ─> app.askmydiet.com ──┼─> nginx ──> Puma 127.0.0.1:3100 ──> PostgreSQL (4 databases)
browsers ──────────> askmydiet.com ──────┘     │  └─ also: askmydiet-jobs (bin/jobs)
                     www.askmydiet.com -> redirect   └─ static files from /var/www/askmydiet/www
```

| File | Goes to | What it is |
|---|---|---|
| `nginx/askmydiet-http.conf` | `/etc/nginx/conf.d/` | Port 80: certificate challenge + redirect to HTTPS, rate-limit zones |
| `nginx/askmydiet-ssl.conf` | `/etc/nginx/conf.d/` | The four HTTPS sites |
| `nginx/askmydiet-proxy.conf` | `/etc/nginx/askmydiet-proxy.conf` | Proxy headers shared by the sites |
| `systemd/askmydiet-web.service` | `/etc/systemd/system/` | Puma |
| `systemd/askmydiet-jobs.service` | `/etc/systemd/system/` | Solid Queue worker (coach replies, reminders, check-ins) |
| `systemd/askmydiet-backup.{service,timer}` | `/etc/systemd/system/` | Nightly database dump |
| `env.example` | `/etc/askmydiet/env` | Secrets and settings (never committed) |
| `sudoers-askmydiet` | `/etc/sudoers.d/askmydiet` | Lets the deploy user restart the two services |
| `deploy.sh`, `backup.sh` | stay in the repo | Release and backup scripts |

If the server already runs other apps: these names and the port (3100) are specific to this one. Pick another port if 3100 is
taken, and change it in the service file, `askmydiet-ssl.conf` and `deploy.sh`.

## 1. DNS

Create `A` (and `AAAA` if you have IPv6) records pointing at the server for: `askmydiet.com`, `www`, `api` and `app`.

## 2. Packages and user

```bash
sudo apt update
sudo apt install -y nginx postgresql postgresql-contrib libpq-dev build-essential git rsync curl certbot \
  libvips libyaml-dev libssl-dev zlib1g-dev libffi-dev libreadline-dev pkg-config rustc
sudo adduser --disabled-password --gecos "" askmydiet
sudo mkdir -p /var/www/askmydiet/www /etc/askmydiet /var/backups/askmydiet /var/www/certbot
sudo chown -R askmydiet:askmydiet /var/www/askmydiet /var/backups/askmydiet
```

`rustc` must be installed **before** Ruby is built: without it Ruby has no YJIT (its compiler), and the app runs
noticeably slower without any error (see "Check YJIT" below).

Ruby 3.3.8 for that user (rbenv; the service files expect it in `/home/askmydiet/.rbenv`):

```bash
sudo -iu askmydiet
git clone https://github.com/rbenv/rbenv.git ~/.rbenv && git clone https://github.com/rbenv/ruby-build.git ~/.rbenv/plugins/ruby-build
echo 'export PATH="$HOME/.rbenv/bin:$HOME/.rbenv/shims:$PATH"' >> ~/.bashrc && . ~/.bashrc
rbenv install 3.3.8 && rbenv global 3.3.8 && gem install bundler
```

## 3. Database

```bash
sudo -u postgres psql -c "CREATE ROLE coach_diet_api LOGIN CREATEDB PASSWORD 'choose-a-long-password';"
# deploy.sh creates the four databases (main, cache, queue, cable) with db:prepare.
```

## 4. Code, settings and services

```bash
sudo -iu askmydiet
git clone <your repository url> /var/www/askmydiet/app      # give the server a read-only deploy key first
exit

sudo install -o root -g askmydiet -m 0640 /var/www/askmydiet/app/deploy/env.example /etc/askmydiet/env
sudo nano /etc/askmydiet/env                             # fill in the required values

cd /var/www/askmydiet/app/deploy
sudo cp systemd/askmydiet-*.service systemd/askmydiet-backup.timer /etc/systemd/system/
sudo cp nginx/askmydiet-proxy.conf /etc/nginx/askmydiet-proxy.conf
sudo visudo -f /etc/sudoers.d/askmydiet                  # paste sudoers-askmydiet
sudo systemctl daemon-reload
```

## 5. First deploy

```bash
sudo -iu askmydiet
cd /var/www/askmydiet/app && ./deploy/deploy.sh <branch>     # creates the databases, publishes the site, starts the services
exit
sudo systemctl enable askmydiet-web askmydiet-jobs askmydiet-backup.timer
sudo systemctl start askmydiet-backup.timer
curl -i http://127.0.0.1:3100/up                         # 200 = Rails is up
```

(The very first run restarts services that are not enabled yet; if `deploy.sh` fails on that, run
`sudo systemctl start askmydiet-web askmydiet-jobs` once and run it again.)

## 6. HTTPS

```bash
# a) port 80 only, so the certificate can be requested
sudo cp nginx/askmydiet-http.conf /etc/nginx/conf.d/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot certonly --webroot -w /var/www/certbot \
  -d askmydiet.com -d www.askmydiet.com -d api.askmydiet.com -d app.askmydiet.com

# b) now the real sites
sudo cp nginx/askmydiet-ssl.conf /etc/nginx/conf.d/
sudo nginx -t && sudo systemctl reload nginx
```

Certificates renew themselves (`systemctl list-timers | grep certbot`). Reload nginx after a renewal with a hook:
`echo -e '#!/bin/sh\nsystemctl reload nginx' | sudo tee /etc/letsencrypt/renewal-hooks/deploy/nginx && sudo chmod +x /etc/letsencrypt/renewal-hooks/deploy/nginx`.

## 7. Check it

```bash
curl -s https://api.askmydiet.com/up -o /dev/null -w "%{http_code}\n"            # 200
curl -s https://api.askmydiet.com/api/v1/app_version?platform=ios                 # JSON
curl -s -o /dev/null -w "%{http_code}\n" https://api.askmydiet.com/admin          # 404: the API host has no web pages
curl -sI https://app.askmydiet.com/ | head -3                                     # 302 to /pro
curl -sI https://www.askmydiet.com/ | head -3                                     # 301 to askmydiet.com
curl -s -o /dev/null -w "%{http_code}\n" https://askmydiet.com/privacy/           # 200
```

Then create yourself an admin: `sudo -iu askmydiet; cd /var/www/askmydiet/app; RAILS_ENV=production bin/rails 'admin:grant[you@example.com]'`.

## Check YJIT

Rails turns YJIT on in production only if Ruby was built with it. As the `askmydiet` user:

```bash
cd /var/www/askmydiet/app && set -a && . /etc/askmydiet/env && set +a && RAILS_ENV=production bin/rails runner 'p(defined?(RubyVM::YJIT) && RubyVM::YJIT.enabled?)'
```

It must print `true`. If it prints `nil` or `false`: `sudo apt install -y rustc`, then as `askmydiet` run
`rbenv install -f 3.3.8` and `gem install bundler`, deploy again (reinstalls the gems) and restart both services.

## Updating service and nginx files

`deploy.sh` releases the code only. When a release changes `deploy/systemd/` or `deploy/nginx/`, copy those files again
(diff first if you edited the copies on the server, for example the SSL paths or the port):

```bash
cd /var/www/askmydiet/app/deploy
sudo cp systemd/askmydiet-web.service systemd/askmydiet-jobs.service /etc/systemd/system/
sudo cp nginx/askmydiet-ssl.conf /etc/nginx/conf.d/
sudo systemctl daemon-reload && sudo systemctl restart askmydiet-web askmydiet-jobs
sudo nginx -t && sudo systemctl reload nginx
```

JSON compression is on if this prints `content-encoding: gzip` (use any signed-in endpoint with more than 1 KB of data):

```bash
curl -s -D - -o /dev/null -H "Accept-Encoding: gzip" -H "Authorization: Bearer $TOKEN" https://api.askmydiet.com/api/v1/meal_logs | grep -i content-encoding
```

## Everyday

| | |
|---|---|
| Release | `sudo -iu askmydiet`, then `cd /var/www/askmydiet/app && ./deploy/deploy.sh <branch>` |
| Logs | `journalctl -u askmydiet-web -f`, `journalctl -u askmydiet-jobs -f`, `/var/log/nginx/error.log` |
| Restart | `sudo systemctl restart askmydiet-web askmydiet-jobs` |
| Backups | nightly 03:15 into `/var/backups/askmydiet` (14 days). **Copy them off the server.** Restore: `pg_restore --clean --dbname coach_diet_api_production file.dump` |
| Photos | on local disk unless `AWS_S3_BUCKET` is set. S3 is better: it survives losing the server |
| Health check | point an uptime monitor at `https://api.askmydiet.com/up` |

Notes
- `bin/jobs` is separate from Puma on purpose: a restart of the web process never interrupts a coach reply being written, and the
  recurring jobs (reminders, check-ins) run in exactly one place. Puma only enqueues jobs. Do not set `SOLID_QUEUE_IN_PUMA`: it no longer exists.
- nginx sets `X-Forwarded-For` to the real peer address, so the Rack::Attack throttles see each user's own IP.
- The coach needs outbound HTTPS to `api.anthropic.com`. If you use a local model (`ollama:...`), set `OLLAMA_HOST` to a private machine.
- Rails also enforces HTTPS (`force_ssl`) and trusts the proxy header, so never expose port 3100 publicly (it is bound to 127.0.0.1).

## Backups and account deletion

The Privacy Policy promises that a deleted account is gone from backups within 30 days. To keep that true:

- `backup.sh` keeps 14 days on the server. Whatever copies them off the server (OVH Object Storage or another machine) must also
  delete after at most 14 days (a lifecycle rule on the bucket, or the same `find -mtime +14`). Do not keep monthly or yearly archives.
- After restoring a backup, delete again every account that was deleted since that backup was taken (users can ask you for the list,
  or compare with the `coach_engagements`/support emails); otherwise a deleted user comes back.
- Keep the backup folder readable only by the `askmydiet` user, and encrypt the off-server copy.

