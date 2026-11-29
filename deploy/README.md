# Deploying on one Linux server (nginx + systemd)

For a single Ubuntu 24.04 (or Debian 12) server with 2 GB of RAM or more (add 2 GB of swap on a small one). Everything runs
on the machine: nginx in front, Puma (the Rails app), Solid Queue (background jobs) and PostgreSQL.

```
phone app ──https──> api.askmydiet.com ─┐
nutritionists/you ─> app.askmydiet.com ──┼─> nginx ──> Puma (Unix socket) ───> PostgreSQL (4 databases)
browsers ──────────> askmydiet.com ──────┘     │  └─ also: askmydiet-jobs (bin/jobs)
                     www.askmydiet.com -> redirect   └─ static files from /var/www/askmydiet/website
```

The server runs the app as `ubuntu` from `/var/www/askmydiet`, with Ruby from RVM. Puma uses
`config/puma_prod.rb` and listens on `/var/www/askmydiet/tmp/sockets/puma.sock`. (`config/puma.rb` is for development.)

**Only some of these files match the server.** `config/puma_prod.rb` and `systemd/askmydiet-web.service` are copies of
the server's. `nginx/askmydiet.conf` is the server's with JSON compression added, and `systemd/askmydiet-jobs.service`
is the server's with `RAILS_MAX_THREADS` raised from 5 to 10. These have not been compared with the server and must
not be copied over its files: `systemd/askmydiet-backup.service` (another user and folder) and `sudoers-askmydiet`
(another user). Adapt them before using them.

| File | Goes to | What it is |
|---|---|---|
| `nginx/askmydiet.conf` | `/etc/nginx/sites-available/` | The four sites, HTTP redirects and rate-limit zones (certificate lines managed by Certbot) |
| `systemd/askmydiet-web.service` | `/etc/systemd/system/` | Puma |
| `../config/puma_prod.rb` | stays in the repo | Puma settings: socket, threads, processes, logs |
| `systemd/askmydiet-jobs.service` | `/etc/systemd/system/` | Solid Queue worker (coach replies, reminders, check-ins) |
| `systemd/askmydiet-backup.{service,timer}` | `/etc/systemd/system/` | Nightly database dump |
| `env.example` | `/etc/askmydiet/env` | Secrets and settings (never committed) |
| `sudoers-askmydiet` | `/etc/sudoers.d/askmydiet` | Lets the deploy user restart the two services |
| `deploy.sh`, `backup.sh` | stay in the repo | Release and backup scripts |

If the server already runs other apps: the names, folder and socket path are specific to this one.

## 1. DNS

Create `A` (and `AAAA` if you have IPv6) records pointing at the server for: `askmydiet.com`, `www`, `api` and `app`.

## 2. Packages and user

```bash
sudo apt update
sudo apt install -y nginx postgresql postgresql-contrib libpq-dev build-essential git curl certbot python3-certbot-nginx \
  libvips libyaml-dev libssl-dev zlib1g-dev libffi-dev libreadline-dev pkg-config rustc
sudo mkdir -p /var/www/askmydiet /etc/askmydiet /var/backups/askmydiet
sudo chown -R ubuntu:ubuntu /var/www/askmydiet /var/backups/askmydiet
```

`rustc` must be installed **before** Ruby is built: without it Ruby has no YJIT (its compiler), and the app runs
noticeably slower without any error (see "Check YJIT" below).

Ruby 3.3.8 for `ubuntu`, with RVM installed for that user (https://rvm.io). The web service runs the wrappers in the
default gemset, `/home/ubuntu/.rvm/gems/default/wrappers/`:

```bash
rvm install 3.3.8 && rvm use 3.3.8 --default && gem install bundler puma
```

## 3. Database

```bash
sudo -u postgres psql -c "CREATE ROLE coach_diet_api LOGIN CREATEDB PASSWORD 'choose-a-long-password';"
# deploy.sh creates the four databases (main, cache, queue, cable) with db:prepare.
```

## 4. Code, settings and services

As `ubuntu`:

```bash
git clone <your repository url> /var/www/askmydiet      # give the server a read-only deploy key first
mkdir -p /var/www/askmydiet/{tmp/pids,tmp/sockets,log,storage}

sudo install -o root -g ubuntu -m 0640 /var/www/askmydiet/deploy/env.example /etc/askmydiet/env
sudo nano /etc/askmydiet/env                             # fill in the required values

cd /var/www/askmydiet/deploy
sudo cp systemd/askmydiet-web.service systemd/askmydiet-jobs.service /etc/systemd/system/
sudo systemctl daemon-reload
```

The backup service and the sudo rule (`sudoers-askmydiet`) need adapting first (see the top of this
file).

## 5. First deploy

```bash
cd /var/www/askmydiet && ./deploy/deploy.sh <branch>     # creates the databases, restarts the services
sudo systemctl enable askmydiet-web askmydiet-jobs
curl -i --unix-socket /var/www/askmydiet/tmp/sockets/puma.sock -H "X-Forwarded-Proto: https" http://api.askmydiet.com/up   # 200 = Rails is up
```

(The very first run restarts services that are not enabled yet; if `deploy.sh` fails on that, run
`sudo systemctl start askmydiet-web askmydiet-jobs` once and run it again.)

## 6. nginx and HTTPS

`nginx/askmydiet.conf` is the file of a server where Certbot has already run: it refers to the certificate and to
Certbot's TLS settings, so on a new server `nginx -t` fails until they exist. Create the certificate for the four names
with Certbot's nginx plugin first, then install the file:

```bash
sudo certbot --nginx -d askmydiet.com -d www.askmydiet.com -d api.askmydiet.com -d app.askmydiet.com
sudo cp /var/www/askmydiet/deploy/nginx/askmydiet.conf /etc/nginx/sites-available/askmydiet.conf
sudo ln -sf /etc/nginx/sites-available/askmydiet.conf /etc/nginx/sites-enabled/askmydiet.conf
sudo nginx -t && sudo systemctl reload nginx
```

## 7. Check it

```bash
curl -s https://api.askmydiet.com/up -o /dev/null -w "%{http_code}\n"            # 200
curl -s https://api.askmydiet.com/api/v1/app_version?platform=ios                 # JSON
curl -s -o /dev/null -w "%{http_code}\n" https://api.askmydiet.com/admin          # 404: the API host has no web pages
curl -sI https://app.askmydiet.com/ | head -3                                     # 302 to /pro
curl -sI https://www.askmydiet.com/ | head -3                                     # 301 to askmydiet.com
curl -s -o /dev/null -w "%{http_code}\n" https://askmydiet.com/privacy/           # 200
```

Then create yourself an admin, as `ubuntu`: `cd /var/www/askmydiet; RAILS_ENV=production bin/rails 'admin:grant[you@example.com]'`.

## Check YJIT

Rails turns YJIT on in production only if Ruby was built with it. This asks the Ruby the web service runs:

```bash
/home/ubuntu/.rvm/gems/default/wrappers/ruby --yjit -e 'p(defined?(RubyVM::YJIT) && RubyVM::YJIT.enabled?)'
```

It must print `true`. Otherwise: `sudo apt install -y rustc`, then as `ubuntu` rebuild the same version
(`ruby -v`) with `rvm reinstall <version>`, run `bundle install` in the app folder and restart both services.
Rebuilding can remove installed gems, so plan for a short outage.

## Updating service and nginx files

`deploy.sh` releases the code only; it never touches `/etc`. When a release changes a service or nginx file, compare
it with the server's copy and carry over just the lines that changed:

```bash
diff /etc/systemd/system/askmydiet-web.service /var/www/askmydiet/deploy/systemd/askmydiet-web.service
diff /etc/systemd/system/askmydiet-jobs.service /var/www/askmydiet/deploy/systemd/askmydiet-jobs.service
diff /etc/nginx/sites-available/askmydiet.conf /var/www/askmydiet/deploy/nginx/askmydiet.conf
```

For the performance release:

- **Jobs service:** set `Environment=RAILS_MAX_THREADS=10` for 8 coach reply threads (3 at 5 or unset). Coach replies
  now have their own worker process, so check free memory (`free -h`). `/etc/askmydiet/env` overrides the service file.
- **nginx:** add the `gzip` lines from the API server block of `nginx/askmydiet.conf` to the server's API block.
- After editing: `sudo systemctl daemon-reload && sudo systemctl restart askmydiet-web askmydiet-jobs`, and
  `sudo nginx -t && sudo systemctl reload nginx`.

JSON compression is on if this prints `content-encoding: gzip` (use any signed-in endpoint with more than 1 KB of data):

```bash
curl -s -D - -o /dev/null -H "Accept-Encoding: gzip" -H "Authorization: Bearer $TOKEN" https://api.askmydiet.com/api/v1/meal_logs | grep -i content-encoding
```

Estimates and recipe batches can run as jobs (the app asks for it with `background`), and check-ins are one job each.
So both services must run the same release: restart `askmydiet-jobs` along with the web service (`deploy.sh` does),
and watch it, because without it those requests are never answered. Release the server before an app build that uses
background requests; older app builds keep working.

## Everyday

| | |
|---|---|
| Release | as `ubuntu`: `cd /var/www/askmydiet && ./deploy/deploy.sh <branch>` |
| Logs | web: `log/puma.access.log` and `log/puma.error.log` in the app folder, plus `journalctl -u askmydiet-web -f`; jobs: `journalctl -u askmydiet-jobs -f`; `/var/log/nginx/error.log` |
| Restart | `sudo systemctl restart askmydiet-web askmydiet-jobs` |
| Backups | nightly 03:15 into `/var/backups/askmydiet` (14 days). **Copy them off the server.** Restore: `pg_restore --clean --dbname coach_diet_api_production file.dump` |
| Photos | on local disk unless `AWS_S3_BUCKET` is set. S3 is better: it survives losing the server |
| Health check | point an uptime monitor at `https://api.askmydiet.com/up` |

Notes
- `bin/jobs` is separate from Puma on purpose: a restart of the web process never interrupts a coach reply being written, and the
  recurring jobs (reminders, check-ins) run in exactly one place. Puma only enqueues jobs. Do not set `SOLID_QUEUE_IN_PUMA`: it no longer exists.
- nginx sets `X-Forwarded-For` to the real peer address, so the Rack::Attack throttles see each user's own IP.
- The coach needs outbound HTTPS to `api.anthropic.com`. If you use a local model (`ollama:...`), set `OLLAMA_HOST` to a private machine.
- Rails also enforces HTTPS (`force_ssl`) and trusts the proxy header, so only nginx should reach Puma (it listens on a Unix socket).

## Backups and account deletion

The Privacy Policy promises that a deleted account is gone from backups within 30 days. To keep that true:

- `backup.sh` keeps 14 days on the server. Whatever copies them off the server (OVH Object Storage or another machine) must also
  delete after at most 14 days (a lifecycle rule on the bucket, or the same `find -mtime +14`). Do not keep monthly or yearly archives.
- After restoring a backup, delete again every account that was deleted since that backup was taken (users can ask you for the list,
  or compare with the `coach_engagements`/support emails); otherwise a deleted user comes back.
- Keep the backup folder readable only by the user that runs the backup, and encrypt the off-server copy.

