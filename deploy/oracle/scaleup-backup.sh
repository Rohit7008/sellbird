#!/usr/bin/env bash
# Nightly copy of the database; keeps 14 days.
set -euo pipefail
mkdir -p /opt/scaleup/backups
sqlite3 /opt/scaleup/data/sellbird.db ".backup /opt/scaleup/backups/sellbird-$(date +%F).db"
find /opt/scaleup/backups -name 'sellbird-*.db' -mtime +14 -delete
