# Supabase: stage 1 (login, products, customers)

Sales, stock, finance, deliveries, production and maintenance are still stored in the browser.

## Set up
1. In your Supabase project open **SQL Editor**, paste all of `migrations/20261228000000_stage1_login_products_customers.sql` and run it once.
   (If you instead let the GitHub integration apply it, do not also paste it.)
2. **Authentication**: turn off public sign-ups, then **Users → Add user** (with auto confirm) for yourself.
3. Copy `.env.example` to `.env` and fill in the project URL and publishable key.
4. `npm install`, `npm run build`, open `dist/index.html`. Sign in and create your business.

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
| Delete anything | no | no | no |

## Known limits
- Data loads at sign-in; reload to see other people's changes. Two edits to one record: the last one wins.
- The data API returns at most 1,000 rows by default, so larger customer lists need paging.
- `tests/local_stub.sql` and `tests/permissions.sql` are for a throwaway local PostgreSQL only. Never run them on your project.
