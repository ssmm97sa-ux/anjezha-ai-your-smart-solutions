create type public.app_role as enum ('admin');
create type public.order_status as enum ('new', 'in_progress', 'completed', 'cancelled');
create type public.payment_status as enum ('pending', 'verified', 'failed');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  )
$$;

create policy "Users can read their own roles and admins can read roles"
on public.user_roles for select to authenticated
using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));

create policy "Users can read their own profile and admins can read profiles"
on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));

create policy "Users can update their own profile"
on public.profiles for update to authenticated
using (id = (select auth.uid())) with check (id = (select auth.uid()));

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(btrim(email)) and char_length(email) <= 254),
  full_name text not null check (char_length(full_name) between 1 and 120),
  phone text not null check (char_length(phone) between 5 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.customers to authenticated;
grant all on public.customers to service_role;
alter table public.customers enable row level security;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default ('ANJ-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  idempotency_key uuid not null unique,
  customer_id uuid not null references public.customers(id) on delete restrict,
  service_id text not null check (service_id in ('cv','email','summary','rewrite','content','translation','youtube-publish','video-ideas','creator-pack','content-plan-30','media-kit','customer-replies')),
  service_title text not null,
  price_aed numeric(10,2) not null check (price_aed >= 0),
  details text not null check (char_length(details) between 1 and 10000),
  status public.order_status not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.orders to authenticated;
grant all on public.orders to service_role;
alter table public.orders enable row level security;

create table public.order_attachments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  storage_path text not null unique,
  original_name text not null check (char_length(original_name) between 1 and 255),
  mime_type text not null,
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 10485760),
  created_at timestamptz not null default now()
);
grant select on public.order_attachments to authenticated;
grant all on public.order_attachments to service_role;
alter table public.order_attachments enable row level security;

create table public.payment_records (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete restrict,
  provider text not null default 'ziina' check (provider = 'ziina'),
  provider_reference text,
  amount_aed numeric(10,2) not null check (amount_aed > 0),
  currency text not null default 'AED' check (currency = 'AED'),
  status public.payment_status not null default 'pending',
  verification_source text,
  verified_by uuid references public.profiles(id) on delete restrict,
  verified_at timestamptz,
  note text check (note is null or char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint verified_payment_requires_evidence check (
    status <> 'verified' or (
      provider_reference is not null and btrim(provider_reference) <> ''
      and verified_by is not null and verified_at is not null
      and verification_source = 'manual_reconciliation'
    )
  )
);
grant select on public.payment_records to authenticated;
grant all on public.payment_records to service_role;
alter table public.payment_records enable row level security;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();
create trigger customers_set_updated_at before update on public.customers
for each row execute function public.set_updated_at();
create trigger orders_set_updated_at before update on public.orders
for each row execute function public.set_updated_at();
create trigger payment_records_set_updated_at before update on public.payment_records
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name'))
  on conflict (id) do nothing;
  if lower(new.email) = 'ss.mm.97@hotmail.com' then
    insert into public.user_roles (user_id, role) values (new.id, 'admin')
    on conflict (user_id, role) do nothing;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create index customers_email_idx on public.customers (email);
create index orders_customer_id_idx on public.orders (customer_id);
create index orders_created_at_idx on public.orders (created_at desc);
create index orders_status_created_at_idx on public.orders (status, created_at desc);
create index orders_service_created_at_idx on public.orders (service_id, created_at desc);
create index order_attachments_order_id_idx on public.order_attachments (order_id);
create index payment_records_status_verified_at_idx on public.payment_records (status, verified_at desc);
create unique index payment_records_provider_reference_idx on public.payment_records (provider, provider_reference)
where provider_reference is not null;

create policy "Admins can read customers"
on public.customers for select to authenticated
using ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins can read orders"
on public.orders for select to authenticated
using ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins can read attachment metadata"
on public.order_attachments for select to authenticated
using ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins can read payment records"
on public.payment_records for select to authenticated
using ((select public.has_role((select auth.uid()), 'admin')));

create policy "Admins can read private order attachments"
on storage.objects for select to authenticated
using (bucket_id = 'order-attachments' and (select public.has_role((select auth.uid()), 'admin')));

do $$
begin
  if exists (select 1 from pg_policies where roles && array['public', 'anon']::name[] and concat(qual, ' ', with_check) ~ '(^|[^A-Za-z0-9_.]|public\.)has_role\(') then
    raise exception 'a policy that calls has_role still applies to anon: add to authenticated before this revoke';
  end if;
end $$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.handle_new_user() to service_role;
