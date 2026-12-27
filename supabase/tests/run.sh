#!/usr/bin/env bash
# Permission and stock tests on a throwaway local PostgreSQL. Usage: bash supabase/tests/run.sh
set -e
PG=${PGBIN:-/usr/lib/postgresql/16/bin}; D=$(mktemp -d); chmod 755 "$D"
if [ "$(id -u)" = 0 ]; then chown postgres "$D"; as() { su postgres -c "$1"; }; else as() { bash -c "$1"; }; fi
cp supabase/tests/*.sql supabase/migrations/*.sql "$D"; chmod 644 "$D"/*.sql
as "$PG/initdb -D $D/db >/dev/null 2>&1 && $PG/pg_ctl -D $D/db -o '-k $D -p 5499 -c listen_addresses=' -l $D/log -w start >/dev/null"
trap 'as "$PG/pg_ctl -D $D/db stop >/dev/null"; rm -rf "$D"' EXIT
Q="psql -h $D -p 5499 -d postgres -q -t -v ON_ERROR_STOP=1"
as "cd $D && for f in local_stub.sql 2026*.sql permissions.sql stage2.sql; do $Q -f \$f 2>&1 | grep -E 'PASS|FAIL|ERROR' || true; done"
# two tills try to sell the last bottle at the same moment
ME="set role authenticated; set test.uid='00000000-0000-0000-0000-000000000001';"
SELL() { echo "select record_sale('$1', null, '[{\"productId\":\"b1\",\"qty\":1}]', 0, 0, 50, 'Cash', '', null, 50)"; }
echo "$ME begin; $(SELL t1); select pg_sleep(1); commit;" > "$D/one.sql"; echo "$ME $(SELL t2);" > "$D/two.sql"; chmod 644 "$D"/o*.sql "$D"/t*.sql
as "$Q -f $D/one.sql >/dev/null 2>&1 & sleep 0.4; $Q -f $D/two.sql >/dev/null 2>&1; wait" || true
as "$Q -c \"select case when (select qty from public.stock_items where id='b1' and qty = 0 limit 1) = 0 and (select count(*) from public.sales where id in ('t1','t2')) = 1 then 'PASS only one till sells the last bottle' else 'FAIL double sale' end\""
