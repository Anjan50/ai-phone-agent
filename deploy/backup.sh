#!/bin/bash
# Hourly, from cron on the server. The alarm fires if this stops succeeding.
set -euo pipefail
BUCKET=$1 STACK=$2 REGION=$3
f=$(mktemp); trap 'rm -f "$f"' EXIT
docker exec phone-agent-db-1 pg_dump -U agent -Fc agent > "$f"
docker exec -i phone-agent-db-1 pg_restore --list < "$f" > /dev/null   # refuse to store a broken file
aws s3 cp --no-progress --region "$REGION" "$f" "s3://$BUCKET/backups/$(date -u +%Y/%m/%d/%H%M).dump"
aws cloudwatch put-metric-data --region "$REGION" --namespace "$STACK" --metric-name BackupOk --value 1
