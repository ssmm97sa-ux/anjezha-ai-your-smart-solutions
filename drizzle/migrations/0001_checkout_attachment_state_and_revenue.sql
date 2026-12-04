alter table public.orders add column attachment_status text not null default 'none' check (attachment_status in ('none','pending','stored'));

create or replace function public.admin_revenue_stats()
returns table (total_aed numeric, current_month_aed numeric, verified_payments bigint)
language sql
stable
security definer
set search_path = public
as $$
  select
    coalesce(sum(amount_aed), 0)::numeric as total_aed,
    coalesce(sum(amount_aed) filter (where verified_at >= date_trunc('month', now())), 0)::numeric as current_month_aed,
    count(*)::bigint as verified_payments
  from public.payment_records
  where status = 'verified'
    and provider_reference is not null
    and verified_by is not null
    and verified_at is not null
    and (select public.has_role((select auth.uid()), 'admin'));
$$;
revoke execute on function public.admin_revenue_stats() from public, anon;
grant execute on function public.admin_revenue_stats() to authenticated, service_role;
