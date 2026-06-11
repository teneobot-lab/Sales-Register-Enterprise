# KasirPro — Enterprise POS

A full-stack enterprise Point of Sale system with role-based access, inventory tracking, multi-branch support, and detailed sales reporting.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string, `SESSION_SECRET` — JWT signing secret

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5 (artifacts/api-server, port 8080, base path /api)
- Frontend: React + Vite + Tailwind v4 + shadcn/ui (artifacts/pos, base path /)
- DB: PostgreSQL + Drizzle ORM (lib/db)
- Validation: Zod (`zod/v4`), `drizzle-zod`
- Auth: JWT (jsonwebtoken) + bcryptjs, SESSION_SECRET env var
- API codegen: Orval (from OpenAPI spec in lib/api-spec)
- Build: esbuild (CJS bundle)
- Excel export: xlsx (in pos)

## Where things live

- `artifacts/api-server/src/routes/` — all Express route handlers
- `artifacts/api-server/src/middlewares/auth.ts` — JWT middleware, requireRole
- `artifacts/pos/src/pages/` — React page components
- `artifacts/pos/src/components/layout.tsx` — app shell, nav, notification bell
- `lib/db/src/schema.ts` — Drizzle ORM schema (source of truth)
- `lib/api-spec/openapi.yaml` — OpenAPI spec (source of truth for API contract)
- `lib/api-client-react/src/generated/` — generated hooks + Zod schemas (do not edit)

## Architecture decisions

- Contract-first: OpenAPI spec → Orval codegen → typed hooks + Zod schemas used everywhere
- JWT stored in localStorage; middleware validates on every protected route
- Stock decrements are atomic SQL (`stock - qty WHERE stock >= qty`) to prevent overselling
- Order creation uses DB transactions to ensure stock + order + movement log are consistent
- Role hierarchy: owner > manager > cashier; nav and actions gated via `requireRole`

## Product

- POS terminal: product search, barcode scan, table selection, customer lookup, item notes, discounts, cash presets, multiple payment methods
- Dashboard: revenue chart (7d/30d), low stock alerts, pending orders widget, recent transactions
- Orders: list/filter by status/cashier/date/search, order detail dialog, receipt printing, status updates
- Products: grid/list toggle, stock filter, create/edit/delete, category management
- Customers: tier filter (bronze/silver/gold/platinum), edit customer, loyalty points display
- Reports: sales report with groupBy (day/week/month), top products, cashier performance, Excel export
- Auth: JWT login, role-based UI, demo accounts (admin@kasirpro.id / demo123)

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- `useListTables` returns `Table[]` directly (not paginated), unlike most list hooks
- Always run `pnpm --filter @workspace/api-spec run codegen` after changing openapi.yaml
- Run `pnpm run typecheck:libs` after changing any `lib/*` package before leaf checks
- Order/customer fields (subtotal, discount, tax, paidAmount, etc.) are typed optional — always use `?? 0`
- `ScrollArea` component does not accept `orientation` prop — use a plain div with `overflow-x-auto`

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
