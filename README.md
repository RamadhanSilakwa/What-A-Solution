# What A Solution: frontend prototype (Labores.Global)

Experimental, frontend only. No backend, database, authentication, M-Pesa integration or external APIs.
All data is fictional demonstration data for "AquaFresh Refill Centre". This is not the official product design.

## Run
Install and build, then open `dist/index.html` in a browser:

    npm install
    npm run build      # writes dist/index.html
    npm test           # business-rule tests
    npm run typecheck

`tests/e2e.cjs` is a browser test; it additionally needs Playwright (`node tests/e2e.cjs` after building).

## Layout
    src/types.ts           data model
    src/data/seed.ts       demo data (dated relative to today)
    src/lib/actions.ts     business rules (sales, credit, stock, deliveries)
    src/lib/selectors.ts   derived figures
    src/store.tsx          state + localStorage
    src/components/        UI kit, charts, layout, shared forms
    src/pages/             one file per module

## Rules the prototype follows
- Money received and sales are separate: credit counts as a sale, not as cash.
- Estimated profit = sales - recorded expenses. Expected cash = opening balance + received - spent.
- A delivery becomes a sale, and takes stock, only when marked delivered.
- A refill takes purified water and one seal; a swap takes a filled container and returns an empty.
- Stock cannot go below zero.

## Differences from the brief
- Charts are small SVG components (`src/components/charts.tsx`), not Recharts.
- Lucide icons come from the `react-icons/lu` set.

## Supabase
Optional. See `supabase/README.md`. Without a `.env` file the app runs in demo mode.
