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
- Catalog products live in the `products` table; photos in a private `product-photos` bucket served via signed URLs (workspace blocks public buckets).
- Staff roles live in `user_roles` (superadmin/member, `active` flag); account creation/deactivation goes through server functions in `src/lib/admin.functions.ts` that verify superadmin first.
- Vendas and Financeiro share SaleForm; preserve original item prices and store the negotiated amount in sales.total so receipts derive the discount without duplicating sale data.
- Staff password resets use authenticated server functions with active role checks; public email recovery uses a dedicated recovery-only page so ordinary sessions cannot bypass password-change requirements.
- Dashboard aggregates run in the security-invoker manager_dashboard database function, with active-role and per-store checks; return summaries rather than paginating raw records so monthly totals are never capped.
- New retroactive cash sales and withdrawals receive the cash session date through database triggers, with manager/store checks, so every entry path lands in the correct reporting period; preserve the actual cash opening timestamp separately.
- Parts requests use authenticated server functions and store-scoped RLS; preserve request history and aggregate demand in a security-invoker function so planning never depends on a capped page of records.
