\set ON_ERROR_STOP on
create function public.expect_fail(q text, label text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'PASS %', label; return; end;
  raise exception 'FAIL %', label;
end $$;
create function public.expect(ok boolean, label text) returns void language plpgsql as $$
begin if ok then raise notice 'PASS %', label; else raise exception 'FAIL %', label; end if; end $$;
grant execute on function public.expect_fail(text, text), public.expect(boolean, text) to anon, authenticated;

insert into auth.users select ('00000000-0000-0000-0000-00000000000' || n)::uuid, 'u' || n || '@example.test' from generate_series(1, 4) n;

set role authenticated;
set test.uid = '00000000-0000-0000-0000-000000000001';
select public.create_business('AquaFresh', 'Grace') as a \gset
select public.expect((select count(*) from products) = 6, 'owner gets starter products');
select public.expect_fail($$select public.create_business('Second', 'Grace')$$, 'one business per login');
insert into customers (business_id, id, name, phone, location, category) values (:'a', 'c1', 'Mary', '0712 000 001', 'Kilimani', 'Household');
select public.expect_fail(format($$insert into customers (business_id,id,name,phone,location,category) values (%L,'c2','Dup','+254712000001','x','Office')$$, :'a'), 'duplicate phone refused');
select public.expect_fail($$delete from customers$$, 'owner cannot delete customers');

set test.uid = '00000000-0000-0000-0000-000000000002';
select public.create_business('Other Water', 'Otto') as b \gset
select public.expect((select count(*) from customers) = 0, 'another business sees no customers of the first');
select public.expect_fail(format($$insert into customers (business_id,id,name,phone,location,category) values (%L,'x','X','0700000009','x','Office')$$, :'a'), 'cannot write into another business');
update customers set name = 'Hacked';
update products set price = 1 where business_id = :'a';

reset role;
select public.expect((select name from customers where id = 'c1') = 'Mary' and not exists (select 1 from products where price = 1), 'cross-business updates change nothing');
insert into members (user_id, business_id, name, role) values ('00000000-0000-0000-0000-000000000003', :'a', 'Faith', 'attendant');

set role authenticated;
set test.uid = '00000000-0000-0000-0000-000000000003';
select public.expect((select count(*) from customers) = 1 and (select count(*) from products) = 6, 'attendant reads own business');
insert into customers (business_id, id, name, phone, location, category) values (:'a', 'c3', 'Peter', '0712 000 003', 'South B', 'Walk-in');
update products set price = 1;
select public.expect(not exists (select 1 from products where price = 1), 'attendant cannot change prices');
select public.expect_fail($$update members set role = 'owner'$$, 'attendant cannot promote themselves');
select public.expect((select count(*) from members) = 1, 'attendant sees only own membership');

reset role;
update members set active = false where name = 'Faith';
set role authenticated;
select public.expect((select count(*) from customers) = 0, 'deactivated staff see nothing');

set test.uid = '00000000-0000-0000-0000-000000000004';
select public.expect((select count(*) from customers) = 0, 'signed-up stranger sees nothing');
reset role;
set role anon;
select public.expect_fail($$select * from customers$$, 'visitor not signed in is refused');
select public.expect_fail($$select public.create_business('x','y')$$, 'visitor cannot create a business');
