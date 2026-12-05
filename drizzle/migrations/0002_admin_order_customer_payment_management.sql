grant update on public.orders to authenticated;
grant update on public.customers to authenticated;
grant update on public.payment_records to authenticated;

create policy "Admins can update order status"
on public.orders for update to authenticated
using ((select public.has_role((select auth.uid()), 'admin')))
with check ((select public.has_role((select auth.uid()), 'admin')));

create policy "Admins can update customer details"
on public.customers for update to authenticated
using ((select public.has_role((select auth.uid()), 'admin')))
with check ((select public.has_role((select auth.uid()), 'admin')));

create policy "Admins can reconcile payments"
on public.payment_records for update to authenticated
using ((select public.has_role((select auth.uid()), 'admin')))
with check ((select public.has_role((select auth.uid()), 'admin')));