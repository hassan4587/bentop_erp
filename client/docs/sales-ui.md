# Sales UI testing guide

The existing navigation now includes Customers, Sales, and Invoices. This is a basic testing UI using the existing React/Tailwind styling and authenticated Axios client.

## Start the application

From `server/`, configure `.env`, generate the client and apply the Sales migration to your chosen development database:

```sh
npm run db:generate
npm run db:migrate
npm run dev
```

From `client/`:

```sh
npm install
npm run dev
```

Open http://localhost:5173 and log in with an existing user. The default API is http://localhost:5000/api. To use a different backend, set `VITE_API_URL` in `client/.env.local` before starting Vite; the backend must permit that frontend origin. Currency comes from the backend's saved sale, not a frontend hardcoded currency.

## Manual testing flow

1. Use Raw Materials to add stock. Open a product, define its recipe, and produce a batch.
2. Open Customers → Add customer. Enter a name and optional contact/billing details. A customer named Walk-in customer can be used for cash counter sales.
3. Open Sales → New sale. Select an active customer, add products, enter quantities and unit prices, and save. Available stock is displayed; quantities above availability are allowed in drafts.
4. Review the server-calculated total and currency. Edit the draft if needed. Saving/editing does not change stock.
5. Select Confirm & issue invoice when goods leave stock. A confirmation prompt explains the stock deduction and immutable invoice. Optional due date is supported. Shortages leave the sale in draft and identify the missing stock.
6. On the invoice, record a cash or other payment. Partial payments show a remaining balance; later payments can settle it. Confirmation and payment are separate UI actions, even for a cash sale.
7. Check Payment history and the customer's outstanding balance. Print invoice opens the browser print dialog.
8. To correct a payment, expand Reverse entry, supply a reason and confirm. This restores the balance without changing product stock; it does not refund money.
9. Open Products again to see updated finished stock. Raw materials should have changed only during production.

Drafts can be cancelled. Confirmed sales cannot be edited or cancelled. Customers can be archived/reactivated in their detail form. Archived customers remain visible in historical records but cannot be selected for a new sale.

Sales/invoices support pagination and filters; the customer detail page links to that customer's sales. Invoice details show billing/product snapshots and payment history. Use Refresh if another user has changed the invoice.

Payment requests retain their key and payload in browser session storage while their result is uncertain, including across page refreshes. Retry payment sends exactly the same request; it does not create a second payment. Once the server reports success, the pending request is cleared. Draft creation is not idempotent on the backend: if a draft-save response is lost, check the Sales list before saving again.

## Automated checks

```sh
npm run build
npm run lint
```

Browser integration tests use Playwright and real PostgreSQL. They create test records only in an explicitly selected migrated database whose name ends in `_test`. Do not point them at application data. They require the server dependencies and generated Prisma client, local Chrome by default, and free ports 5173 and 55440.

From `server/`, apply migrations to the separate database, then from `client/`:

```sh
TEST_DATABASE_URL='postgresql://user:password@localhost:5432/bentop_sales_test' npm run test:e2e
```

The test runner starts/stops temporary frontend and backend servers. `PLAYWRIGHT_CHANNEL` can select another installed Playwright-compatible browser channel. Tests cover production through sale/payment, a committed payment with a lost response and retry after reload, shortage/cancellation, protected routes, and a mobile customer form. Failure artifacts are in ignored `test-results/`.

Existing backend limitations still apply: no returns/refunds, discounts/taxes, reservations, unit conversion, or permissions by user role. The pre-existing backend logout endpoint is still absent.
