#!/usr/bin/env bash
set -Eeuo pipefail
sha=${1:?release SHA required}
[[ $sha =~ ^[0-9a-f]{40}$ ]]
release=/tmp/digital-release-$sha
app=/var/www/digital.worldcashbox.ru
backup=/root/backups/digital-deploy-$(date -u +%Y%m%dT%H%M%SZ)-${sha:0:8}
exec 9>/run/lock/wcb-digital-deploy.lock
flock -n 9 || { echo 'another Digital deployment is running' >&2; exit 1; }
umask 077
mkdir -m 700 "$backup"
cp -a "$app/dist" "$app/assistant-server" "$app/node_modules" "$app/package.json" "$app/package-lock.json" "$backup/"
test -s "$backup/dist/server/entry.mjs"
test -s "$backup/assistant-server/server.mjs"
test -d "$backup/node_modules/astro"
mkdir "$release/unpacked"
tar -xzf "$release/digital-release.tar.gz" -C "$release/unpacked"
test -s "$release/unpacked/dist/server/entry.mjs"
test -s "$release/unpacked/assistant-server/server.mjs"
test -d "$release/unpacked/node_modules/astro"
test -d "$release/unpacked/dist/client/_astro"
changed=0
swapped=0
rollback() {
  local status=$?
  trap - ERR
  echo "Deployment failed; restoring previous code from $backup" >&2
  if (( changed )); then
    rsync -a "$backup/dist/" "$app/dist/" || true
    rsync -a "$backup/assistant-server/" "$app/assistant-server/" || true
    cp -a "$backup/package.json" "$backup/package-lock.json" "$app/" || true
    if (( swapped )); then
      mv "$app/node_modules" "$release/failed-node_modules" || true
      mv "$release/old-node_modules" "$app/node_modules" || true
    fi
    chown -R wcb-sites:wcb-sites "$app/dist" "$app/assistant-server" "$app/node_modules" "$app/package.json" "$app/package-lock.json" || true
    wcb-pm2 wcb-sites restart digital digital-api || true
  fi
  echo "Rollback attempted; verify health; release retained at $release" >&2
  exit "$status"
}
trap rollback ERR
# Publish hashed assets before HTML and retain old assets for open pages.
changed=1
rsync -a "$release/unpacked/dist/client/_astro/" "$app/dist/client/_astro/"
rsync -a --exclude '/client/_astro/' "$release/unpacked/dist/" "$app/dist/"
rsync -a "$release/unpacked/assistant-server/" "$app/assistant-server/"
cp -a "$release/unpacked/package.json" "$release/unpacked/package-lock.json" "$app/"
mv "$app/node_modules" "$release/old-node_modules"
# Mark immediately so rollback can restore even if the second rename fails.
swapped=1
mv "$release/unpacked/node_modules" "$app/node_modules"
chown -R wcb-sites:wcb-sites "$app/dist" "$app/assistant-server" "$app/node_modules" "$app/package.json" "$app/package-lock.json"
wcb-pm2 wcb-sites restart digital digital-api
for attempt in {1..30}; do
  if curl -fsS http://127.0.0.1:3100/api/health >/dev/null && curl -fsS -o /dev/null http://127.0.0.1:4321/; then break; fi
  sleep 2
done
curl -fsS http://127.0.0.1:3100/api/health >/dev/null
curl -fsS -o /dev/null https://digital.worldcashbox.ru/create
printf '%s\n' "$sha" > "$app/.deployed-revision"
chown wcb-sites:wcb-sites "$app/.deployed-revision"
trap - ERR
rm -rf -- "$release"
echo "Deployed $sha; rollback backup: $backup"
