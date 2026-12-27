-- Stage 1: businesses, staff membership, products and customers.

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);

create table public.members (
  user_id uuid primary key references auth.users (id) on delete cascade, -- one business per login
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null,
  phone text not null default '',
  role text not null check (role in ('owner', 'manager', 'attendant')),
  active boolean not null default true
);

create table public.products (
  business_id uuid not null references public.businesses (id) on delete cascade,
  id text not null,
  name text not null,
  price numeric(12,2) not null check (price > 0),
  kind text not null check (kind in ('refill', 'bottled', 'bulk')),
  litres numeric(10,2) not null check (litres > 0),
  stock_id text,
  empty_id text,
  active boolean not null default true,
  primary key (business_id, id)
);

create table public.customers (
  business_id uuid not null references public.businesses (id) on delete cascade,
  id text not null,
  name text not null check (length(trim(name)) > 0),
  phone text not null,
  location text not null,
  category text not null check (category in ('Walk-in', 'Household', 'Office', 'Wholesale', 'Regular delivery')),
  delivery text not null default '',
  notes text not null default '',
  created_on date not null default current_date,
  primary key (business_id, id)
);
-- one customer per phone number, however it was typed (0712..., +254712...)
create unique index customers_phone_once on public.customers (business_id, right(regexp_replace(phone, '\D', '', 'g'), 9));

-- Role of the signed-in user in a business, or null. Security definer avoids recursive policies.
create function public.my_role(b uuid) returns text language sql stable security definer set search_path = '' as
$$ select role from public.members where user_id = auth.uid() and business_id = b and active $$;

-- First sign-in: create the business, make the caller its owner and add starter products.
create function public.create_business(business_name text, owner_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare b uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then raise exception 'This login already belongs to a business.'; end if;
  insert into public.businesses (name) values (trim(business_name)) returning id into b;
  insert into public.members (user_id, business_id, name, role) values (auth.uid(), b, trim(owner_name), 'owner');
  insert into public.products (business_id, id, name, price, kind, litres, stock_id, empty_id) values
    (b, 'r10', '10 L refill', 50, 'refill', 10, null, null),
    (b, 'r189', '18.9 L refill', 100, 'refill', 18.9, 'filled189', 'empty189'),
    (b, 'r20', '20 L refill', 110, 'refill', 20, 'filled20', 'empty20'),
    (b, 'b05', '500 ml bottled water', 30, 'bottled', 0.5, 'b05', null),
    (b, 'b1', '1 L bottled water', 50, 'bottled', 1, 'b1', null),
    (b, 'bulk', 'Bulk water (per 100 L)', 400, 'bulk', 100, null, null);
  return b;
end $$;

alter table public.businesses enable row level security;
alter table public.members enable row level security;
alter table public.products enable row level security;
alter table public.customers enable row level security;

-- Start from nothing, then grant only what the app needs. Nobody may delete; visitors who are not signed in get nothing.
revoke all on public.businesses, public.members, public.products, public.customers from anon, authenticated;
grant select on public.businesses, public.members to authenticated;
grant select, insert, update on public.products, public.customers to authenticated;
revoke execute on function public.my_role(uuid), public.create_business(text, text) from public, anon;
grant execute on function public.my_role(uuid), public.create_business(text, text) to authenticated;

create policy "members see their business" on public.businesses for select to authenticated using (public.my_role(id) is not null);
create policy "see own membership; owners see all" on public.members for select to authenticated
  using (user_id = auth.uid() or public.my_role(business_id) = 'owner');

create policy "staff read products" on public.products for select to authenticated using (public.my_role(business_id) is not null);
create policy "owner and manager add products" on public.products for insert to authenticated
  with check (public.my_role(business_id) in ('owner', 'manager'));
create policy "owner and manager change products" on public.products for update to authenticated
  using (public.my_role(business_id) in ('owner', 'manager')) with check (public.my_role(business_id) in ('owner', 'manager'));

create policy "staff read customers" on public.customers for select to authenticated using (public.my_role(business_id) is not null);
create policy "staff add customers" on public.customers for insert to authenticated with check (public.my_role(business_id) is not null);
create policy "staff change customers" on public.customers for update to authenticated
  using (public.my_role(business_id) is not null) with check (public.my_role(business_id) is not null);
