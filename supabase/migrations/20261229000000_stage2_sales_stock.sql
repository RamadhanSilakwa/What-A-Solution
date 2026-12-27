-- Stage 2: stock, sales, payments and production. Run once, after the stage 1 file.
-- The app can only READ these tables. Every change goes through a function that checks the role
-- and updates stock, sale and money together (all of it happens, or none of it).

alter table public.businesses add column next_sale_no integer not null default 1001;

create table public.stock_items (
  business_id uuid not null references public.businesses (id) on delete cascade,
  id text not null,
  name text not null,
  grp text not null,
  unit text not null,
  qty numeric(14,2) not null default 0 check (qty >= 0),
  min numeric(14,2) not null default 0 check (min >= 0),
  unit_cost numeric(12,2) not null default 0,
  primary key (business_id, id)
);
create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  item_id text not null,
  qty numeric(14,2) not null,
  type text not null,
  note text not null default '',
  staff_id uuid not null
);
create table public.sales (
  business_id uuid not null references public.businesses (id) on delete cascade,
  id text not null,
  no text not null,
  created_at timestamptz not null default clock_timestamp(),
  customer_id text,
  lines jsonb not null,
  discount numeric(12,2) not null,
  fee numeric(12,2) not null,
  total numeric(12,2) not null,
  staff_id uuid not null,
  delivery_id text,
  primary key (business_id, id),
  unique (business_id, no),
  foreign key (business_id, customer_id) references public.customers (business_id, id)
);
create unique index one_sale_per_delivery on public.sales (business_id, delivery_id) where delivery_id is not null;
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  sale_id text not null,
  customer_id text,
  amount numeric(12,2) not null check (amount > 0),
  method text not null check (method in ('Cash', 'M-Pesa', 'Bank', 'Other')),
  ref text not null default '',
  staff_id uuid not null,
  foreign key (business_id, sale_id) references public.sales (business_id, id)
);
create table public.production_runs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  run_date date not null,
  raw numeric(12,2) not null check (raw > 0),
  output numeric(12,2) not null check (output >= 0 and output <= raw),
  activities text[] not null default '{}',
  notes text not null default '',
  staff_id uuid not null
);

-- A new business starts with every stock item at zero; enter opening stock with Inventory > Adjust.
create function public.add_stock_items() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.stock_items (business_id, id, name, grp, unit, min, unit_cost)
  select new.id, v.* from (values
    ('water', 'Purified water', 'Water', 'L', 1000, 1.2), ('raw', 'Raw water', 'Water', 'L', 2500, 0.5),
    ('filled189', 'Filled 18.9 L containers', 'Containers', 'pcs', 15, 450), ('filled20', 'Filled 20 L containers', 'Containers', 'pcs', 10, 480),
    ('empty189', 'Empty 18.9 L bottles', 'Containers', 'pcs', 25, 420), ('empty20', 'Empty 20 L bottles', 'Containers', 'pcs', 15, 450),
    ('b05', '500 ml bottled water', 'Bottled', 'pcs', 100, 16), ('b1', '1 L bottled water', 'Bottled', 'pcs', 60, 28),
    ('caps', 'Caps and seals', 'Packaging', 'pcs', 200, 4), ('labels', 'Branded labels', 'Packaging', 'pcs', 200, 3)
  ) as v;
  return new;
end $$;
create trigger stock_for_new_business after insert on public.businesses for each row execute function public.add_stock_items();
-- businesses created during stage 1
insert into public.stock_items (business_id, id, name, grp, unit, min, unit_cost)
select b.id, v.* from public.businesses b cross join (values
  ('water', 'Purified water', 'Water', 'L', 1000, 1.2), ('raw', 'Raw water', 'Water', 'L', 2500, 0.5),
  ('filled189', 'Filled 18.9 L containers', 'Containers', 'pcs', 15, 450), ('filled20', 'Filled 20 L containers', 'Containers', 'pcs', 10, 480),
  ('empty189', 'Empty 18.9 L bottles', 'Containers', 'pcs', 25, 420), ('empty20', 'Empty 20 L bottles', 'Containers', 'pcs', 15, 450),
  ('b05', '500 ml bottled water', 'Bottled', 'pcs', 100, 16), ('b1', '1 L bottled water', 'Bottled', 'pcs', 60, 28),
  ('caps', 'Caps and seals', 'Packaging', 'pcs', 200, 4), ('labels', 'Branded labels', 'Packaging', 'pcs', 200, 3)
) as v;

-- internal helpers (not callable from the app)
create function public.require_member(roles text[] default array['owner','manager','attendant'], out b uuid, out r text)
language plpgsql security definer set search_path = '' as $$
begin
  select business_id, role into b, r from public.members where user_id = auth.uid() and active;
  if b is null then raise exception 'Please sign in again.'; end if;
  if not r = any (roles) then raise exception 'Your role is not allowed to do this.'; end if;
end $$;

create function public.change_stock(b uuid, item text, change numeric, kind text, why text) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.stock_items;
begin
  if change = 0 then return; end if;
  select * into i from public.stock_items where business_id = b and id = item for update; -- queue concurrent sales
  if not found then raise exception 'Stock item not found.'; end if;
  if i.qty + change < 0 then raise exception 'Not enough %: % % in stock, % needed.', lower(i.name), trim_scale(i.qty), i.unit, trim_scale(-change); end if;
  update public.stock_items set qty = qty + change where business_id = b and id = item;
  insert into public.stock_movements (business_id, item_id, qty, type, note, staff_id) values (b, item, change, kind, why, auth.uid());
end $$;

create function public.record_sale(sale_id text, customer text, lines jsonb, discount numeric, fee numeric, paid numeric,
  method text, ref text, delivery text, expected_total numeric) returns text
language plpgsql security definer set search_path = '' as $$
declare m record; l jsonb; p public.products; n integer; swap boolean; price numeric; gross numeric := 0; total numeric; saved jsonb := '[]'; number text; c record;
begin
  m := public.require_member(case when delivery is null then array['owner','manager','attendant'] else array['owner','manager'] end);
  -- the same request sent twice must not sell twice
  select s.no into number from public.sales s where s.business_id = m.b and s.id = sale_id;
  if found then return number; end if;
  if coalesce(jsonb_array_length(lines), 0) = 0 then raise exception 'Add at least one product.'; end if;
  if fee < 0 or (fee > 0 and delivery is null) then raise exception 'Delivery fee is not valid.'; end if;

  -- also locks the business row, so sales of one business are processed one at a time
  update public.businesses set next_sale_no = next_sale_no + 1 where id = m.b returning 'AF-' || (next_sale_no - 1) into number;

  for l in select * from jsonb_array_elements(lines) loop
    select * into p from public.products where business_id = m.b and id = l->>'productId' and (active or delivery is not null);
    if not found then raise exception 'A product is no longer on sale. Reload the page.'; end if;
    if (l->>'qty')::numeric <= 0 or (l->>'qty')::numeric <> trunc((l->>'qty')::numeric) then raise exception 'Quantities must be whole numbers above zero.'; end if;
    n := (l->>'qty')::integer;
    swap := p.kind = 'refill' and p.stock_id is not null and coalesce((l->>'filled')::boolean, false);
    -- counter sales use the database price; a delivery keeps the price agreed when it was booked
    price := case when delivery is null then p.price else (l->>'price')::numeric end;
    if price is null or price < 0 then raise exception 'Price is not valid.'; end if;
    gross := gross + n * price;
    saved := saved || jsonb_build_object('productId', p.id, 'name', p.name, 'qty', n, 'price', price, 'litres', p.litres, 'filled', swap);
    if p.kind = 'bottled' then perform public.change_stock(m.b, p.stock_id, -n, 'Sale', number);
    elsif swap then
      perform public.change_stock(m.b, p.stock_id, -n, 'Sale', number);
      perform public.change_stock(m.b, p.empty_id, n, 'Returned', number);
    else
      perform public.change_stock(m.b, 'water', -n * p.litres, 'Sale', number);
      if p.kind = 'refill' then perform public.change_stock(m.b, 'caps', -n, 'Sale', number); end if;
    end if;
  end loop;

  if discount < 0 or discount > gross then raise exception 'Discount must be between zero and the subtotal.'; end if;
  total := gross - discount + fee;
  if total <> expected_total then raise exception 'Prices have changed. Reload the page and try again.'; end if;
  if paid < 0 or paid > total then raise exception 'Amount paid must be between zero and the total.'; end if;
  if paid < total and customer is null then raise exception 'Credit and part payments need a registered customer.'; end if;

  insert into public.sales (business_id, id, no, customer_id, lines, discount, fee, total, staff_id, delivery_id)
  values (m.b, sale_id, number, customer, saved, discount, fee, total, auth.uid(), delivery);
  if paid > 0 then
    insert into public.payments (business_id, sale_id, customer_id, amount, method, ref, staff_id) values (m.b, sale_id, customer, paid, method, ref, auth.uid());
  end if;
  return number;
end $$;

-- Debt repayment: oldest unpaid sales first.
create function public.record_payment(customer text, amount numeric, method text, ref text) returns void
language plpgsql security definer set search_path = '' as $$
declare m record; s record; left_ numeric := amount; a numeric;
begin
  m := public.require_member();
  if amount is null or amount <= 0 or amount <> round(amount, 2) then raise exception 'Enter an amount above zero.'; end if;
  perform 1 from public.customers where business_id = m.b and id = customer for update; -- no double settlement
  if not found then raise exception 'Customer not found.'; end if;
  for s in select x.id, x.total - coalesce((select sum(p.amount) from public.payments p where p.business_id = m.b and p.sale_id = x.id), 0) as owed
           from public.sales x where x.business_id = m.b and x.customer_id = customer order by x.created_at loop
    continue when s.owed <= 0 or left_ <= 0;
    a := least(left_, s.owed); left_ := left_ - a;
    insert into public.payments (business_id, sale_id, customer_id, amount, method, ref, staff_id) values (m.b, s.id, customer, a, method, ref, auth.uid());
  end loop;
  if left_ > 0 then raise exception 'That is more than this customer owes.'; end if;
end $$;

create function public.move_stock(item text, change numeric, kind text, why text) returns void
language plpgsql security definer set search_path = '' as $$
declare m record;
begin
  m := public.require_member(case when kind = 'Adjustment' then array['owner','manager'] else array['owner','manager','attendant'] end);
  if kind not in ('Received', 'Adjustment', 'Damaged / lost') or change is null or change = 0
     or (kind = 'Received' and change < 0) or (kind = 'Damaged / lost' and change > 0) then raise exception 'That stock change is not valid.'; end if;
  perform public.change_stock(m.b, item, change, kind, why);
end $$;

create function public.fill_containers(size text, how_many integer) returns void
language plpgsql security definer set search_path = '' as $$
declare m record; litres numeric; why text;
begin
  m := public.require_member();
  if size not in ('189', '20') or how_many is null or how_many <= 0 then raise exception 'Enter a whole number of containers.'; end if;
  litres := case size when '189' then 18.9 else 20 end; why := 'Filled ' || how_many || ' x ' || litres || ' L';
  perform public.change_stock(m.b, 'empty' || size, -how_many, 'Filled', why);
  perform public.change_stock(m.b, 'filled' || size, how_many, 'Filled', why);
  perform public.change_stock(m.b, 'water', -how_many * litres, 'Filled', why);
  perform public.change_stock(m.b, 'caps', -how_many, 'Filled', why);
end $$;

create function public.record_production(run_date date, raw numeric, output numeric, activities text[], notes text) returns void
language plpgsql security definer set search_path = '' as $$
declare m record;
begin
  m := public.require_member(array['owner','manager']);
  if raw is null or raw <= 0 or output is null or output < 0 or output > raw then raise exception 'Purified output must be between zero and the raw water processed.'; end if;
  if run_date > (now() at time zone 'Africa/Nairobi')::date then raise exception 'Production date cannot be in the future.'; end if;
  perform public.change_stock(m.b, 'raw', -raw, 'Production', 'Production run ' || run_date);
  perform public.change_stock(m.b, 'water', output, 'Production', 'Production run ' || run_date);
  insert into public.production_runs (business_id, run_date, raw, output, activities, notes, staff_id) values (m.b, run_date, raw, output, activities, notes, auth.uid());
end $$;

create function public.set_min(item text, level numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare m record;
begin
  m := public.require_member(array['owner','manager']);
  update public.stock_items set min = level where business_id = m.b and id = item;
end $$;

-- Colleagues' names for receipts and histories (not their logins).
create function public.staff_names() returns table (user_id uuid, name text, role text, active boolean)
language sql stable security definer set search_path = '' as
$$ select x.user_id, x.name, x.role, x.active from public.members x
   where x.business_id = (select business_id from public.members y where y.user_id = auth.uid() and y.active) $$;

do $$ declare t text; begin
  foreach t in array array['stock_items', 'stock_movements', 'sales', 'payments', 'production_runs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "staff read own business" on public.%I for select to authenticated using (public.my_role(business_id) is not null)', t);
  end loop;
end $$;

revoke execute on function public.add_stock_items(), public.require_member(text[]), public.change_stock(uuid, text, numeric, text, text),
  public.record_sale(text, text, jsonb, numeric, numeric, numeric, text, text, text, numeric), public.record_payment(text, numeric, text, text),
  public.move_stock(text, numeric, text, text), public.fill_containers(text, integer), public.record_production(date, numeric, numeric, text[], text),
  public.set_min(text, numeric), public.staff_names() from public, anon, authenticated;
grant execute on function public.record_sale(text, text, jsonb, numeric, numeric, numeric, text, text, text, numeric), public.record_payment(text, numeric, text, text),
  public.move_stock(text, numeric, text, text), public.fill_containers(text, integer), public.record_production(date, numeric, numeric, text[], text),
  public.set_min(text, numeric), public.staff_names() to authenticated;
