#!/usr/bin/env bash
# Supabase-mode browser test. Needs PostgreSQL 16 and Playwright. Throwaway database only.
set -e
PG=${PGBIN:-/usr/lib/postgresql/16/bin}; D=$(mktemp -d); chmod 755 "$D"
if [ "$(id -u)" = 0 ]; then chown postgres "$D"; as() { su postgres -c "$1"; }; else as() { bash -c "$1"; }; fi
cp supabase/tests/local_stub.sql supabase/migrations/*.sql "$D"; chmod 644 "$D"/*.sql
as "$PG/initdb -D $D/db >/dev/null 2>&1 && $PG/pg_ctl -D $D/db -o '-k $D -p 5499 -c listen_addresses=' -l $D/log -w start >/dev/null"
trap 'as "$PG/pg_ctl -D $D/db stop >/dev/null"; rm -rf "$D"; node scripts/build.mjs >/dev/null' EXIT
as "cd $D && for f in local_stub.sql 2026*.sql; do psql -h $D -p 5499 -d postgres -q -v ON_ERROR_STOP=1 -f \$f; done"
psql -h "$D" -p 5499 -U "$([ "$(id -u)" = 0 ] && echo postgres || whoami)" -d postgres -qc "insert into auth.users values ('00000000-0000-0000-0000-000000000001','g@example.test')"
SUPABASE_URL=https://fake.supabase.test SUPABASE_PUBLISHABLE_KEY=sb_publishable_test node scripts/build.mjs
PGDIR="$D" PGUSER="$([ "$(id -u)" = 0 ] && echo postgres || whoami)" node tests/cloud-e2e.cjs
