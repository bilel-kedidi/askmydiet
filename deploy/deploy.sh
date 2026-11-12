#!/usr/bin/env bash
# Run on the server as the askmydiet user, from /var/www/askmydiet/app:   ./deploy/deploy.sh
# Pulls the code, installs gems, migrates all four databases, publishes the website and restarts the services.
set -euo pipefail
cd /var/www/askmydiet

export RAILS_ENV=production
BRANCH="${1:-main}"

git fetch --quiet origin

# `git reset --hard` below discards local edits to tracked files (config/database.yml, config/credentials.yml.enc...).
# Keep a copy first, and say so, instead of destroying them silently. Server-specific settings belong in
# /etc/askmydiet/env (DATABASE_URL, RAILS_MASTER_KEY, SECRET_KEY_BASE), which a deploy never touches.
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  SAVED="${DEPLOY_BACKUP_DIR:-$HOME/deploy-local-changes}/$(date +%Y%m%d-%H%M%S)"
  mkdir -p "$SAVED"
  git diff HEAD > "$SAVED/changes.patch"
  git diff HEAD --name-only | while read -r f; do mkdir -p "$SAVED/$(dirname "$f")"; cp -p "$f" "$SAVED/$f" 2>/dev/null || true; done
  echo "WARNING: local changes to tracked files were overwritten by this deploy. Copies kept in $SAVED" >&2
fi

git checkout --quiet "$BRANCH"

bundle config set --local deployment true
bundle config set --local without "development test"
bundle install --quiet

# Creates missing databases and runs pending migrations for primary, cache, queue and cable.
bin/rails db:prepare

# The static site is plain files: copy them where nginx reads them.
rsync -a --delete --exclude build.py --exclude README.md --exclude _headers website/ /var/www/askmydiet/www/

# Restart both services (sudoers rule in deploy/sudoers-askmydiet allows exactly this).
sudo systemctl restart askmydiet-web askmydiet-jobs

# Wait for the health check.
for i in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:3100/up >/dev/null 2>&1; then echo "Deployed $(git rev-parse --short HEAD): healthy."; exit 0; fi
  sleep 1
done
echo "Deployed but /up did not answer within 30 s: check 'journalctl -u askmydiet-web -n 50'." >&2
exit 1
