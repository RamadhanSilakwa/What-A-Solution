-- Runs after local_stub.sql, both migrations and permissions.sql, on a throwaway database only.
\set ON_ERROR_STOP on
\set QUIET on
reset role;
update members set active = true where name = 'Faith';
select business_id as a from members where name = 'Grace' \gset
set role authenticated;
set test.uid = '00000000-0000-0000-0000-000000000001';
select public.expect((select count(*) from stock_items) = 10 and (select sum(qty) from stock_items) = 0, 'stock starts at zero');
select move_stock('water', 100, 'Adjustment', 'opening'), move_stock('caps', 10, 'Received', 'x'), move_stock('b1', 1, 'Received', 'x');
select public.expect_fail($$update stock_items set qty = 999$$, 'stock cannot be edited directly');
select public.expect_fail($$insert into payments (business_id,sale_id,amount,method,staff_id) select business_id,'z',5,'Cash',user_id from members limit 1$$, 'payments cannot be inserted directly');
select public.expect_fail($$select change_stock((select business_id from members limit 1), 'water', 5, 'x', 'x')$$, 'internal stock helper not callable');

set test.uid = '00000000-0000-0000-0000-000000000003';
select record_sale('s1', 'c1', '[{"productId":"r20","qty":2,"price":1}]', 0, 0, 50, 'Cash', '', null, 220);
select public.expect((select total from sales where id='s1') = 220, 'database price used, not the sent price');
select public.expect((select qty from stock_items where id='water') = 60 and (select qty from stock_items where id='caps') = 8, 'sale reduces water and seals');
select record_sale('s1', 'c1', '[{"productId":"r20","qty":2}]', 0, 0, 50, 'Cash', '', null, 220);
select public.expect((select count(*) from sales) = 1 and (select qty from stock_items where id='water') = 60, 'repeated request sells once');
select public.expect_fail($$select record_sale('s2', null, '[{"productId":"b1","qty":1},{"productId":"r20","qty":9}]', 0, 0, 1040, 'Cash', '', null, 1040)$$, 'oversell refused');
select public.expect((select qty from stock_items where id='b1') = 1, 'refused sale leaves other stock untouched');
select public.expect_fail($$select record_sale('s3', null, '[{"productId":"b1","qty":1}]', 0, 0, 0, 'Cash', '', null, 50)$$, 'walk-in credit refused');
select public.expect_fail($$select record_sale('s4', null, '[{"productId":"b1","qty":1}]', 0, 0, 40, 'Cash', '', null, 40)$$, 'stale total refused');
select public.expect_fail($$select record_sale('s5', null, '[{"productId":"b1","qty":1}]', 0, 0, 50, 'Cash', '', 'd1', 50)$$, 'attendant cannot complete deliveries');
select public.expect_fail($$select move_stock('water', 500, 'Adjustment', 'x')$$, 'attendant cannot adjust stock');
select public.expect_fail($$select record_production(current_date - 1, 10, 5, '{}', '')$$, 'attendant cannot record production');
select public.expect_fail($$select record_payment('c1', 500, 'Cash', '')$$, 'overpayment refused');
select record_payment('c1', 170, 'M-Pesa', '');
select public.expect((select sum(amount) from payments) = 220, 'debt settled');
select public.expect((select count(*) from staff_names()) = 2, 'colleague names visible');

set test.uid = '00000000-0000-0000-0000-000000000002';
select public.expect((select count(*) from sales) = 0 and (select count(*) from payments) = 0, 'other business sees no sales');
select public.expect_fail($$select record_payment('c1', 1, 'Cash', '')$$, 'cannot touch another business customer');
reset role; set role anon;
select public.expect_fail($$select record_sale('s9', null, '[]', 0, 0, 0, 'Cash', '', null, 0)$$, 'signed-out visitor cannot sell');
