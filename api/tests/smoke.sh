#!/bin/bash
# API smoke test against a throwaway local MySQL/MariaDB. Needs php-cli, php-mysql, curl, jq.
# DB_DSN / DB_USER / DB_PASS point at an EMPTY database.
set -euo pipefail
cd "$(dirname "$0")/.."
T=$(mktemp -d); P=${PORT:-8199}; A="http://127.0.0.1:$P"; TOKEN=$(printf 'a%.0s' {1..64})
mkdir -p "$T/pohjoiseen-private" "$T/pohjoiseen-data/app"; cp private/*.php "$T/pohjoiseen-private/"; cp -r migrations "$T/pohjoiseen-private/"
ls migrations/*.sql | sort | tail -1 | xargs basename -s .sql > "$T/pohjoiseen-private/migrations/.deployed"
cat > "$T/pohjoiseen-private/config.php" <<P
<?php return ['db_dsn'=>'$DB_DSN','db_user'=>'$DB_USER','db_pass'=>'$DB_PASS','admin_token'=>'$TOKEN'];
P
POHJOISEEN_PRIVATE="$T/pohjoiseen-private" php -S 127.0.0.1:$P public/index.php >"$T/log" 2>&1 & S=$!
[ -n "${KEEP:-}" ] || trap 'kill $S; rm -rf "$T"' EXIT
sleep 1
ok() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: got $2, want $3"; cat "$T/log"; exit 1; fi; }
code() { curl -s -o "$T/out" -w '%{http_code}' "$@"; }
ok health "$(code $A/health)" 200
ok 'sync needs login' "$(code -X POST $A/sync)" 401
ok 'admin needs token' "$(code -X POST $A/admin/set-user)" 403
ok 'set user' "$(code -X POST -H "X-Admin-Token: $TOKEN" -d '{"username":"test","display_name":"Test","password":"correct horse battery"}' $A/admin/set-user)" 200
ok 'wrong password' "$(code -d '{"username":"test","password":"nope"}' $A/auth/login)" 401
ok login "$(code -d '{"username":"test","password":"correct horse battery"}' $A/auth/login)" 200
H="Authorization: Bearer $(jq -r .token "$T/out")"
s() { curl -s -H "$H" -d "$1" $A/sync; }
ok 'first sync' "$(s '{"cards":{"1-a":{"b":1,"t":100,"due":900}},"settings":{"level":3,"placed":true,"t":50}}' | jq -c .)" '{"cards":{"1-a":{"b":1,"t":100,"due":900}},"settings":{"level":3,"placed":true,"t":50}}'
ok 'older loses' "$(s '{"cards":{"1-a":{"b":0,"t":99,"due":1}}}' | jq -c .cards)" '{"1-a":{"b":1,"t":100,"due":900}}'
ok 'newer wins' "$(s '{"cards":{"1-a":{"b":2,"t":101,"due":950}}}' | jq -c .cards)" '{"1-a":{"b":2,"t":101,"due":950}}'
ok 'undone rating' "$(s '{"cards":{"1-a":{"b":0,"t":102,"due":0}}}' | jq -c .cards)" '{"1-a":{"b":0,"t":102,"due":0}}'
ok 'settings kept' "$(s '{"settings":{"level":1,"placed":false,"t":0}}' | jq -c .settings.level)" 3
ok 'bad card' "$(s '{"cards":{"1-a":{"b":9,"t":1,"due":1}}}' | jq -r .error)" invalid_card
ok 'no release yet' "$(curl -s -H "$H" $A/app/latest | jq -c .)" '{"latest":null}'
D="$T/pohjoiseen-data/app"; head -c 5000 /dev/urandom > "$D/upload.apk"; cp "$D/upload.apk" "$T/apk"
echo "{\"version\":\"0.2.0\",\"sha256\":\"$(sha256sum "$T/apk" | cut -c1-64)\",\"notes\":[\"Hei\"]}" > "$D/pending.json"
ok 'health publishes it' "$(curl -s $A/health | jq -c .)" '{"ok":true,"app":"0.2.0"}'
ok 'release offered' "$(curl -s -H "$H" $A/app/latest | jq -c .)" '{"latest":{"version":"0.2.0","size":5000,"notes":["Hei"]}}'
L=$(curl -s -H "$H" $A/app/apk-link | jq -r .path); curl -s "$A$L" -o "$T/got"
ok 'apk intact' "$(cmp "$T/apk" "$T/got" && echo same)" same
ok 'link is signed' "$(code "$A${L}0")" 403
echo '{"version":"0.3.0","sha256":"00","notes":[]}' > "$D/pending.json"; echo x > "$D/upload.apk"
ok 'cut-short upload refused' "$(curl -s -H "$H" $A/app/latest | jq -r .latest.version)" 0.2.0
CODE=$(curl -s -X POST -H "$H" $A/me/invites | jq -r .code); ok 'invite code' "${#CODE}" 14
su() { code -d "{\"code\":\"$1\",\"username\":\"$2\",\"display_name\":\"Kaveri\",\"password\":\"$3\"}" $A/auth/signup; }
ok 'signup needs a code' "$(su WRONG kaveri 'another long password')" 403
ok 'signup short password' "$(su "$CODE" kaveri short)" 400
ok 'signup name taken' "$(su "$CODE" test 'another long password')" 409
ok signup "$(su "$(tr A-Z- 'a-z ' <<<"$CODE")" kaveri 'another long password')" 200
K="Authorization: Bearer $(jq -r .token "$T/out")"
ok 'code works once' "$(su "$CODE" kolmas 'another long password')" 403
ok 'progress is separate' "$(curl -s -H "$K" -d '{}' $A/sync | jq -c .cards)" '{}'
ok 'new name' "$(curl -s -H "$K" -d '{"display_name":"Uusi"}' $A/me/name | jq -r .display_name)" Uusi
ok 'password: wrong one' "$(code -H "$K" -d '{"password":"no","new_password":"a third long password"}' $A/me/password)" 403
code -d '{"username":"kaveri","password":"another long password"}' $A/auth/login >/dev/null; K2="Authorization: Bearer $(jq -r .token "$T/out")"
ok 'password changed' "$(code -H "$K" -d '{"password":"another long password","new_password":"a third long password"}' $A/me/password)" 200
ok 'other device out' "$(code -H "$K2" $A/me)" 401
ok 'this device stays' "$(code -H "$K" $A/me)" 200
ok 'sign out others' "$(curl -s -X POST -H "$K" $A/me/signout-others | jq .ended)" 0
ok 'delete needs password' "$(code -H "$K" -d '{}' $A/me/delete)" 403
ok 'account deleted' "$(code -H "$K" -d '{"password":"a third long password"}' $A/me/delete)" 200
ok 'and signed out' "$(code -H "$K" $A/me)" 401
ok 'first user untouched' "$(code -H "$H" $A/me)" 200
for i in 1 2 3 4 5; do code -d '{"username":"other","password":"x"}' $A/auth/login >/dev/null; done
ok throttled "$(code -d '{"username":"other","password":"x"}' $A/auth/login)" 429
[ -n "${KEEP:-}" ] || { ok logout "$(code -X POST -H "$H" $A/auth/logout)" 200; ok 'signed out' "$(code -H "$H" $A/me)" 401; }
echo 'All good.'
