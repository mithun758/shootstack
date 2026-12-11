# Moving to Mumbai before the pilot

**Why.** The Supabase project is in Seoul (`ap-northeast-2`). From India each query takes about 700 ms, so first byte is about 0.65 s and a server action takes 3 to 8 s. A project in Mumbai (`ap-south-1`) should bring a query under 20 ms when the app runs in the same region. See `docs/performance.md`: with a nearby database every screen paints in about 0.7 s.

**Not part of Milestone 6.** This is a checklist for later. Nothing here has been done.

## 1. Before you start

- [ ] Pick a quiet hour and tell the pilot houses. Sign-in is a dev picker today and there is no real traffic yet, so this is the cheapest moment to move.
- [ ] Confirm what has to survive: houses, items, passports (append-only history), bookings, deposits and payments. If the pilot has not started, re-seeding is simpler than copying.
- [ ] Decide copy or re-seed. If copying, a payment or webhook arriving mid-move is lost, so pause Razorpay webhooks or move while no booking is awaiting payment.

## 2. Create the new project

- [ ] New Supabase project in **South Asia (Mumbai), `ap-south-1`**. Note the project ref, the pooler host and the region prefix of the pooler URL.
- [ ] Use a new, strong database password. Do not reuse the old one. The old password and service-role key were pasted into chat earlier, so rotate them either way.
- [ ] Enable the `btree_gist` extension (the migration does it, but it needs privileges on the direct connection).

## 3. Schema and data

- [ ] Set `DATABASE_URL` (pooler, port 6543, `?pgbouncer=true`) and `DIRECT_URL` (direct or session pooler) for the new project.
- [ ] `pnpm prisma migrate deploy` against `DIRECT_URL`. This replays every migration, including the exclusion constraint and the append-only triggers on `PassportEntry` and `AuditLog`.
- [ ] Check the constraint and triggers exist: `item_reservation_no_overlap`, `item_reservation_period_valid`, `passport_append_only`, `audit_append_only`.
- [ ] Data: either `pnpm prisma db seed` (demo data) or `pg_dump --data-only` from Seoul, restored with triggers disabled for the `PassportEntry` and `AuditLog` tables, then re-enabled. Compare row counts table by table.
- [ ] Reset `Booking.code` and any sequences if needed, and check `Payment.providerRef` and `WebhookEvent` ids copied intact (idempotency depends on them).

## 4. Storage

Four private buckets must exist with the same names and still be private: `item-photos`, `id-documents`, `condition-photos`, `briefs`.

- [ ] Create the buckets (private) and re-apply the storage policies.
- [ ] Copy the objects across. Paths are stored in the database (`Item.photos`, `CreatorProfile.idDocumentPath`, `Handover.photoPaths`, `Brief.filePath`), so keep every object path identical.
- [ ] Spot-check: a signed URL for one object from each bucket opens, and an unsigned URL is refused.
- [ ] Update `NEXT_PUBLIC_SUPABASE_URL`, the anon key and the service-role key. The image `remotePatterns` in `next.config.ts` read the host from `NEXT_PUBLIC_SUPABASE_URL`, so they follow automatically.

## 5. Vercel

- [ ] Set the function region to **`bom1`** so the app runs next to the database. Add `"regions": ["bom1"]` to `vercel.json` (or set it in Project Settings, Functions).
- [ ] Update the production and preview environment variables: `DATABASE_URL`, `DIRECT_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. Keep `CRON_SECRET` (at least 16 characters), `AUTH_DEV_SECRET` and the three `RAZORPAY_*` values.
- [ ] Do not set `PERF_DEV_AUTH` on Vercel.
- [ ] Redeploy. The two crons (`/api/cron/overdue`, `/api/cron/reminders`, every 15 minutes) keep their schedule.

## 6. Razorpay and WhatsApp

- [ ] Razorpay webhook URL does not change if the domain does not. Resend one test event and confirm `WebhookEvent` records it once. Use test keys only.
- [ ] WhatsApp stays on the console adapter until a Meta template is approved.

## 7. Verify

- [ ] `pnpm test` against the new database (integration tests need `DATABASE_URL`).
- [ ] `pnpm prisma db seed`, then `npx playwright test` against a local build pointed at the new database. All 7 acceptance tests must pass.
- [ ] Re-run `scripts/perf.ts` against the deployed app and replace the "Hosted" column in `docs/performance.md`. Expect TTFB near 0.15 s.
- [ ] Hit a cron route with the bearer secret and check it returns 200.
- [ ] Sign in as each role and open one screen in each.

## 8. Cut over and clean up

- [ ] Keep the Seoul project, read-only, for a week.
- [ ] Then pause and delete it, and remove its credentials from every place they were stored.
- [ ] Update the memory note and `.env.example` if any variable changed.
