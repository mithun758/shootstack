# CLAUDE.md: ShootStack MVP

This file guides Claude Code when building the ShootStack MVP. Read it fully before writing code, and re-read the relevant section before starting each milestone.

## 1. What we are building

ShootStack is a **responsive web application** (no native mobile app) where creators with 10k to 100k followers book pro camera gear from independent rental houses, with the cost funded through their brand deals. Rental houses run bookings, QR handovers, condition checks, deposits and damage disputes in the same product.

The MVP is a one-city pilot (Bengaluru): 10 to 15 rental houses, 2 to 3 influencer marketing agencies, and lighting, gimbals and lenses only.

**Hypothesis the MVP must test:** if agencies fund gear through the brand deal and deposits are handled with evidence, creators book pro gear more often and rental houses fill idle stock.

**Concierge-first rule:** anything AI- or finance-heavy starts as a human-operated flow behind a simple UI (for example, ops builds the kit for a brief by hand). Do not build ML, credit models or lending flows in the MVP.

## 2. Roles

| Role | Primary device | Core jobs |
| --- | --- | --- |
| Creator | Desktop, mobile web at the warehouse | Sign up, submit a brief, review a kit, request a booking, route funding, pick up, return, see deposit outcome, respond to damage |
| Agency / brand | Desktop | Open a payment link and fund a shoot's production budget |
| Rental house admin | Desktop | Catalogue, approve requests, see today's movements, manage deposits, raise and settle damage concerns |
| Warehouse staff | Tablet or phone browser | Scan items out and in, run component checklists, take condition photos |
| Platform ops | Desktop | Approve KYC, build kits for briefs (concierge), oversee disputes |

Authorisation is role-based and enforced on the server for every query and mutation. A rental house user can only see their own house's data. A creator can only see their own bookings.

## 3. Scope

Build **Must have** only, unless the user explicitly asks for more. Ask before starting any item outside this list.

### Must have (build these)

| ID | Feature |
| --- | --- |
| M1 | Creator sign-up and KYC: phone OTP, government ID upload, social handle, age 18+ check. Account is `PENDING` until ops activates it; pending accounts cannot book |
| M2 | Rental house onboarding and catalogue: items with serial, value, day rate, deposit rule, component list, photos, printable QR label |
| M3 | Availability engine: dates lock on approval, buffer time between bookings, items under repair blocked, overlaps impossible |
| M4 | Brief-to-Kit (concierge): creator uploads a brief or picks a shoot type; ops builds a kit from templates; creator edits the cart |
| M5 | Booking request with pickup and return dates; house approves, rejects with a reason, or partially approves with a quote |
| M6 | Deal-linked payment: a payment link sent to the agency for the production budget; fallback "creator pays" |
| M7 | Deposit by rule (fixed or % of item value), held, with status `HELD`, `RELEASED`, `PARTIALLY_DEDUCTED`, `FULLY_DEDUCTED` |
| M8 | QR check-out and check-in, validated against booking, renter and date, timestamped |
| M9 | Condition check at pickup and return: guided photos plus component checklist, stored as Gear Passport entries per serial |
| M10 | Damage concern with an itemised deduction; creator can respond or dispute; admin settles |
| M11 | Overdue flag, reminders, late fee rule, alert on the next booking at risk |
| M12 | Notifications in-app and on WhatsApp at every status change; reminder one day before pickup |
| M13 | House admin console: request inbox, daily pickups/returns list, deposit ledger |

### Not in this build (do not implement unless asked)

UPI Reserve Pay deposits, AI brief parsing, deal advances or lending, kit assembly across multiple houses, renter defect reports and usage tips, repair vendor tracking, trust score, change requests and cancellation refunds, GST invoicing, agency dashboard, consignment, protection pool or insurance, delivery logistics, bundles, rent-to-own, IoT telemetry, multiple cities, native apps.

Design interfaces so these can be added later (for example, `DepositProvider` must allow a future `UpiReservePayProvider`), but write no code for them now.

## 4. Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 15 (App Router) with TypeScript in strict mode |
| Styling | Tailwind CSS; all design tokens defined as CSS variables (section 8) |
| UI primitives | shadcn/ui on Radix UI |
| Motion | `motion` (Framer Motion) for springs and layout; Rive (`@rive-app/react-canvas`) for signature moments; View Transitions API for page morphs |
| Database | PostgreSQL via Supabase, accessed with Prisma |
| Auth | Supabase Auth with phone OTP |
| File storage | Supabase Storage (ID documents in a private bucket; condition photos in a private bucket with signed URLs) |
| Payments | Razorpay in **test mode only**: Payment Links for agency funding, Orders for creator payments. Wrap every call behind a `PaymentProvider` interface |
| Notifications | `NotificationService` interface with an in-app channel (database) and a WhatsApp channel (Meta Cloud API). In development the WhatsApp adapter logs to the console |
| QR | Generation: `qrcode`. Scanning: native `BarcodeDetector` API, fallback to `@zxing/browser` |
| Background jobs | Supabase cron or Vercel Cron calling protected route handlers (overdue checks, reminders) |
| Validation | Zod on every input boundary (forms, route handlers, server actions, webhooks) |
| Testing | Vitest for unit tests, Playwright for end-to-end |
| Hosting | Vercel |

Do not add other libraries without a clear need. If you add one, note why in the PR description.

## 5. Repository layout

```
/app
  /(creator)          shoots, new-shoot, kit, bookings, deposits, profile
  /(agency)/pay/[token]   public payment link page, no login wall
  /(house)            today, inbox, calendar, catalogue, passports, deposits, concerns, settings
  /(warehouse)/scan   full-screen scan mode, light theme
  /(ops)              kyc-queue, kit-queue, disputes
  /api                route handlers: webhooks, cron, uploads
/components
  /ui                 design-system primitives (button, pill, ring, stepper, gear-card, passport-card...)
  /motion             motion presets and Rive wrappers
/lib
  /domain             pure business logic: availability, deposits, late fees, state machines (no I/O)
  /services           payments, notifications, storage, qr (interfaces plus adapters)
  /db                 prisma client, queries scoped by role
  /auth               session helpers and role guards
/prisma               schema.prisma, migrations, seed.ts
/styles               tokens.css, globals.css
/tests                unit (vitest) and e2e (playwright)
```

Business rules live in `/lib/domain` as pure, unit-tested functions. UI and route handlers call them and never re-implement them.

## 6. Domain model

Core entities (Prisma models):

- `User` (id, phone, role: `CREATOR | HOUSE_ADMIN | WAREHOUSE | OPS | AGENCY`, status)
- `CreatorProfile` (name, dob, socialHandle, idDocumentPath, kycStatus: `PENDING | ACTIVE | REJECTED`)
- `RentalHouse` (name, address, pickupLocation, bufferHours default 4, lateFeePerDayPct default 50)
- `Item` (houseId, name, category, serial, valueInr, dayRateInr, depositRule {type: `FIXED | PERCENT_OF_VALUE`, amount}, components[], photos[], status: `AVAILABLE | UNDER_REPAIR | RETIRED`, qrCode)
- `KitTemplate` (shootType, items by category), `Brief` (creatorId, fileUrl, shootType, notes, status)
- `Booking` (creatorId, houseId, pickupAt, returnAt, status, fundingMode: `AGENCY | CREATOR`, quoteInr)
- `BookingItem` (bookingId, itemId, dayRate, deposit, lineStatus: `REQUESTED | APPROVED | REJECTED`)
- `ItemReservation` (itemId, bookingId, period tstzrange including buffer). **Postgres exclusion constraint** using `btree_gist` so no two reservations for one item overlap. Create it in a raw SQL migration
- `Payment` (bookingId, kind: `RENTAL | DEPOSIT`, provider, providerRef, amountInr, status)
- `Deposit` (bookingId, heldInr, deductedInr, status)
- `Handover` (bookingItemId, type: `PICKUP | RETURN`, scannedAt, scannedBy, checklist json, photoPaths[], condition: `OK | DAMAGED`, notes)
- `PassportEntry` (itemId, bookingId, kind: `HANDOVER | DEFECT | REPAIR`, payload json, createdAt). Append-only
- `DamageConcern` (bookingId, items[{itemId, description, amountInr, evidencePaths[]}], status: `OPEN | CREATOR_RESPONDED | SETTLED`, creatorResponse, settledAt)
- `Notification` (userId, type, payload, channel, readAt)
- `AuditLog` (actorId, action, entity, entityId, before, after, at). Append-only

Money is stored as integer paise in the database (`valueInrPaise` etc.) and formatted only at the UI edge with Indian grouping (₹1,25,000). Never use floats for money.

All timestamps are stored in UTC and displayed in Asia/Kolkata.

## 7. Business rules and state machines

### Booking state machine

`DRAFT → PENDING_APPROVAL → APPROVED → FUNDED → PICKED_UP → RETURNED_PENDING_INSPECTION → INSPECTED → SETTLED`

Side exits: `REJECTED` (from PENDING_APPROVAL), `CANCELLED` (before PICKED_UP), `OVERDUE` (a flag on PICKED_UP, not a separate state).

Implement transitions in `/lib/domain/booking.ts` as a single `transition(booking, event, actor)` function that throws on illegal moves and returns the audit entry. Every transition writes an `AuditLog` row and triggers notifications.

### Availability (M3)

- An item is bookable for [pickupAt, returnAt] if it is `AVAILABLE`, not `UNDER_REPAIR`, and has no reservation overlapping [pickupAt − buffer, returnAt + buffer].
- Reservations are created **only** on approval, inside a transaction. Rely on the exclusion constraint as the final guard, catch its error and show "This item was just booked for overlapping dates".
- Return date must be after pickup date (US-3.2).

### Deposit (M7)

- Per item: `FIXED` = amount; `PERCENT_OF_VALUE` = round(value × pct / 100). Booking deposit = sum of item deposits.
- Show the deposit per line and in total before submission.
- Deposits are never counted as revenue and are never taxed.
- Release on inspection: if every item is `OK` and no concern is open, set `RELEASED` and trigger a refund through `PaymentProvider`.
- Deduction: `deductedInr` ≤ `heldInr`. Status is `PARTIALLY_DEDUCTED` or `FULLY_DEDUCTED` accordingly. Every deduction must reference a `DamageConcern` line item with evidence.

### QR scan (M8)

- A pickup scan succeeds only if the item belongs to an `APPROVED` and `FUNDED` booking for this creator, and today (Asia/Kolkata) falls on the pickup date.
- A wrong item, wrong date or wrong user returns a specific, plain-language error. Never show a generic "Invalid".
- Scans record `scannedAt` from the server clock, not the client.

### Inspection (M9)

- The return flow cannot complete until every component on the item's list is checked.
- At least four guided photos per item at pickup and at return (front, back, mount, screen or equivalent per category).
- Each handover appends a `PassportEntry`. Passport entries are never edited or deleted.

### Late fees (M11)

- An item is overdue when now > returnAt and no return scan exists.
- Late fee per started day = dayRate × house.lateFeePerDayPct / 100.
- A cron job runs every 15 minutes: flags overdue bookings, sends reminders (at due time, +2h, +24h), and alerts the house if the item has a next booking within 48 hours.

### Damage concerns (M10)

- Only a house admin can raise one, and only after a `RETURN` handover marked `DAMAGED`.
- The creator sees an itemised breakdown with before and after photos and can respond once with text and photos.
- The admin settles; settlement applies the deduction and refunds the remainder.

## 8. Design system

The full design brief is the source of truth for visuals and motion. Summary for implementation:

### Tokens (put in `/styles/tokens.css` as CSS variables and map them in `tailwind.config.ts`)

Dark theme (default):

```
--bg-base: #0D0E11;     --bg-surface: #15171C;   --bg-elevated: #1C1F26;  --bg-sunken: #0A0B0D;
--border-subtle: #252932; --border-strong: #343947;
--text-primary: #F2F3F5; --text-secondary: #A3A8B3; --text-tertiary: #6B7280;
--primary: #4A5BF0; --primary-hover: #5C6CF5; --primary-pressed: #3C4BD6;
--mint: #2BD9A6; --amber: #F5B544; --coral: #FF6B6B; --sky: #5AC8FA; --slate: #8A93A6;
```

Light theme is used by default in `/(warehouse)/scan`. Define a matching light token set with equal contrast.

Status mapping (use everywhere, always with icon plus label, never colour alone):
Mint = released, OK, available, paid · Amber = held, pending, due today · Coral = damage, overdue, rejected · Sky = out on shoot · Slate = under repair.

### Type, spacing, radius

- Fonts: General Sans (headings), Inter (UI and body, tabular numbers for money), JetBrains Mono (serials, booking codes).
- Scale: 12/16, 14/20, 16/24, 20/28, 24/32, 32/40, 48/56.
- Spacing on a 4 px grid. Radius: 6 chips, 10 inputs and buttons, 16 cards, 24 modals.

### Motion (put presets in `/components/motion/presets.ts`)

- Durations: instant 80, quick 140, base 220, slow 360, cinematic 600 to 900 ms.
- Easing: standard `[0.2, 0, 0, 1]`, exit `[0.4, 0, 1, 1]`, spring `{ stiffness: 380, damping: 30 }`.
- Animate only `transform` and `opacity`. Stagger lists 30 ms per item, max 8.
- Respect `prefers-reduced-motion`: replace all motion with a 120 ms fade.
- Button: hover lift 1 px, press scale 0.98, loading shows a bottom progress sweep without changing width.
- Money values roll digit by digit (odometer) on change.

### Signature moments (Rive or Motion, build in milestone 6)

1. Kit Reveal: cards deal in 60 ms apart, total rolls up.
2. Booking Locked: dashed border turns solid, lock springs shut.
3. Handover Scan: corners snap on match plus Mint flash plus 30 ms vibration; shake plus Coral on mismatch.
4. Deposit Released: Mint ring fills over 900 ms, amount rolls to ₹0 held.
5. Gear Passport Flip: 3D flip to a handover timeline with before and after photos.

### UX rules

- One primary (Iris) button per screen.
- Money and deposit status visible on every booking screen.
- Copy is short and never assigns blame ("Concern raised on Sony 24-70mm", never "You damaged").
- Show relative plus absolute times: "Due in 4h · 6:00 pm".
- Skeletons, not spinners, where layout is known.
- WCAG 2.2 AA: 2 px Iris focus ring, 44 px minimum targets, 56 px in Scan Mode, full keyboard support.
- House admin: command palette on ⌘K; inbox shortcuts A (approve), R (reject), P (partial).

## 9. Security and compliance guardrails

- **Never commit secrets.** Use `.env.local` (git-ignored) and provide `.env.example` with placeholder values only.
- Razorpay must run in **test mode**. Never use live keys, and never send real payments, during development.
- Verify every payment webhook signature before changing state. Make webhook handlers idempotent on `providerRef`.
- ID documents and condition photos live in private buckets and are served only through short-lived signed URLs to authorised roles.
- Never log full ID numbers, phone numbers or payment details. Mask them (for example `+91 98••••3210`).
- Every mutation checks role and ownership on the server. Never trust role or houseId from the client.
- Age check (18+) is enforced on the server from date of birth.

## 10. Commands

```
pnpm install
pnpm dev                 # local dev server
pnpm db:migrate          # prisma migrate dev
pnpm db:seed             # seeds 3 houses, 40 items, kit templates, 5 creators, 1 agency
pnpm test                # vitest
pnpm test:e2e            # playwright
pnpm lint && pnpm typecheck
```

Add these scripts to `package.json` if they do not exist.

## 11. Build order (milestones)

Finish and verify each milestone before starting the next. Show the user a short summary and screenshots at the end of each.

1. **Foundations:** project setup, tokens, fonts, motion presets, core UI components (button, input, status pill, card, table, drawer, toast, skeleton), auth with roles, Prisma schema plus exclusion constraint, seed data.
2. **Catalogue and availability (M2, M3):** house catalogue, QR label generation, availability engine with tests, calendar view.
3. **Creator onboarding and booking (M1, M4, M5):** sign-up and KYC queue, brief upload, ops kit queue, kit builder, booking request, house inbox with approve, reject and partial approve.
4. **Payments and deposits (M6, M7):** agency payment link page, creator payment fallback, deposit calculation and ledger, webhooks.
5. **Handover and inspection (M8, M9, M10, M11):** warehouse Scan Mode, checklists, guided photos, Gear Passport, damage concerns, overdue cron and late fees.
6. **Notifications and polish (M12, M13):** WhatsApp adapter, in-app notifications, Today board, the five signature moments, accessibility and performance pass.

## 12. Definition of done (every feature)

- Business logic in `/lib/domain` with unit tests covering edge cases (overlaps at buffer boundaries, deposit rounding, late fee day counting across midnight IST).
- Zod validation on inputs, server-side role and ownership checks.
- Loading, empty, error and success states designed and implemented.
- Works at 360 px, 768 px and 1440 px.
- Keyboard accessible with a visible focus ring; reduced-motion respected.
- One Playwright test for the happy path of each user story touched.
- `pnpm lint`, `pnpm typecheck` and `pnpm test` all pass.

## 13. Acceptance tests to keep green (end-to-end)

1. Creator signs up, is `PENDING`, cannot book; ops activates; creator can book.
2. Two creators request the same item for overlapping dates; the second approval fails cleanly.
3. Creator submits a brief, ops sends a kit, creator requests dates, house approves, agency pays through the link, booking becomes `FUNDED`.
4. Warehouse scans the wrong item at pickup and sees a specific error; scans the right one and pickup time is recorded.
5. Return after the due date is flagged late and the late fee is calculated.
6. Inspection marks one item damaged; admin raises a concern with ₹2,000 deduction; creator responds; admin settles; deposit shows `PARTIALLY_DEDUCTED` and the remainder is refunded.
7. Clean return releases the full deposit and the creator sees the Deposit Released moment.

## 14. Working style for Claude

- Ask before changing scope, adding a dependency that is not in section 4, or altering the database schema in a way that drops data.
- Prefer small, reviewable commits per milestone step.
- When a rule here is ambiguous, pick the option that protects the renter's deposit and the house's gear, note the assumption in the PR, and carry on.
- Write UI copy in UK English.
