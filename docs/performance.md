# Performance

Budgets: **LCP under 2.0 s**, **INP under 200 ms**, CLS under 0.1, on a throttled mid-range phone.

**Profile.** Android phone (360 px wide), 4x CPU slowdown, 1.6 Mbps down, 750 kbps up, 150 ms latency. Production build, cold cache, median of 2 to 3 runs per screen. Reproduce with `scripts/perf.ts` (see the header of that file).

**Two databases.** *Hosted* is the real Supabase project in Seoul, reached from India at about 700 ms a query: the worst case today. *Local* is a PostgreSQL on the same machine: what the app costs when the database is near it, which is what moving the project to Mumbai would give.

## Largest Contentful Paint

| Screen | Hosted, before | Hosted, after | Local, after |
|---|---:|---:|---:|
| Sign in | 1704 ms | 1188 ms | 684 ms |
| Sign up | 672 ms | 676 ms | 672 ms |
| Creator: shoots | 2668 ms ✗ | 1200 ms | 684 ms |
| Creator: deposits | 3868 ms ✗ | 1864 ms | 716 ms |
| House: today | 3116 ms ✗ | 1784 ms | 704 ms |
| House: inbox | 2192 ms ✗ | 1808 ms | 680 ms |
| House: calendar | 2136 ms ✗ | 1272 ms | 692 ms |
| House: catalogue | 2276 ms ✗ | 1876 ms | 708 ms |
| House: returns | 2136 ms ✗ | 1212 ms | 696 ms |
| House: passports | 2080 ms ✗ | 1288 ms | 696 ms |
| House: deposits | 3576 ms ✗ | 1748 ms | 720 ms |
| Ops: KYC queue | 1496 ms | 1316 ms | 692 ms |
| Ops: kit queue | 1472 ms | 1188 ms | 692 ms |
| Warehouse: scan | 3232 ms ✗ | 1564 ms | 704 ms |

Within the 2.0 s budget: hosted before **4 of 14**, hosted after **14 of 14**, local after **14 of 14**.

## Interaction and stability (after)

| Screen | Slowest interaction (INP) | Layout shift (CLS) | JavaScript |
|---|---:|---:|---:|
| Sign in | 16 ms | 0.043 | 124 kB |
| Sign up | 0 ms | 0.000 | 184 kB |
| Creator: shoots | 48 ms | 0.000 | 214 kB |
| Creator: deposits | 0 ms | 0.001 | 214 kB |
| House: today | 64 ms | 0.000 | 222 kB |
| House: inbox | 0 ms | 0.000 | 319 kB |
| House: calendar | 0 ms | 0.000 | 222 kB |
| House: catalogue | 40 ms | 0.000 | 328 kB |
| House: returns | 0 ms | 0.000 | 328 kB |
| House: passports | 0 ms | 0.000 | 315 kB |
| House: deposits | 0 ms | 0.000 | 221 kB |
| Ops: KYC queue | 0 ms | 0.001 | 306 kB |
| Ops: kit queue | 0 ms | 0.001 | 310 kB |
| Warehouse: scan | 32 ms | 0.001 | 251 kB |

## What changed

- **One query to know who is asking.** The session loads the user and their profile together, instead of one query after another. Every page waits on this first.
- **Relations in a single query** for the heavy lists (deposits, today, returns, inbox, shoots, passports, scan jobs, queues). Five or six sequential round trips became one.
- **The page's own heading paints first.** Every route has a loading screen with its real title, and the house name is fetched on the side, so the first paint no longer waits for the slowest query.
- **Pages that depend on the signed-in user render per request.** They were being prerendered at build time into static redirects.

## What is left

The remaining cost on the hosted database is round trips: roughly 0.65 s for the first byte, against 0.15 s with a nearby database. Moving the Supabase project to Mumbai (`ap-south-1`) removes it.
