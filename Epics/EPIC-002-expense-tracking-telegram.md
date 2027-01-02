# EPIC-002: Expenses

> **Redefined on 2026-12-27.** This epic used to cover Telegram logging and heat maps too. Telegram, make.com and access tokens are now [EPIC-015](EPIC-015-telegram-capture-make-com.md). The file keeps its old name so that existing links work.

- **Status:** in-tickets
- **Owner:** Ignacio
- **Depends on:** none. Login (EPIC-009), bills, the inbox (EPIC-003) and the `parse_dump` scenario are merged
- **Related:** EPIC-015 sends expenses in from Telegram

## 1. Summary

The brain dump already recognises expenses, but they stop at the inbox: accepting one answers `409`. Bill payments are recorded, but not as spending. This epic gives both a home.

1. **Record:** accept an expense from the inbox, add one by hand, or pay a bill.
2. **Manage:** an Expenses section to list, edit and delete them.
3. **See:** weekly and monthly graphs of where the money goes.

Every expense has a category and a payment type (credit, debit, cash…).

## 2. Goals

- An expense found in a dump becomes a saved expense in one tap.
- Paying a bill records the expense by itself.
- Any mistake can be fixed.
- One look answers "how much this week or month, on what, and paid how?"
- Graph totals always match the list, per currency.

## 3. Non-goals

- Telegram, make.com capture and access tokens (EPIC-015).
- Receipt photos and voice notes (EPIC-013 first).
- Tracking individual cards or accounts, or card statements.
- Bank syncing and CSV import.
- Converting between currencies.
- Editing the category or payment type lists in the app.

**Kept for later, from the old version of this epic:** heat maps (category × month, year calendar, year over year), budgets and the weekly digest.

## 4. User stories

1. I dump `450 uber ayer con la de crédito`. The inbox shows MXN 450.00, Transport, Credit, yesterday. I accept it and it appears in Expenses.
2. The category is wrong, so I change it before accepting.
3. I dump `pay gym 600`. Nothing has been spent, so it becomes a task.
4. I set my internet bill to Credit. When I mark it paid, a credit expense appears by itself.
5. This month I pay it in cash. I use **Pay and override type**, choose Cash, and the bill's setting stays on Credit.
6. I undo a bill payment and its expense goes away.
7. I add an expense by hand, edit it, or delete it and undo that.
8. I switch between Week and Month, step back through earlier periods, and filter by category or payment type.

## 5. Requirements

### 5.1 Data model

**Expense**

| Field | Type / rules |
|---|---|
| `id` | UUID, server-generated |
| `description` | 1–120 characters, trimmed |
| `amountCents` | int, 1–1 000 000 000 |
| `currency` | `MXN` \| `USD` |
| `category` | One of the fixed list below |
| `paymentType` | `credit` \| `debit` \| `cash` \| `transfer` \| `other`, or null when unknown |
| `spentOn` | `YYYY-MM-DD`. Not in the future when entered by hand or accepted from the inbox |
| `note` | 0–200 characters, default `""` |
| `inboxItemId` | UUID or null; unique, so one inbox item makes at most one expense |
| `billId` + `billPeriod` | Both set or both null; unique together, so one bill payment makes at most one expense |
| `createdAt` / `updatedAt` | server-managed, UTC |

**Categories**

- **Everyday:** `groceries`, `dining`, `transport`, `fuel`, `health`, `kids`, `home`, `personal-care`, `entertainment`, `shopping`, `travel`, `gifts`, `education`, `other` (the default).
- **Shared with bills:** `utilities`, `telecom`, `streaming`, `software`. A bill's `line` is its expense's category.

Both lists are fixed in code on both sides, like a bill's `line`.

**Changes to bills**

| Where | New field |
|---|---|
| `Bill` | `paymentType`: the usual one, or null when not set. Existing bills start as null |
| `Payment` | `paymentType`: the one really used for that payment |

### 5.2 API

All routes sit behind the shared auth dependency.

- `GET /expenses?from=&to=&category=&paymentType=&currency=`: newest first. Without dates, the current month. The range is at most one year.
- `POST /expenses`
- `GET` / `PATCH` / `DELETE /expenses/{id}`
- `GET /expenses/summary?from=&to=&bucket=day|week|month&currency=&category=&paymentType=`: totals per bucket, per category and per payment type, for one currency. Empty buckets are included as 0. Weeks start on Monday.

The server does the adding up, so the graphs never sum amounts themselves.

### 5.3 From the inbox

- `POST /inbox/{id}/accept` on an `expense` item creates the expense in the same transaction and returns it. It accepts edits, as tasks do.
- A second accept still answers `409`.
- **Accept all** keeps skipping expenses. Money is confirmed one item at a time.
- Accepting requires a supported currency. Inbox items allow any 3-letter code today, so the form asks me to choose when it isn't `MXN` or `USD`.

### 5.4 Better parsing

**Spent or to be paid.** An `expense` is money already spent. Money still to be paid is a `task`, and its summary keeps the amount.

| Dump | Becomes |
|---|---|
| `pagué 250 de gasolina` | expense |
| `lunch 189.90` | expense |
| `pay gym 600`, `pagar internet 499` | task: "Pay gym 600" |

**Three new fields on an expense**

| Field | Rule |
|---|---|
| `category` | From the list in 5.1; `other` when unsure |
| `paymentType` | Only when the text says so ("en efectivo", "con débito"); otherwise null. Never guessed: "con tarjeta" alone is null |
| `spentOn` | Resolved against `today` ("ayer" is yesterday); today when no date is given |

- The Pydantic model, prompt, exported schemas and blueprint change together (`integrations/make/`).
- **Order matters.** The API rejects unknown fields, so it must accept the new ones, as optional, before the scenario sends them.
- Three of the 20 end-to-end cases expect "pay gym 600" or "pagar internet 499" to be an expense. They change to `task`, and new cases cover the three fields.
- Older inbox items without these fields still work: `other`, no payment type, and the day the item was created.

### 5.5 Bills create expenses

Marking a bill paid creates its expense in the same transaction, so one never exists without the other.

| Expense field | Comes from |
|---|---|
| `description` | The bill's name |
| `amountCents`, `spentOn` | The payment's `actualCents` and `paidAt` |
| `currency`, `category` | The bill's `currency` and `line` |
| `paymentType` | The payment |

**Which payment type is used** (`PUT /bills/{id}/payments/{period}` gains an optional `paymentType`):

1. The one sent with the payment.
2. Otherwise, the one already on that payment, when correcting it.
3. Otherwise, the bill's.
4. Otherwise null, shown as "Not set".

**Rules**

- **Paying again** for the same period updates the same expense.
- **Undo** deletes the expense.
- **Changing the bill later** never changes past expenses.
- **A payment of 0** creates no expense.
- **Deleting a bill** deletes its payments, as today, but keeps its expenses, because the money was spent. They become ordinary expenses.
- **In the Expenses section**, a bill's expense shows its bill. Only its note can be edited there. The rest is changed or undone from Bills, and the API answers `409` otherwise, so the two can't disagree.
- **Bills already paid** before this epic get their expenses once, from a migration.

**In the web app**

- The bill form has a **Payment type** field.
- The Mark paid popover shows the bill's type and has two buttons:
  - **Mark paid** uses the bill's type.
  - **Pay and override type** asks for a type for this payment only. The bill's setting doesn't change.

### 5.6 Expenses section (web)

- A new `#expenses` screen in the navigation, with the period, the totals, the graphs and the list. The [design](assets/EPIC-002-design/README.md) was chosen by Nacho on 2027-01-01.
- **Navigation:** grouped into Money (Bills, Expenses), Plan (Inbox, Tasks, What now?) and Other (Playground). On phones, a Menu button that is always visible lists every screen.
- **Controls:** Week or Month, previous and next, MXN or USD, category, and payment type.
- **List:** grouped by day, with description, category, payment type and amount.
- **Add and edit:** the same sheet pattern as bills.
- **Delete:** immediate, with Undo in the toast.
- **States:** loading, empty period, no expenses at all, error with retry, phone width, light and dark.

### 5.7 Graphs

| Graph | Week | Month |
|---|---|---|
| **Spending in the period** | One bar per day, Monday to Sunday | One bar per day |
| **Trend** | The last 8 weeks | The last 6 months |
| **By category** | Ranked bars | Ranked bars |

Built with [Recharts](https://recharts.org/) directly, styled with our own tokens. The first graph ticket settles these points before the others build on them:

- **Style.** Flat bars, hairline grid and tabular figures. `DESIGN.md` forbids gradients and glows on the page.
- **Themes.** Colours come from our CSS variables, so light and dark work without extra code.
- **Size.** Load the graphs only when the Expenses screen opens, so the other screens don't get heavier.
- **Colour.** One new chart colour, as a dark and light pair. Bill line inks mean bill categories, and 18 category colours would be unreadable.
- **Accessibility.** Each graph has a text summary, works by keyboard, and doesn't animate under reduced motion.

## 6. Security and privacy

- Every endpoint needs credentials.
- Descriptions, notes and amounts never go to logs.
- make.com receives only the dump text, never saved expenses.
- Only the type of payment is stored, never a card number or a bank name.

## 7. Epic acceptance criteria

- [ ] `450 uber ayer en efectivo` becomes an inbox item with the right amount, category, payment type and date, and accepting it creates one expense.
- [ ] `pay gym 600` becomes a task, never an expense.
- [ ] A payment type that isn't in the text is never invented.
- [ ] Accepting the same item twice never creates two expenses.
- [ ] Paying a bill creates one expense with the bill's payment type. Paying again updates it, and undo removes it.
- [ ] **Pay and override type** changes that payment only.
- [ ] Expenses can be added, edited, deleted and restored with Undo.
- [ ] Weekly and monthly totals match the list exactly, per currency, including on the first and last day of a period.
- [ ] MXN and USD are never added together.
- [ ] The graphs are readable in light and dark and at phone width, and usable with a keyboard.
- [ ] An inbox item created before this epic can still be accepted.

## 8. Ticket breakdown

Unfolded on 2026-12-27. **Progress (2027-01-01):** 5 of 24 reviewed and done on `main`: BE-135, BE-136, FE-056, FE-058 and FE-078. BE-137, BE-138 and FE-057 are merged and stay in review.

| # | Ticket | What it does | Depends on |
|---|---|---|---|
| 1 | [BE-135-define-expense-fields](../tickets/archived/backend/BE-135-define-expense-fields.md) | Schemas, categories and payment types | none |
| 2 | [BE-136-create-expenses-table](../tickets/archived/backend/BE-136-create-expenses-table.md) | The table, with unique links to inbox items and bill payments | BE-135 |
| 3 | [BE-137-save-and-find-expenses](../tickets/backend/BE-137-save-and-find-expenses.md) | The functions that read and write expenses | BE-136 |
| 4 | [BE-138-expense-crud-routes](../tickets/backend/BE-138-expense-crud-routes.md) | The CRUD routes | BE-137 |
| 5 | [BE-139-total-expenses-by-period](../tickets/backend/BE-139-total-expenses-by-period.md) | Day, week and month totals (pure) | BE-135 |
| 6 | [BE-140-expense-summary-route](../tickets/backend/BE-140-expense-summary-route.md) | `GET /expenses/summary` | BE-137, BE-138, BE-139 |
| 7 | [BE-141-store-parsed-expense-details](../tickets/backend/BE-141-store-parsed-expense-details.md) | Three new columns on inbox items | BE-135 |
| 8 | [BE-142-teach-parser-spent-vs-to-pay](../tickets/backend/BE-142-teach-parser-spent-vs-to-pay.md) | Prompt, schemas, blueprint and test cases (**part human**) | BE-141 |
| 9 | [BE-143-accept-expense-from-inbox](../tickets/backend/BE-143-accept-expense-from-inbox.md) | Accepting creates an expense | BE-137, BE-141 |
| 10 | [BE-144-add-payment-type-to-bills](../tickets/backend/BE-144-add-payment-type-to-bills.md) | The field on bills and payments | BE-135 |
| 11 | [BE-145-record-expense-when-bill-paid](../tickets/backend/BE-145-record-expense-when-bill-paid.md) | Create, update and undo the expense with the payment | BE-138, BE-144, FE-071 |
| 12 | [BE-146-add-expenses-for-paid-bills](../tickets/backend/BE-146-add-expenses-for-paid-bills.md) | One-time migration for past payments | BE-145 |
| 13 | [FE-056-expense-types-and-client](../tickets/archived/frontend/FE-056-expense-types-and-client.md) | Types, period rules and API client | BE-138 |
| 14 | [FE-057-expenses-list-screen](../tickets/frontend/FE-057-expenses-list-screen.md) | `#expenses`, the period controls and the list | FE-056, FE-078 |
| 15 | [FE-058-add-and-edit-expense](../tickets/archived/frontend/FE-058-add-and-edit-expense.md) | The form sheet | FE-057 |
| 16 | [FE-059-delete-expense-with-undo](../tickets/frontend/FE-059-delete-expense-with-undo.md) | Delete and restore | FE-058, FE-071 |
| 17 | [FE-060-accept-expense-in-inbox](../tickets/frontend/FE-060-accept-expense-in-inbox.md) | Edit and accept in the inbox | BE-143, FE-058 |
| 18 | [FE-061-set-bill-payment-type](../tickets/frontend/FE-061-set-bill-payment-type.md) | The field in the bill form | BE-144, FE-056 |
| 19 | [FE-062-pay-and-override-type](../tickets/frontend/FE-062-pay-and-override-type.md) | The second button in Mark paid | BE-145, FE-061 |
| 20 | [FE-063-add-recharts-bar-chart](../tickets/frontend/FE-063-add-recharts-bar-chart.md) | Install Recharts and build one bar chart in our style | none |
| 21 | [FE-064-show-spending-by-day](../tickets/frontend/FE-064-show-spending-by-day.md) | The first real graph | BE-140, FE-057, FE-063 |
| 22 | [FE-065-show-trend-and-categories](../tickets/frontend/FE-065-show-trend-and-categories.md) | The other two graphs | FE-064 |
| 23 | [FE-071-undo-bill-delete-without-copies](../tickets/frontend/FE-071-undo-bill-delete-without-copies.md) | Delete only when the Undo toast closes (needed before BE-145) | none |
| 24 | [FE-078-group-nav-add-phone-menu](../tickets/archived/frontend/FE-078-group-nav-add-phone-menu.md) | Money, Plan and Other, and a phone menu that lists every screen | none |

- **Can start now, in parallel:** BE-135, FE-063, FE-071 and FE-078.
- **First useful result:** BE-135 to BE-138, then FE-056 to FE-058: expenses by hand, without graphs or the parser.
- **FE-071 was added while writing the tickets.** Today, Undo after deleting a bill creates a copy of it and pays it again. Once payments record expenses, that would count the money twice, so BE-145 waits for it.
- **Pull requests never go straight to `main`.** `BE-` tickets branch from and target `feat/expenses-backend`; `FE-` tickets use `feat/expenses-frontend`. Each ticket says so in `PR target`.
- **Across the two sides,** a dependency is met once it is merged into its own `PR target`. Before `feat/expenses-backend` goes to `main`, FE-071 must already be there: BE-145 relies on it.
- **Merge and release migrations one at a time.** BE-136, BE-141, BE-144 and BE-146 each add one. They can be built in parallel, but two that follow the same migration break the branch.
  1. Before merging, update from `feat/expenses-backend` and run `uv run alembic heads` in `api/`. If it prints more than one head, point `down_revision` at the newest one.
  2. Merge the ticket into `feat/expenses-backend`, then merge that branch into `main`.
  3. Run `make release-check` on `main`, then merge a pull request from `main` to `production`, so that Render deploys it.
  4. Merge the next migration only when the deploy has succeeded and `/ready` answers `200`.
- **Releasing BE-146 also releases BE-145,** so FE-071 must be in production before that.
- **Not ticketed on purpose:** everything under "Kept for later" in section 3.

## 9. Risks

- **Counting twice:** I mark a bill paid and also dump "pagué internet 499". The inbox item waits for me, so I can discard it. Spotting it automatically can come later.
- **Wrong category, type or date from the parser.** Nothing is saved until I accept it, and all three can be edited.

## 10. Open questions (answer in place)

1. "Pay gym 600" is parsed as an expense today, though nothing has been spent yet. What should it become?
   - Answer: A task. The parser also learns categories and payment types. (answered)
2. Should bill payments appear in the graphs?
   - Answer: Yes. Paying a bill creates an expense. Its payment type is set on the bill and can be overridden with **Pay and override type**. (answered)
3. Is the category list right, and is a fixed list enough?
   - Answer: (assumed) Yes, fixed for now, plus the four bill lines.
4. Are the three graphs in 5.7 the ones you want?
   - Answer: (assumed) Yes, with heat maps later. They are built with Recharts, not EvilCharts. (answered)
5. Which payment types?
   - Answer: (assumed) Credit, debit, cash, transfer and other.
6. Should bills already paid get expenses too?
   - Answer: (assumed) Yes, once, so the trend graphs have history.
7. When a bill is deleted, what happens to its expenses?
   - Answer: (assumed) They stay.
