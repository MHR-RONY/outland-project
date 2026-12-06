# Database design

MongoDB with Mongoose 9. Models and relations only. There is no real data in this repository.

```mermaid
erDiagram
  USER ||--o{ ORDER : places
  USER ||--o{ REVIEW : writes
  USER ||--o| CART : syncs
  USER ||--o{ AUDIT_LOG : acts_in
  CATEGORY ||--o{ PRODUCT : groups
  CATEGORY ||--o{ CATEGORY : parent_of
  PRODUCT ||--o{ REVIEW : receives
  PRODUCT ||--o{ STOCK_MOVEMENT : logged_by
  PRODUCT }o--o{ IMAGE_ASSET : gallery
  ORDER }o--o{ PRODUCT : snapshots
  ORDER }o--o| COUPON : reserves_by_code
  ORDER ||--o{ STOCK_MOVEMENT : causes
  HOME_SECTION }o--o{ PRODUCT : features

  USER {
    string name
    string email
    string role "customer, admin"
    boolean isSuperAdmin
    boolean disabled
    number tokenVersion
    array permissions "admin pages for sub-admins"
    object twoFactor "encrypted secret, recovery hashes"
    array addresses
  }
  PRODUCT {
    string name
    number price
    number discountPrice
    array sizes
    array sizeStock "size, stock"
    number stock
    array gallery "image refs"
    string status
    boolean featured
  }
  ORDER {
    number orderNumber "6 digits, unique"
    string idTail "last 6 of the id"
    string userId "guest id when signed out"
    array items "name, price, size, qty, image copied"
    number subtotal
    number discount
    number shipping
    number total
    string status "9 states"
    string paymentStatus "paid, pending, failed"
    object payment "provider, invoice id"
    object courier "provider, consignment, status, cod"
    array history "status, time, actor"
    array edits "readable change lines"
  }
  COUPON {
    string code
    string type "percent, flat"
    string audience "all, new, vip, email"
    boolean stackable
    number value
    number minOrder
    number usageLimit
    number usedCount
    date expiresAt
  }
  STOCK_MOVEMENT {
    string type "sale, cancel, adjust"
    number delta
    number stockAfter
    string size
  }
  LOGIN_ATTEMPT {
    string id "email and address, address, or email"
    number count
    date lockedUntil
    date expiresAt "TTL index"
  }
  AUDIT_LOG {
    string action
    boolean success
    object meta
  }
```

Other models: `HeroBanner`, `HomeSection`, `Offer`, `Campaign`, `NewsletterSubscriber`, `PaymentMethod`, `Integration` (encrypted third-party keys), `Setting` (for example the catalog version), `SignupOtp`, `StoreIdentity`, `ImageAsset`.

## Design choices

- **Order lines are snapshots.** Name, price, size and image are copied when the order is placed, so history does not change when the catalog does.
- **Stock per size, with a fallback.** A product with `sizeStock` is decremented on the matching size and on the total. A product without it shares one total across sizes, so older products keep working.
- **Conditional updates instead of read, change, save.** Stock, coupon use, status changes and payment confirmation are all one `findOneAndUpdate` with the expected state in the filter.
- **Random six-digit order numbers with a unique index.** A clash redraws. The number is friendly to read out on the phone, and the last six characters of the id are stored as `idTail` so admin search is an indexed lookup.
- **Counters in the database, not memory.** Login attempts are documents with a TTL index, so they work across several API instances and clean themselves up.
- **Secrets encrypted at rest.** The 2FA secret and saved integration keys use AES-256-GCM with a key that is separate from the JWT secret.
- **Audit and history are separate.** `history` on an order records stages and who moved them. `edits` records readable change lines such as `Total ৳1,200 → ৳1,350`. `AuditLog` records security events, including refusals.
- **Indexes lead with the filter.** Examples: `(categoryIds, status, createdAt)` and `(featured, status, createdAt)` on products, and every list sort ends in `_id`, so a page boundary never repeats or skips a row.
