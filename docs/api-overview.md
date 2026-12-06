# API overview

Method, route and purpose only. All routes are under `/api`. No request or response bodies.

Access levels: **Public**, **Auth** (signed in), **Admin** (with the page permission that area needs). Every response uses one envelope: `{ success, data }` or `{ success: false, error: { code, message } }`.

## Auth (`/auth`)

| Method | Route | Access | Purpose |
|---|---|---|---|
| POST | `/signup/otp`, `/signup/otp/verify`, `/signup/complete` | Public, limited | Sign-up in three steps with an email code |
| POST | `/login` | Public, limited | Customer login |
| POST | `/google` | Public, limited | Google sign-in |
| POST | `/admin/login`, `/admin/login/2fa` | Public, limited | Admin login, then the second step |
| POST | `/forgot-password`, `/forgot-password/verify`, `/reset-password` | Public, limited | Password reset |
| POST | `/logout` | Auth | End the session |
| GET | `/me` | Auth | Current user |
| PATCH, POST | `/account/profile`, `/password`, `/email` | Auth | Profile, password and email changes |

## Catalog (public)

| Method | Route | Purpose |
|---|---|---|
| GET | `/products` | List with filters, sort and pagination |
| GET | `/products/featured`, `/best-sellers`, `/facets`, `/category-counts` | Curated lists and filter data |
| GET | `/products/:id`, `/products/:id/related` | Detail and related items |
| GET | `/categories`, `/hero-banners`, `/home-sections`, `/offers`, `/store-identity`, `/settings/*` | Storefront content |
| GET | `/catalog-version` | A number the storefront compares to know the catalog changed |
| GET | `/tracking-config` | Public ad-tracking settings |
| GET, POST | `/reviews`, `/reviews/eligibility`, `/:id/helpful`, `/:id/report` | Read and write reviews, only after a delivered order |

## Cart, checkout and orders

| Method | Route | Access | Purpose |
|---|---|---|---|
| PUT | `/carts` | Public or Auth, limited | Save the cart so it follows a signed-in shopper across devices |
| POST | `/coupons/validate` | Public, limited | Check a code against a subtotal |
| POST | `/orders` | Public or Auth | Place an order (guests allowed) |
| POST | `/orders/track` | Public, limited | Track by order number and phone together |
| POST | `/orders/claim` | Auth | Attach a guest order to the account, same proof as tracking |
| GET | `/orders`, `/orders/:id` | Auth | My orders |
| PATCH | `/orders/:id/cancel` | Auth | Cancel while pending |
| POST | `/payments/zinipay/start`, `/confirm`, `/abandon` | Public or Auth | Online payment flow |
| POST | `/payments/zinipay/webhook` | Provider | Payment notification, verified with the provider before it counts |
| POST | `/couriers/steadfast/webhook`, `/couriers/redx/webhook` | Provider | Parcel status, signed |

## Admin (`/admin/*`)

| Mount | Purpose |
|---|---|
| `/dashboard`, `/analytics` (`/cart`, `/products`, `/products/table`) | Overview and reporting |
| `/orders` | List, summary, payments summary, detail, status, bulk status, edit, note, mark paid |
| `/orders/couriers`, `/:id/courier`, `/:id/courier/refresh`, `/bulk-courier` | Courier list, booking, status refresh, bulk booking |
| `/products` | List, create, edit, change stock, delete |
| `/inventory/summary`, `/movements`, `/adjust` | Stock overview, movement log, manual adjustment |
| `/coupons`, `/coupons/stats` | Coupon management and usage |
| `/customers` | List, orders of a customer, create, tags, note |
| `/reviews` | List, set status, edit, delete |
| `/images` | Upload and manage images |
| `/integrations`, `/integrations/:key`, `/:key/reset` | Third-party keys, saved encrypted |
| `/users` | Team: list, activity, create staff, change role and page access, reset sessions, reset 2FA, delete |
| `/account/credentials`, `/account/password` | The admin's own first-login setup and password |
| `/two-factor/status`, `/setup`, `/enable`, `/disable`, `/recovery-codes` | Two-factor management |
| Content routers | Categories, hero banners, home sections, offers, store identity, newsletter and campaigns, payment methods, settings |

## Other

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/health` | Public | Liveness check, registered before the rate limiter |
