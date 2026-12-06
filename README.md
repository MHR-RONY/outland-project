<div align="center">

<img src="assets/banner.svg" alt="Outland banner" width="100%">

<p><code>An apparel e-commerce store: a Next.js storefront and admin panel on a modular Express API, with integer-cent pricing, admin two-factor auth, courier booking and online payment</code></p>

<p>
<a href="https://outland.devstationit.com/"><img src="https://img.shields.io/badge/LIVE%20DEMO-outland.devstationit.com-fbbf24?style=for-the-badge&labelColor=0B0E1A" alt="Live demo"></a>
<img src="https://img.shields.io/badge/SOURCE-Private%20(samples%20only)-8B7CF6?style=for-the-badge&logo=github&logoColor=C084FC&labelColor=0B0E1A" alt="Source: private, samples only">
<img src="https://img.shields.io/badge/TYPE-Client%20project-6366F1?style=for-the-badge&labelColor=0B0E1A" alt="Client project">
</p>

<p>
<img src="https://img.shields.io/badge/Next.js%2016-0B0E1A?style=flat-square&logo=nextdotjs&logoColor=8B7CF6" alt="Next.js 16">
<img src="https://img.shields.io/badge/React%2019-0B0E1A?style=flat-square&logo=react&logoColor=8B7CF6" alt="React 19">
<img src="https://img.shields.io/badge/TypeScript-0B0E1A?style=flat-square&logo=typescript&logoColor=8B7CF6" alt="TypeScript">
<img src="https://img.shields.io/badge/Tailwind%20CSS%204-0B0E1A?style=flat-square&logo=tailwindcss&logoColor=8B7CF6" alt="Tailwind CSS 4">
<img src="https://img.shields.io/badge/Express%205-0B0E1A?style=flat-square&logo=express&logoColor=8B7CF6" alt="Express 5">
<img src="https://img.shields.io/badge/MongoDB-0B0E1A?style=flat-square&logo=mongodb&logoColor=8B7CF6" alt="MongoDB">
<img src="https://img.shields.io/badge/Zod-0B0E1A?style=flat-square&logo=zod&logoColor=8B7CF6" alt="Zod">
<img src="https://img.shields.io/badge/Vitest-0B0E1A?style=flat-square&logo=vitest&logoColor=8B7CF6" alt="Vitest">
<img src="https://img.shields.io/badge/Cloudflare%20R2-0B0E1A?style=flat-square&logo=cloudflare&logoColor=8B7CF6" alt="Cloudflare R2">
</p>

<p>
<a href="#-showcase-notice">Notice</a> · <a href="#-overview">Overview</a> · <a href="#-preview">Preview</a> · <a href="#-highlights">Highlights</a> · <a href="#-architecture">Architecture</a> · <a href="#-backend-structure">Backend tree</a> · <a href="#-engineering-notes">Engineering</a> · <a href="#-code-samples">Code samples</a> · <a href="#-tech-stack">Tech Stack</a> · <a href="#-whats-in-the-private-repository">Private repo</a> · <a href="#-author">Author</a>
</p>

</div>

<img src="assets/divider.svg" width="100%" alt="">

## ◈ Showcase notice

> **This is a showcase repository.** It contains selected, simplified code samples only. The full source code is private. Please contact me before any use or collaboration: [mhrrony.com](https://mhrrony.com)

Outland was built for a client, and I own the code and the right to show it. The live store is at **[outland.devstationit.com](https://outland.devstationit.com/)**. Nothing in this repository runs on its own. See [What's in the private repository](#-whats-in-the-private-repository).

<img src="assets/divider.svg" width="100%" alt="">

## ◈ Overview

Outland sells clothing online. Shoppers browse by category, filter by size and price, check out as a guest or with an account, and pay by cash on delivery or online. The team runs the whole shop from an admin panel: products with per-size stock, orders, payments, courier booking, coupons, banners, reviews, analytics and staff access.

I built both sides myself. The storefront and admin are one Next.js app. The backend is a separate Express 5 API in TypeScript, split into feature modules that each own their routes, Zod schemas, service and tests. The parts worth reading:

- **The server owns the money.** Prices come from the database, and every amount is computed in integer cents so sums never drift. Coupons are reserved with one conditional update, so two orders cannot both take the last use.
- **A secure admin.** The database, not the token, decides the role. Sessions can be revoked, sub-admins see only the pages they were given, two-factor auth has replay protection and recovery codes, and risky actions ask the admin to prove who they are again.
- **Operations that survive failure.** An order edit takes extra stock with conditional updates and gives it back if anything fails. Abandoned online orders and courier parcels are swept by background jobs that never cancel a payment they cannot verify.
- **A catalog that stays fresh and fast.** Server-rendered pages are cached for 60 seconds, and an admin write moves a version number so the storefront notices at once. Images become responsive WebP variants.

<img src="assets/divider.svg" width="100%" alt="">

## ◈ Preview

**Desktop**

<table width="100%">
<tr>
<td width="50%" valign="top">

**Storefront home**<br/>
<img src="docs/images/home.png" alt="Outland storefront home page" width="100%">

</td>
<td width="50%" valign="top">

**Admin panel**<br/>
<img src="docs/images/admin-panel.png" alt="Outland admin panel" width="100%">

</td>
</tr>
</table>

**Mobile**

<table width="100%">
<tr>
<td width="25%" valign="top">

**Shop**<br/>
<img src="docs/images/mobile-shop.png" alt="Outland mobile shop page" width="100%">

</td>
<td width="25%" valign="top">

**Product section**<br/>
<img src="docs/images/product-section.png" alt="Outland mobile product section" width="100%">

</td>
<td width="25%" valign="top">

**Cart**<br/>
<img src="docs/images/mobile-cart.png" alt="Outland mobile cart" width="100%">

</td>
<td width="25%" valign="top">

**Profile**<br/>
<img src="docs/images/mobile-profile.png" alt="Outland mobile profile" width="100%">

</td>
</tr>
</table>

Open the [live demo](https://outland.devstationit.com/) to browse the store.

<img src="assets/divider.svg" width="100%" alt="">

## ◈ Highlights

<table width="100%">
<tr>
<td width="33%" valign="top">

**Integer-cent pricing**<br/>
Pure functions for totals, a coupon discount capped at the subtotal, and flat-or-free shipping. No float drift.

</td>
<td width="33%" valign="top">

**Per-size stock**<br/>
A conditional update per line and size, with a fallback to one shared count for older products.

</td>
<td width="33%" valign="top">

**Safe order edits**<br/>
Admins can change lines, address, discount and shipping. Stock moves with the edit, closed orders are locked, and every change is written as a readable line.

</td>
</tr>
<tr>
<td width="33%" valign="top">

**Admin 2FA**<br/>
TOTP with replay protection, eight Argon2id recovery codes shown once, and the secret encrypted with AES-256-GCM.

</td>
<td width="33%" valign="top">

**Step-up for risky actions**<br/>
Creating or taking over an admin account asks for the admin's own password and a one-time code.

</td>
<td width="33%" valign="top">

**Page-level permissions**<br/>
An owner gives sub-admins specific pages. Each page opens a defined set of API areas, and denied access is audited.

</td>
</tr>
<tr>
<td width="33%" valign="top">

**Login throttling in MongoDB**<br/>
Counted before checked, per email and address, per address and per email. Locks only the guessing address.

</td>
<td width="33%" valign="top">

**Online payment you can trust**<br/>
An order is marked paid only when the provider itself reports it completed for the right order and amount.

</td>
<td width="33%" valign="top">

**Courier booking**<br/>
Pathao, Steadfast and RedX behind one adapter shape, single or bulk, with signed webhooks and a polling sweep.

</td>
</tr>
<tr>
<td width="33%" valign="top">

**Image pipeline**<br/>
Real bytes judged, pixel cap, EXIF applied then dropped, and responsive WebP variants that never enlarge.

</td>
<td width="33%" valign="top">

**Catalog version**<br/>
One number moves after an admin catalog write, so the storefront refreshes without waiting for a cache to expire.

</td>
<td width="33%" valign="top">

**Guest checkout and claim**<br/>
Guests order with a phone number. After signing in they can claim that order with the same proof used for tracking.

</td>
</tr>
</table>

Beyond that: stock movement log, coupon audiences and stacking, reviews only after a delivered order, newsletter campaigns, ad-tracking events, a cart that follows a signed-in shopper across devices, dashboard and analytics, and keys for third-party services saved from the admin panel and encrypted.

<img src="assets/divider.svg" width="100%" alt="">

## ◈ Architecture

One Next.js app serves the storefront and the admin. It talks to an Express API with a cookie JWT. The API is organised in feature modules on top of one shared security pipeline.

```mermaid
flowchart LR
  subgraph Web["Next.js app (App Router)"]
    SF["Storefront<br/>server-rendered catalog pages"]
    AD["Admin panel /admin<br/>sub-admin page access"]
  end
  subgraph API["Express 5 API, /api"]
    SEC["Helmet, CORS, same-origin check,<br/>rate limits, request size cap"]
    MOD["Feature modules<br/>auth, products, orders, payments, couriers,<br/>inventory, coupons, images, reviews, content, admin"]
    JOB["Background sweeps<br/>abandoned online orders, courier status"]
  end
  DB[("MongoDB<br/>21 models")]
  ST["Object storage<br/>image variants"]
  ZP["ZiniPay<br/>online payment"]
  CR["Pathao, Steadfast, RedX<br/>courier booking"]
  EM["Brevo<br/>email"]
  OT["Cloudflare Turnstile and Google sign-in"]

  SF -- "server fetch, revalidate 60 s" --> SEC
  SF -- "cookie JWT" --> SEC
  AD -- "cookie JWT + same-origin" --> SEC
  SEC --> MOD --> DB
  MOD --> ST
  MOD <--> ZP
  MOD <--> CR
  MOD --> EM
  MOD --> OT
  JOB --> DB
  JOB --> ZP
  JOB --> CR
```

### Order placement

```mermaid
sequenceDiagram
  autonumber
  actor C as Customer or guest
  participant S as orders.service
  participant D as MongoDB
  participant Z as ZiniPay
  C->>S: items (product, size, qty), address, payment method, coupon
  S->>D: load products: name, price and image come from the database
  S->>D: reserve coupon (conditional increment)
  S->>S: totals in integer cents: subtotal, capped discount, shipping
  loop each line
    S->>D: take stock (conditional update, per size when the product has sizes)
  end
  S->>D: create order with a random 6-digit number (retry on a clash)
  Note over S,D: any failure gives back the stock taken and the coupon use
  S->>D: stock movement log, first address saved for a signed-in customer
  alt cash on delivery
    S-->>C: order, purchase reported to tracking
  else online payment
    C->>S: POST /payments/zinipay/start
    S->>Z: create invoice
    Z-->>C: payment page
    Z->>S: webhook, or the shopper returns
    S->>Z: verify the invoice (the only source of truth)
    S->>D: mark paid only if COMPLETED for this order and amount
  end
```

### Order status

```mermaid
stateDiagram-v2
  [*] --> pending
  pending --> approved
  approved --> processing
  processing --> packaging
  packaging --> shipped
  shipped --> out_for_delivery
  out_for_delivery --> delivered
  delivered --> returned
  pending --> cancelled
  approved --> cancelled
  processing --> cancelled
  packaging --> cancelled
  shipped --> cancelled
  out_for_delivery --> cancelled
  shipped --> returned
  cancelled --> [*]
  returned --> [*]
```

Forward moves may skip a stage, so a small shop can go from `pending` straight to `shipped`. Nothing moves backward. Cancelling gives stock and the coupon use back. `returned` does not restock, because the goods need checking first. A change is one conditional update on the status that was validated, so two admins cannot overwrite each other, and the stock return runs only for the request that won.

### Admin access

```mermaid
flowchart TD
  R["/api/admin request"] --> T{"Valid signed token?"}
  T -- no --> U["401"]
  T -- yes --> L["Load the user from the database"]
  L --> X{"Unknown, disabled,<br/>or stale tokenVersion?"}
  X -- yes --> A1["Audit the denial, 401"]
  X -- no --> RL{"Role is admin?"}
  RL -- no --> A2["Audit the denial, 403"]
  RL -- yes --> SU{"Still on the handed-over credentials?"}
  SU -- yes --> SETUP["Only the setup route is allowed"]
  SU -- no --> PG{"Page permission covers this area?"}
  PG -- no --> A3["Audit the denial, 403"]
  PG -- yes --> OK["Handler runs"]
  OK -. "risky action" .-> STEP["Step-up: own password, then 2FA code"]
```

### Data model

```mermaid
erDiagram
  USER ||--o{ ORDER : places
  USER ||--o{ REVIEW : writes
  USER ||--o{ AUDIT_LOG : acts_in
  CATEGORY ||--o{ PRODUCT : groups
  PRODUCT ||--o{ REVIEW : receives
  PRODUCT ||--o{ STOCK_MOVEMENT : logged_by
  PRODUCT }o--o{ IMAGE_ASSET : gallery
  ORDER }o--o{ PRODUCT : snapshots
  ORDER }o--o| COUPON : reserves_by_code
  ORDER ||--o{ STOCK_MOVEMENT : causes
```

More: [`docs/architecture.md`](docs/architecture.md) (pipeline, auth, couriers, images, caching) · [`docs/database-design.md`](docs/database-design.md) (fields and design choices) · [`docs/api-overview.md`](docs/api-overview.md) (every route group)

<img src="assets/divider.svg" width="100%" alt="">

## ◈ Backend structure

This is the layout of the private backend (about 190 TypeScript files, 45 of them tests). Files marked **sample** are published in [`code-samples/`](code-samples/). The rest are private.

```text
server/
├── package.json · tsconfig.json · vitest.config.mts
└── src/
    ├── index.ts · app.ts          # boot, middleware order, route mounts (private)
    ├── config/                    # env (Zod-validated), session
    ├── db/                        # connection
    ├── lib/                       # pure helpers, no database
    │   ├── twoFactor.ts           # sample: TOTP, AES-256-GCM, Argon2id recovery codes
    │   ├── ttlCache.ts            # sample: async TTL cache that shares in-flight calls
    │   └── password · token · mailer · turnstile · audit · errors · logger · secretStore · adminPages ...
    ├── middleware/
    │   ├── auth.ts                # sample: database-decided role, token version, admin gate
    │   ├── sameOrigin.ts          # sample: Origin and Sec-Fetch-Site check on writes
    │   └── rateLimit · errorHandler · validate
    ├── models/                    # 21 Mongoose models
    │   └── Order · Product · User · Coupon · StockMovement · LoginAttempt · AuditLog · ImageAsset ...
    ├── modules/                   # 14 feature modules, each with routes, schemas, service and tests
    │   ├── orders/
    │   │   ├── pricing.ts · pricing.test.ts   # sample: integer-cent maths and its tests
    │   │   ├── orderEdit.ts                   # sample: safe edit of a live order
    │   │   └── orders.service · orders.routes · adminOrders.routes · orders.schemas ...
    │   ├── auth/
    │   │   ├── loginAttempts.ts               # sample: throttling stored in MongoDB
    │   │   └── auth.service · signupOtp · passwordReset · adminAuth · secondFactor · google ...
    │   ├── admin/
    │   │   ├── stepUp.ts                      # sample: password then code for risky actions
    │   │   └── adminUsers · adminTwoFactor · adminDashboard · adminAnalytics · adminCustomers ...
    │   ├── inventory/
    │   │   ├── stockLog.ts                    # sample: append-only stock movement log
    │   │   └── inventory.service · inventory.routes ...
    │   ├── content/
    │   │   ├── catalogVersion.ts              # sample: version bump on admin writes
    │   │   └── categories · heroBanners · homeSections · offers · newsletter · settings ...
    │   ├── images/
    │   │   ├── process.ts                     # sample: inspect, plan variants, render WebP
    │   │   └── images.service · storage · registry ...
    │   ├── payments/                          # ZiniPay start, confirm, abandon, sweep (private)
    │   ├── couriers/                          # Pathao, Steadfast, RedX adapters and webhooks (private)
    │   └── products · coupons · carts · reviews · tracking · integrations
    ├── scripts/                   # seed and maintenance scripts (private)
    └── testUtils/
```

### How a request moves through these folders

`POST /api/orders`

| Step | File | What happens |
|---|---|---|
| 1 | `app.ts` | Helmet, CORS, JSON parsing with a 10 KB limit, global rate limit, no-store header |
| 2 | `modules/orders/orders.routes.ts` | `optionalAuth`, then `validate` with the Zod schema |
| 3 | `modules/orders/orders.schemas.ts` | Strips unknown keys and caps quantities |
| 4 | `modules/orders/orders.service.ts` | Prices from the database, coupon reservation, stock, order number |
| 5 | `modules/orders/pricing.ts` | Totals in integer cents |
| 6 | `modules/inventory/stockLog.ts` | Movement rows, written after the fact and never blocking |
| 7 | `middleware/errorHandler.ts` | An `AppError` becomes `{ success: false, error: { code, message } }` |

### Frontend structure

```text
src/
├── app/                           # App Router
│   ├── page.tsx · HomePage.tsx · layout.tsx · providers.tsx
│   ├── shop · product · cart · checkout · order-success · track-order · account
│   ├── login · signup · forgot-password · admin-login
│   ├── about · contact · faq · policies (privacy, terms, returns, shipping, cookies)
│   └── admin/                     # orders, order-control, products, inventory, discounts, offers,
│                                  #   customers, reviews, analytics, security (2FA), users, settings ...
├── components/                    # header, cart drawer, product cards (7 styles), auth modal, OTP input
│   ├── admin/                     # order pipeline, image uploader, confirm dialog, courier mark
│   └── auth/                      # login, signup flow, forgot flow, Turnstile widget
├── context/                       # Auth, Cart, Theme, AuthModal
├── lib/
│   ├── shopSearch.ts              # sample: filters that live in the URL
│   ├── imageSrcSet.ts             # sample: responsive images from server variants
│   ├── stock.ts                   # sample: per-size stock helpers
│   └── api · serverApi · invoice · csv · format · tracking · guestOrders ...
└── services/                      # one small API client per area
```

<img src="assets/divider.svg" width="100%" alt="">

## ◈ Engineering notes

| Challenge | What I did |
|---|---|
| **Sums of prices drifting by a cent** | Every amount goes through `toCents` and back. Totals, the percent discount (basis points, rounded half-up) and shipping are pure functions, and a unit test pins each rule, including `0.1 + 0.2`. |
| **Two orders racing for the last coupon use** | The coupon is reserved with one `findOneAndUpdate` whose filter holds every rule (active, audience, minimum, dates, usage limit). Only one request matches. The use is given back if the order fails or is cancelled. |
| **A failure halfway through an order** | Lines are taken one by one, and the code remembers what it took. Any later failure, including the insert, gives that stock and the coupon use back, and the original error still reaches the client. |
| **An admin editing an order while another changes it** | The edit writes with a filter on the status that was checked. If it no longer matches, the extra stock taken is returned and the admin is told to reopen the order. |
| **A cancelled order restocking twice** | The status change is conditional, and the stock and coupon return run only for the request that won the update. |
| **A token that outlives the account** | The token carries a `tokenVersion`. The database decides the role on each request, so disabling a user or resetting sessions works at once. |
| **Brute-forcing a login without locking the owner out** | Attempts are counted first, then judged, so parallel guesses cannot slip past a check-then-count gap. A hard lock applies per email and address, and a softer limit applies per address and per email. A completed sign-in clears its own counters. |
| **A reused authenticator code** | The TOTP time step is remembered, and a code at or below it is refused. Recovery codes are checked against every hash, so timing does not reveal which slot matched. |
| **An admin account taken over by a stolen session** | Actions that create or promote an admin need the admin's own password and a fresh code. A refusal is written to the audit log with a reason, never with the proof. |
| **A paid order that the browser or webhook only claims** | The order becomes paid only after the provider reports `COMPLETED` for this order and amount. Orders nobody paid within an hour go back on sale, and only after the provider was asked, so a late payment is never cancelled. |
| **Couriers that sign the exact bytes** | Their webhooks are mounted before the JSON parser, and the signature is compared in constant time. Pathao has no webhook, so a sweep polls parcels, oldest check first. |
| **A tiny file that expands into a huge image** | The upload is judged by its real bytes, with a pixel cap and a trial decode. EXIF rotation is applied and metadata is dropped, so GPS data never reaches a variant. |
| **Shoppers not seeing an admin edit** | Any successful admin write to a catalog area moves one version number. The storefront compares it with the one it saved. |
| **A guest order that should join the account later** | The claim takes the same proof as tracking (order number plus checkout phone), and only an order with no owner can be claimed. |
| **Order tracking revealing which orders exist** | A wrong pair gets the same answer as a missing order, phone numbers match on their last ten digits, and the view leaves out street, phone, user id and coupon. |

<img src="assets/divider.svg" width="100%" alt="">

## ◈ Code samples

Twelve backend files and three frontend files, copied from the production source with only a header comment added. You read the real code. They do not run on their own, because the models, config and test setup around them are private.

### Backend

| File | What it shows |
|---|---|
| [`orders/pricing.ts`](code-samples/backend/orders/pricing.ts) | Integer-cent totals, capped coupon discount, shipping rule, all pure |
| [`orders/pricing.test.ts`](code-samples/backend/orders/pricing.test.ts) | The tests that pin those rules |
| [`orders/orderEdit.ts`](code-samples/backend/orders/orderEdit.ts) | Editing a live order: conditional stock, locked closed orders, readable change history |
| [`inventory/stockLog.ts`](code-samples/backend/inventory/stockLog.ts) | A stock log that can never break the operation it records |
| [`middleware/auth.ts`](code-samples/backend/middleware/auth.ts) | Database-decided role, token version, audited denials, first-login gate, page permissions |
| [`middleware/sameOrigin.ts`](code-samples/backend/middleware/sameOrigin.ts) | Origin and `Sec-Fetch-Site` check on every write |
| [`lib/twoFactor.ts`](code-samples/backend/lib/twoFactor.ts) | TOTP with replay protection, AES-256-GCM, Argon2id recovery codes |
| [`auth/loginAttempts.ts`](code-samples/backend/auth/loginAttempts.ts) | Login throttling in MongoDB, counted before checked |
| [`admin/stepUp.ts`](code-samples/backend/admin/stepUp.ts) | Password then one-time code for risky admin actions |
| [`content/catalogVersion.ts`](code-samples/backend/content/catalogVersion.ts) | Cache invalidation by one version number |
| [`images/process.ts`](code-samples/backend/images/process.ts) | Image inspection, variant planning and WebP rendering with sharp |
| [`lib/ttlCache.ts`](code-samples/backend/lib/ttlCache.ts) | Bounded async TTL cache that shares one in-flight call |

### Frontend

| File | What it shows |
|---|---|
| [`shopSearch.ts`](code-samples/frontend/shopSearch.ts) | Shop filters kept in the URL: parse, serialise, map to API filters |
| [`imageSrcSet.ts`](code-samples/frontend/imageSrcSet.ts) | `srcset` from server variants, with a safe fallback for older products |
| [`stock.ts`](code-samples/frontend/stock.ts) | Per-size stock helpers with a shared-total fallback |

<img src="assets/divider.svg" width="100%" alt="">

## ◈ Tech Stack

| Layer | Technologies | Purpose |
|---|---|---|
| Storefront and admin | Next.js 16 (App Router), React 19, TypeScript | One app, server-rendered catalog |
| UI | Tailwind CSS 4, shadcn/ui (Radix), TanStack Query, Zustand | Components, server state, client state |
| Forms | React Hook Form, Zod | Validation on both sides |
| Backend | Node.js 20+, Express 5, TypeScript | Modular REST API |
| Database | MongoDB with Mongoose 9 | Orders, products, users, logs |
| Validation | Zod 4 | A schema for every request |
| Auth | jsonwebtoken (HS256, cookie), Argon2id, otplib | Sessions, passwords, admin 2FA |
| Security | Helmet, express-rate-limit, same-origin check, Cloudflare Turnstile | Headers, limits, bot check |
| Images | sharp, S3-compatible object storage (Cloudflare R2) | Variants and storage |
| Payments and shipping | ZiniPay, Pathao, Steadfast, RedX | Online payment and parcels |
| Email | Brevo | Codes and campaigns |
| Testing | Vitest, Supertest, in-memory MongoDB | About 600 test cases in 45 files |
| Hosting | Render (API), MongoDB Atlas | Production |

<img src="assets/divider.svg" width="100%" alt="">

## ◈ My role

I designed and built the whole product for the client: the Next.js storefront and admin panel, the Express API, the data model, the order, stock, coupon and payment rules, the admin security model, the courier and payment integrations, the tests, and the deployment and domain setup.

<img src="assets/divider.svg" width="100%" alt="">

## ◈ What's in the private repository

This repository is a guided excerpt. These parts exist in the full project and are **not published here**:

| Area | Private |
|---|---|
| Backend | `app.ts` and `index.ts`, the order, payment and courier services, the remaining services and routes of every module, 21 models, configuration, and the seed and maintenance scripts |
| Frontend | Every page and component, the admin screens, the API clients, themes and brand assets |
| Tests | The other test files and the setup behind the published test |
| Configuration | Environment files, deployment settings, proxy and cache rules |
| Content | Product data, images, customer, order and payment records |

[`.env.example`](.env.example) lists the names of the variables the project reads, with placeholder values only.

<img src="assets/divider.svg" width="100%" alt="">

## ◈ Author

**Mhr Rony**: Full-stack developer (MERN and TypeScript) from Bangladesh. Founder of DevStation IT.

<p>
  <a href="https://mhrrony.com"><img src="https://img.shields.io/badge/Portfolio-mhrrony.com-0B0E1A?style=flat-square&logo=googlechrome&logoColor=9B8CFA" alt="Portfolio"></a>
  <a href="https://github.com/MHR-RONY"><img src="https://img.shields.io/badge/GitHub-MHR--RONY-0B0E1A?style=flat-square&logo=github&logoColor=EEF0FA" alt="GitHub"></a>
  <a href="https://devstationit.com"><img src="https://img.shields.io/badge/DevStation%20IT-devstationit.com-0B0E1A?style=flat-square&logo=googlechrome&logoColor=8B7CF6" alt="DevStation IT"></a>
</p>

<sub>All rights reserved. See [LICENSE](LICENSE). Please contact me before any use or collaboration.</sub>
