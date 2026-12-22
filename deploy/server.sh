#!/bin/bash
# Runs on the server. Builds a release, waits for live calls to finish, switches over, and goes back if it isn't healthy.
# Usage: server.sh BUCKET RELEASE_KEY STACK REGION
set -euo pipefail
export PATH=/snap/bin:$PATH
BUCKET=$1 KEY=$2 STACK=$3 REGION=$4
cd /opt/phone-agent
exec 9>deploy.lock; flock -n 9 || { echo "another deploy is running"; exit 1; }
new=/opt/phone-agent/releases/$(date +%Y%m%d%H%M%S); old=$(readlink current || true)
mkdir -p "$new"; aws s3 cp --no-progress "s3://$BUCKET/$KEY" - | tar xz -C "$new"
(umask 077; aws ssm get-parameter --region "$REGION" --name "/$STACK/env" --with-decryption --query Parameter.Value --output text > "$new/.env")
mkdir -p "$new/businesses/private"
aws s3 sync --no-progress --delete "s3://$BUCKET/businesses" "$new/businesses/private"

dc() { (cd "$1" && shift && LOG_GROUP="/$STACK" LOG_REGION="$REGION" docker compose -p phone-agent -f compose.yaml -f deploy/compose.aws.yaml "$@"); }
health() { dc "$1" exec -T app python -c "import json,urllib.request as u; print(json.load(u.urlopen('http://127.0.0.1:8000/healthz',timeout=5))['live_calls'])" 2>/dev/null; }

dc "$new" build --quiet app
if [ -n "$old" ]; then
  for _ in $(seq 72); do n=$(health "$old" || echo 0); [ "${n:-0}" = 0 ] && break; echo "waiting for $n live call(s)"; sleep 5; done
fi
dc "$new" up -d --quiet-pull
for i in $(seq 40); do health "$new" >/dev/null && break; sleep 3; done
if ! health "$new" >/dev/null; then
  echo "NEW RELEASE IS NOT HEALTHY"; dc "$new" ps || true
  if [ -n "$old" ]; then echo "going back"; dc "$old" build --quiet app; dc "$old" up -d; fi
  exit 1
fi
ln -sfn "$new" current
files=$(cd "$new" && ls businesses/private/*.yaml 2>/dev/null || true)
dc "$new" exec -T app python -m app.cli load ${files:-businesses/example-motel.yaml businesses/example-restaurant.yaml}
ls -d releases/* | head -n -3 | xargs -r rm -rf
docker image prune -f >/dev/null
echo "DEPLOYED $KEY"
