# Stockroom warehouse stock

Connects a workspace to a Stockroom warehouse (Ecommerce Settings → Stockroom,
or `stockroom.*` in the public API). Code: `packages/business/src/stockroom/`.

## Stock in

Every 5 minutes, and on `stockroom.sync`, `GET {apiUrl}/stock` is read page by
page. A failed page, an empty answer or one under half the last size changes
nothing and records `syncError`.

- One Stockroom product is one product with Color / Size variants, matched by
  SKU. New ones are **drafts**; a variant with price 0 is off. Name, price,
  images and status are never overwritten afterwards.
- A Stockroom product with nothing to sell is not brought in. One that sells out
  later is kept (its price, pictures and CF codes with it) but listed only under
  `stockStatus=soldOut`.
- `products.adjustStock` keeps a per-variant `adjustment` that every sync adds to
  the Stockroom count. Stockroom is not told: recording the same units there too
  counts them twice.
- A mirrored product with no price is ordered only with an agreed unit price.
- The product SKU is Stockroom's `parentSku`, else the leading parts its
  variant SKUs share (two or more, and only if no other product gets the same).
  It is left empty otherwise, and never overwritten once set.
- Variants of a mirrored product are not rebuilt by the edit form, and their
  SKUs are locked. CF codes are the shop's: sync never touches them.
- A colour or size added later arrives **off**, with its stock.
- A product deleted in ChatbotX is not imported again until Stockroom is
  disconnected and connected. Disconnecting keeps products, and reconnecting
  updates the same ones.
- A product no longer in Stockroom goes to zero stock.
- Renaming a colour or size breaks its SKU link: that variant shows sold out.
- A variant's stock is Stockroom `available` minus the units in `pending` and
  `accepted` orders (and orders sent while the sync ran). Orders take stock from
  the variant when they are placed.
- With `postEnabled` off, Stockroom never hears of a sale, so `shipped` and
  `concluded` units stay subtracted for good. Taking the same units off in
  Stockroom by hand counts them twice.

## Statuses

| Shown    | Order status           |
|----------|------------------------|
| Ready    | (stock not in orders)  |
| Reserved | `pending`              |
| Ordered  | `accepted`             |
| Sent     | `shipped`, `concluded` |

Unpaid `bankTransfer` orders still `pending` after the reservation time (24 h by
default) are cancelled in connected workspaces.

**Record the sale in Stockroom before marking an order Sent**, or the next sync
counts the item as on hand again. Other channels selling from Stockroom do not
see ChatbotX reservations.

## Orders out (off by default)

With `postEnabled`, each order state is sent to Stockroom. Stockroom does not
accept this yet; this is what it needs to implement.

```
POST {apiUrl}/orders
Authorization: Bearer <api key>
Idempotency-Key: chatbotx-<orderId>-<status>
Content-Type: application/json

{"source":"chatbotx","orderId":"…","orderNumber":7,"status":"accepted",
 "items":[{"sku":"A-RED-M","quantity":1}]}
```

- Any 2xx means applied. Anything else is retried (10 attempts, exponential).
- The same key must be applied once.
- `status`: `pending`, `accepted`, `shipped`, `concluded`, `cancelled`. Retries
  can arrive out of order, so ignore a state older than the one already applied.
