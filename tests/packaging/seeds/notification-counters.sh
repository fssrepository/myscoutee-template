#!/usr/bin/env bash
# Replace one fixture at a time, as the development Mongo watcher does.
set -euo pipefail
root="$(cd "$(dirname "$0")/../../.." && pwd)"
mongo=$(docker run --network none --rm -d -v "$root/server/docker/conf/mongodb:/fresh:ro" mongo:8.0.4)
trap 'docker rm -fv "$mongo" >/dev/null' EXIT
docker exec -i "$mongo" bash -es <<'SH'
for attempt in {1..20}; do
  if mongosh --quiet --eval 'db.runCommand({ping:1})' >/dev/null 2>&1; then break; fi
  sleep 1
done
mongosh --quiet demo_db --eval '
db.createUser({user:"guest",pwd:"guest",roles:["dbOwner"]});
db.userNotifications.insertMany([
  {recipientUserId:"a"}, {recipientUserId:"a",readAtIso:null},
  {recipientUserId:"a",readAtIso:"2026-01-01"}, {recipientUserId:"a",hiddenByBlock:true}
]);'
export MONGO_IMPORT_REPLACE_COLLECTIONS=true
echo '[{"userId":"a","activities":{"notifications":0,"tickets":4}},{"userId":"b","activities":{"notifications":9}}]' >/tmp/users.json
MONGO_IMPORT_SINGLE_FILE=/tmp/users.json bash /fresh/mongo_import.sh
mongosh --quiet demo_db --eval '
const check = require("node:assert/strict");
const a = db.users.findOne({userId:"a"}).activities;
check.equal(a.notifications, 2);
check.equal(a.tickets, 4);
check.equal(db.users.findOne({userId:"b"}).activities.notifications, 0);'
echo '[]' >/tmp/userNotifications.json
MONGO_IMPORT_SINGLE_FILE=/tmp/userNotifications.json bash /fresh/mongo_import.sh
mongosh --quiet demo_db --eval '
require("node:assert/strict").equal(db.users.findOne({userId:"a"}).activities.notifications, 0);'
SH
