# Architecture

Outland is a Next.js storefront and admin panel (one app, App Router) on a separate Express API in TypeScript, with MongoDB. The API is organised in feature modules. Each module owns its routes, Zod schemas, service and tests.

## System overview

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

## Module layout

Every module follows the same shape: `*.routes.ts` (guards and validation), `*.schemas.ts` (Zod), `*.service.ts` (rules and Mongoose), and `*.test.ts` next to them. Shared code lives in `lib/` (pure helpers, no database) and `middleware/`.

| Module | Responsibility |
|---|---|
| `auth` | Sign-up by email code, login, Google sign-in, password reset, admin login with a second step, login attempt limits |
| `orders` | Placement, guest tracking, guest order claim, status machine, admin edit, mark paid, bulk actions |
| `payments` | ZiniPay start, confirm, abandon, webhook and a sweep for unpaid orders |
| `couriers` | Pathao, Steadfast and RedX adapters, booking, webhooks, polling sweep |
| `products`, `inventory` | Catalog, per-size stock, stock adjustments, movement log |
| `coupons` | Validation, atomic reservation, usage stats |
| `images` | Upload, inspection, WebP variants, storage |
| `content` | Categories, hero banners, home sections, offers, newsletter, store identity, settings |
| `admin` | Dashboard, analytics, customers, team and permissions, two-factor, step-up |
| `integrations` | Third-party keys saved from the admin panel, encrypted |

## Request pipeline

```mermaid
flowchart TD
  A[Request] --> B[Helmet]
  B --> C["CORS: one origin, credentials on"]
  C --> D["Health check and courier webhooks first<br/>(raw body, never throttled)"]
  D --> E["JSON parser, 10 KB limit, cookies"]
  E --> F["Global rate limit"]
  F --> G["Cache-Control: private, no-store"]
  G --> H["/api/admin: same-origin check + catalog version bump"]
  H --> I["Route guard: requireAuth or requireAdmin"]
  I --> J["validate: Zod"]
  J --> K[Service] --> L["sendOk envelope"]
  I -. failure .-> X[errorHandler]
  J -. failure .-> X
  K -. failure .-> X
  X --> Y["AppError with code, generic 500"]
```

Two details matter. Courier webhooks are mounted before the JSON parser, because Steadfast signs the exact bytes. The image routes use their own raw parser for the same reason.

## Authentication and admin access

- **Session:** an httpOnly cookie holds a JWT (`HS256`). The token carries a user id, a role and a `tokenVersion`.
- **The database decides the role, not the token.** Every request loads the user. A disabled user, an unknown user or a stale `tokenVersion` is refused, so "sign out everywhere" and "reset sessions" work at once.
- **Admin gate:** an admin who still has the credentials they were handed can reach only the setup route. A sub-admin reaches only the pages the owner granted, and each page maps to a set of `/api/admin` areas.
- **Denied access is audited**, with a reason (`unknown_user`, `disabled`, `stale_token`, `not_admin`, `no_page_access`).
- **Two-factor for admins:** TOTP with replay protection (a used time step is refused), eight recovery codes shown once and stored as Argon2id hashes, the TOTP secret encrypted with AES-256-GCM.
- **Step-up:** actions that can create or take over an admin account ask for the admin's own password and, when 2FA is on, a current code.
- **Login throttling** is stored in MongoDB: per email and address (hard lock), per address across emails, and per email across addresses (soft limit). Attempts are counted before they are checked, so parallel guesses cannot slip through.
- **CSRF:** the cookie is `SameSite`, and every write also passes an Origin and `Sec-Fetch-Site` check.

## Order placement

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

Guest orders have no owner, so the unguessable order id is the credential and the response hides street, postal code and phone. Tracking needs the order number and the checkout phone together, compares the last 10 digits so `+8801...` and `01...` match, and gives the same answer for a wrong pair as for a missing order.

## Order status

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

Forward moves may skip a stage, so a small shop can go from `pending` to `shipped`. Nothing moves backward. Cancelling gives stock and the coupon use back. `returned` does not restock, because the goods need checking first. A status change is one conditional update on the status that was validated, so two admins cannot overwrite each other, and the stock and coupon return run only for the request that won.

## Couriers

An admin books a parcel with Pathao, Steadfast or RedX from the order screen, singly or in bulk. Cash is collected only for unpaid orders, so a paid order is never collected twice. Steadfast and RedX send webhooks, verified with a shared secret on the raw body. Pathao has none, so a polling sweep checks parcels, oldest check first, and also catches missed updates. Only "delivered" moves the order. Partial, cancelled and returned stay manual.

## Images

An upload is judged by its real bytes, not its header: format, size in pixels (a cap stops a small file that expands into a huge bitmap) and a trial decode. EXIF rotation is applied and all metadata is dropped, so GPS and camera data never reach a variant. The service plans responsive WebP variants (thumb, card, detail), never enlarges and never repeats a width. The storefront builds `srcset` from the variants, and falls back to a plain URL for older products.

## Caching

- Public catalog reads are cached for 60 seconds by Next.js, and the browser fetch is the fallback if the server fetch fails.
- A small in-process TTL cache shares one in-flight call between callers, never keeps a failure, and is bounded to 50 entries.
- A **catalog version** number moves after any successful admin write to a catalog area. The storefront compares it with the one it saved, so shoppers see an edit without waiting for a time limit.

## Deployment

| Part | Where |
|---|---|
| Storefront and admin | Next.js app |
| API | Render, with a health check registered before the rate limiter |
| Database | MongoDB Atlas |
| Images | Object storage with generated variants |
