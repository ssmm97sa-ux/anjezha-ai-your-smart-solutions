REVOKE ALL ON public.profiles, public.user_roles, public.customers, public.orders, public.order_attachments, public.payment_records FROM PUBLIC, anon, authenticated;

GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT ON public.user_roles TO authenticated;
GRANT SELECT, UPDATE ON public.customers TO authenticated;
GRANT SELECT, UPDATE ON public.orders TO authenticated;
GRANT SELECT ON public.order_attachments TO authenticated;
GRANT SELECT, UPDATE ON public.payment_records TO authenticated;

GRANT ALL ON public.profiles, public.user_roles, public.customers, public.orders, public.order_attachments, public.payment_records TO service_role;