<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep legacy and creator catalogs separately exported, with a combined catalog for order selection, so adding a category does not replace existing services.
- Resolve payment URLs only through the explicit per-service map; services without a configured URL accept an email inquiry without charging or redirecting to a different tier.
- Share creator catalog, scope, examples and FAQ sections between the homepage and creator category route to keep deliverables consistent.
- Fail closed on checkout until a server-confirmed durable save exists; FormSubmit opaque responses and client UUID references are not save receipts. This prevents charging for lost orders.
- Keep the admin surface data-free until server-side authentication and role authorization are connected; no client-only access gates or demo revenue. This protects private customer data.
- Order notifications are sent server-side via Resend (src/lib/order-notify.server.ts) after the order is saved; failures are recorded on the order and retried from admin, never blocking checkout.
