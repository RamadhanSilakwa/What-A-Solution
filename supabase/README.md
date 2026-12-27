# Supabase: stages 1 and 2

Saved in Supabase: login, roles, products, customers, sales, payments, stock and production.
Still only in the browser: expenses, deliveries (the sale made on delivery is saved), maintenance and water tests, settings.

## Set up
1. In your Supabase project open **SQL Editor**, paste all of `migrations/20261228000000_stage1_login_products_customers.sql` and run it once.
   Then do the same, in a new query, with `migrations/20261229000000_stage2_sales_stock.sql`.
   (If you instead let the GitHub integration apply it, do not also paste it.)
2. **Authentication**: turn off public sign-ups, then **Users → Add user** (with auto confirm) for yourself.
3. Copy `.env.example` to `.env` and fill in the project URL and publishable key.
4. `npm install`, `npm run build`, open `dist/index.html`. Sign in and create your business.
5. All stock starts at **zero**. Enter your opening stock under **Inventory → Adjust**, or sales will be refused.

## Add a staff member
Create their user under Authentication, then run in the SQL Editor (change the values):

    insert into public.members (user_id, business_id, name, role)
    select u.id, m.business_id, 'Faith Muthoni', 'attendant'
    from auth.users u, public.members m
    where u.email = 'faith@example.com'
      and m.user_id = (select id from auth.users where email = 'owner@example.com');

Roles: `owner`, `manager`, `attendant`. To remove access: `update public.members set active = false where name = 'Faith Muthoni';`

## Permissions (enforced by the database)
| | Owner | Manager | Attendant |
|---|---|---|---|
| Read products and customers | yes | yes | yes |
| Add and edit customers | yes | yes | yes |
| Add and edit products and prices | yes | yes | no |
| Sell, take debt repayments, receive stock, record damage, fill containers | yes | yes | yes |
| Adjust stock, set minimums, record production, complete deliveries | yes | yes | no |
| Delete or edit sales, payments or stock history | no | no | no |

## Known limits
- Data loads at sign-in and when you return to the tab. There is no live sync. Two edits to one record: the last one wins.
- The app loads the whole history at sign-in, so it will get slower as sales grow.
- A sale cannot yet be voided or refunded. If the connection drops while saving, check Sales history before trying again.
- Files in `tests/` are for a throwaway local PostgreSQL only (`bash supabase/tests/run.sh`). Never run them on your project.
