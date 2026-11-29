# Sales backend

This release implements the backend only. It adds customers, draft sales, confirmation/dispatch, invoices, payments, and audited payment reversals. Existing React pages and API contracts remain in place.

## Business rules

- Production consumes ingredients and adds finished-product movements. Sales consumes **only finished products**, never ingredients.
- Drafts can be edited or cancelled; they do not reserve or deduct stock.
- Confirmation means the goods have been handed over/dispatched. It creates one invoice and one negative `SALE` movement per item, together in one transaction. There is no separate delivery state.
- Confirmed sales and invoices cannot be edited, deleted, or cancelled through the API. Returns, credit notes, refunds, taxes, discounts, reservations and multiple deliveries are not implemented.
- Customers must exist and be active for drafting/editing/confirmation. Use an explicitly created Walk-in customer for anonymous cash sales. Archive using `active: false`; historical documents and payment collection remain accessible.
- One product appears at most once per sale. A draft contains 1–100 lines. Updating a draft replaces its full line list.
- Quantities remain positive floating-point numbers to match existing inventory/production, including fractional units. The backend does not infer whole-unit rules from free-text units such as “bottle”. There is no conversion between bottles/cartons/litres. Changing a product's unit after drafting blocks confirmation until the draft is edited; existing unit-edit semantics elsewhere are unchanged.
- Prices and payments accept decimal strings (preferred) or JSON numbers, with at most 12 whole digits and 2 fractional digits. Unit prices may be zero; payments must be positive. Monetary columns use PostgreSQL `DECIMAL(18,2)` and Prisma decimal arithmetic. Each line is quantity × price rounded half-up to two places, then rounded lines are summed. The server rejects client totals and computes its own.
- `SALES_CURRENCY` defaults to `PKR`; configure a three-uppercase-letter currency code before creating sales. This version uses two decimal places. The sale captures currency when created and the invoice retains it. Customer balances are grouped by currency so changing configuration never adds unlike currencies together.
- Sale numbers (`SAL-1`, etc.) and invoice numbers (`INV-1`, etc.) use database sequences. They are unique under concurrent requests but may have gaps after rollback.
- Product name/unit/price are captured on draft save and frozen on confirmation. Customer billing details are captured when invoicing. Later name/contact edits do not rewrite issued documents.
- Invoice lines are the immutable confirmed sale items; there is no duplicate invoice-item table. Every persisted invoice is issued; there is no voiding API or separate document-status field yet.
- Payment status is derived: `UNPAID`, `PARTIALLY_PAID`, `PAID`. A zero-value invoice is paid. Outstanding = total − non-reversed payments. Overpayments and future-dated payments are rejected.
- Payment reversal corrects a recorded payment; it is **not** a cash refund or goods return. It preserves the original amount/method/date plus reversal reason, actor and time. It restores the amount due without changing stock.
- All endpoints require the existing `token` authentication cookie. Existing access rules apply: there are no roles, so any authenticated user can perform these actions. Creator, confirmer, payment recorder and reversal actor reference existing users.

## Architecture and concurrency

`app.js` exports the Express app without opening a socket, enabling HTTP integration tests. `server.js` starts it as before. `salesRoutes.js` handles HTTP concerns, `validations/sales.js` validates input, and `services/salesService.js` owns transactions and business rules.

Confirmation locks the sale row, then customer, then products ordered by ID. It rechecks stock after acquiring those locks. All outgoing-stock writers must follow this protocol. Production now locks its product before its raw materials; its raw-material lock query explicitly orders IDs. No cached stock column was introduced: existing product endpoints still sum movement quantities.

Unique constraints enforce one invoice per sale and one sale movement per sale item. Concurrent repeat confirmations return the already confirmed sale instead of posting again. A retry including an initial payment must match the existing payment key/content; a new payment must use the invoice payment endpoint. A changed due date on a confirmation retry is rejected. Send `{}` for confirmation with no options.

Payment recording and reversal lock the invoice row. Payment idempotency keys are scoped to an invoice. Reuse the same key and payload after a timeout; a changed payload with the same key returns 409. Retrying a reversed payment returns that reversed record and does not reactivate it. Use a new key for a replacement payment. Creating drafts is not idempotent; clients should retain the returned draft ID.

Raw-material update now applies its existing Zod schema. Other pre-existing issues, such as raw-material adjustment semantics and missing logout backend support, are outside this release.

## API

All paths below are relative to `/api`. New paginated list responses use `{ data, page, pageSize }`; this does not change existing product/material array responses. Default page size is 25, maximum 100. Monetary outputs are JSON strings (some decimal fields omit trailing zeroes); quantities are numbers. Dates/timestamps use ISO formats.

| Method | Path | Behavior |
|---|---|---|
| POST | `/customers` | Create customer |
| GET | `/customers` | List, optional name `search` |
| GET | `/customers/:id` | Customer plus outstanding `balances` by currency |
| PUT | `/customers/:id` | Partial customer update; archive/reactivate with `active` |
| POST | `/sales` | Create draft |
| GET | `/sales` | List; filter by `customerId`, `status`, `search` (sale number), `from`, `to` |
| GET | `/sales/:id` | Sale, items, total, and invoice reference/details if issued |
| PUT | `/sales/:id` | Replace draft customer, note and items |
| POST | `/sales/:id/cancel` | Cancel draft; repeat cancellation is safe |
| POST | `/sales/:id/confirm` | Dispatch, issue invoice, optionally record initial payment |
| GET | `/invoices` | List with balances/payment status; filter by `customerId`, `search` (invoice number), `from`, `to` |
| GET | `/invoices/:id` | Billing snapshot, sale/lines, payment/reversal history and balance |
| POST | `/invoices/:id/payments` | Record payment or return matching retry |
| POST | `/payments/:id/reverse` | Audit payment correction and restore amount due |

All list endpoints accept `page` and `pageSize`. Date filters use `YYYY-MM-DD`, inclusive calendar dates in UTC; sales filter creation time and invoices filter issue time. No backdating of sale/issue timestamps is offered. Optional due dates are calendar dates; payment timestamps may be supplied as ISO datetimes with timezone offsets and default to server time.

Customer body:

```json
{"name":"Juice Shop","phone":"03001234567","email":"shop@example.com","billingAddress":"Main Road"}
```

Contact fields are optional and may be cleared with null. Draft creation/full replacement:

```json
{"customerId":1,"note":"Counter sale","items":[{"productId":1,"quantity":3,"unitPrice":"150.00"}]}
```

Credit-sale confirmation:

```json
{"dueDate":"2026-12-31"}
```

Cash/part-paid confirmation (payment may be any positive amount up to the total):

```json
{"payment":{"amount":"450.00","method":"CASH","idempotencyKey":"client-generated-unique-key"}}
```

Later payment:

```json
{"amount":"100.00","method":"BANK_TRANSFER","reference":"bank-receipt-123","idempotencyKey":"another-unique-payment-key"}
```

Methods: `CASH`, `BANK_TRANSFER`, `CARD`, `OTHER`. Optional `paidAt` example: `2026-10-19T10:00:00+05:00` (must not be in the future).

Reversal:

```json
{"reason":"Wrong amount entered; replacement payment recorded separately"}
```

Errors follow existing `{ error }` responses. Input errors return 400 with validation details; missing records return 404; state, stock and payment conflicts return 409. Stock conflicts include `shortages` containing product ID/name, required/available quantities and unit. Successful creations return 201; confirmation/update/cancellation/reversal return 200. Payment retries also return 201 with the original record.

## Database setup

The additive migration creates the sales tables, sequences, indexes, foreign keys, and numeric/reversal checks. Existing product movements get a nullable sale-item link; existing production/material data is preserved. Generate Prisma's client and apply migrations before starting the changed server. Use migrations rather than `db push`, because the document-number sequences and check constraints live in SQL.

From `server/`, with `DATABASE_URL` pointing to the intended application database:

```sh
npm run db:generate
npm run db:migrate
npm run dev
```

The implementation was migrated and tested against a separate disposable PostgreSQL database, not the application's configured database.

## Tests

The integration suite uses Node's built-in test runner, a real PostgreSQL database and a temporary HTTP port. No test framework dependency was added. **The selected test database is cleared before each test.** The suite requires `TEST_DATABASE_URL` and refuses names that do not end in `_test`; it never falls back to the application database URL.

Create an empty dedicated PostgreSQL database (for example `bentop_sales_test`), then from `server/`:

```sh
DATABASE_URL='postgresql://user:password@localhost:5432/bentop_sales_test' npm run db:migrate
TEST_DATABASE_URL='postgresql://user:password@localhost:5432/bentop_sales_test' npm test
```

The suite covers authentication, validation, customers, draft lifecycle, financial snapshots, stock shortages, rollback after inventory writes, concurrent confirmations, competing customers, product lock ordering, payment idempotency, partial payments, reversals, concurrent overpayment, decimal rounding, fractional inventory, pagination, and the complete existing purchase/recipe/production/sale flow.
