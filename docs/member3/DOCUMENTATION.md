# DineDash — Member 3 Documentation (Cart & Order)

Service-Oriented Computing (CS425) — individual contribution.
Services: **cart-service** and **order-service**, each with its own MongoDB database.

---

## 1. Overview

| Service | Port (local) | Database | Responsibility |
|---|---|---|---|
| `cart-service` | 3003 | `CartDB` (its own MongoDB database) | Holds one cart per customer: add an item, change a quantity, remove an item, clear the cart. Recomputes the line totals and the cart total on every change. |
| `order-service` | 3004 | `OrdersDB` (its own MongoDB database) | Turns a cart into an order, keeps the order status, serves the customer's order list and a receipt, and pushes status changes to the browser over WebSockets. |

Both services are NestJS applications. Neither reads the other's database: `order-service` asks
`menu-service` for current prices, and `cart-service` only stores what it is given.

---

## 2. Architecture

```
                       +------------------------------+
                       |  Next.js frontend            |
                       |  (CSR / SSR / SSG / ISR)     |
                       +---------------+--------------+
                                       | HTTPS
                       +---------------v--------------+
                       |  API Gateway (Express +      |
                       |  http-proxy-middleware)      |
                       +--+--------+--------+--------++
          /api/cart       |        |        |         |  /socket.io
        +-----------------+        |        |         +------------------+
        v                          v        v                            v
+---------------+        +------------------+      +----------------------+
| cart-service  |        |  order-service   |      |  Socket.IO gateway   |
|  (NestJS)     |        |  (NestJS)        |      |  (order-service)     |
+-------+-------+        +----+--------+----+      +----------------------+
        |                     |        |
        v                     v        v
   +---------+          +---------+  +--------------+
   | CartDB  |          |OrdersDB |  | menu-service |  prices, availability
   +---------+          +---------+  +--------------+
                             |
                             +----> auth-service       JWT verification
                             +----> delivery-service   delivery record
                             +----> review-service     order.completed webhook
                             +----> promotion-service  coupon redemption
```

Every service has its own database; the only shared things are the JWT secret and the service-to-service key.

---

## 3. API endpoints

All paths below are gateway paths. The gateway strips `/api` before forwarding, so `cart-service` receives
`/cart/...` and `order-service` receives `/orders/...`.

### 3.1 Cart Service — `/api/cart`

| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET | `/api/cart/:userId` | Read the cart of one user | JWT, subject must equal `:userId` |
| POST | `/api/cart/:userId/items` | Add an item or increase its quantity | JWT, subject must equal `:userId` |
| PATCH | `/api/cart/:userId/items/:menuItemId` | Set the quantity of one item | JWT, subject must equal `:userId` |
| DELETE | `/api/cart/:userId/items/:menuItemId` | Remove one item | JWT, subject must equal `:userId` |
| DELETE | `/api/cart/:userId` | Clear the cart | JWT, subject must equal `:userId` |

**POST /api/cart/:userId/items** — request:

```json
{ "menuItemId": "6b26c2d9ae7b8125100ecba2", "quantity": 2 }
```

Response `201`:

```json
{
  "userId": "6b26b53ac0ef80bac5e5879e",
  "items": [
    {
      "menuItemId": "6b26c2d9ae7b8125100ecba2",
      "restaurantId": "6b26c11fae7b8125100ecb91",
      "name": "Margherita Pizza",
      "quantity": 2,
      "unitPrice": 120,
      "totalPrice": 240
    }
  ],
  "totalPrice": 240
}
```

**PATCH /api/cart/:userId/items/:menuItemId** — request `{ "quantity": 3 }`; the response is the whole cart
with the recomputed totals.

**Errors:** `400` when the body fails validation (missing `menuItemId`, quantity below 1) or when
`:menuItemId` is not a valid MongoDB ObjectId; `401` when the token is missing; `403` when the token subject
is not the cart owner.

### 3.2 Order Service — `/api/orders`

| Method | Path | Purpose | Auth |
|---|---|---|---|
| POST | `/api/orders` | Create an order from the cart | JWT (customer id taken from the token) |
| GET | `/api/orders/user/:userId` | The signed-in customer's orders | JWT |
| GET | `/api/orders/:orderId` | One order | JWT |
| PATCH | `/api/orders/:orderId/status` | Change the order status | JWT + admin role |
| PATCH | `/api/orders/:orderId/delivery-status` | Delivery service callback | Service key |
| PATCH | `/api/orders/:orderId/cancel` | Cancel an order | JWT, owner or admin |

**POST /api/orders** — request:

```json
{
  "items": [{ "menuItemId": "6b26c2d9ae7b8125100ecba2", "quantity": 2 }],
  "deliveryAddress": "12 Nile Street, Giza",
  "customerName": "Demo Customer",
  "customerPhone": "01000000000",
  "couponCode": "WELCOME10"
}
```

Response `201`:

```json
{
  "_id": "6b28b540d6d4155ea330049d",
  "userId": "6b26b53ac0ef80bac5e5879e",
  "restaurantId": "6b26c11fae7b8125100ecb91",
  "items": [{ "menuItemId": "6b26c2d9ae7b8125100ecba2", "quantity": 2, "unitPrice": 120, "name": "Margherita Pizza" }],
  "subtotal": 240,
  "discountAmount": 24,
  "couponCode": "WELCOME10",
  "deliveryFee": 15,
  "totalPrice": 231,
  "status": "pending",
  "deliveryAddress": "12 Nile Street, Giza",
  "createdAt": "2026-12-24T00:00:00.000Z"
}
```

The server never trusts a price sent by the client: it fetches the current menu price for every
`menuItemId`, computes the subtotal itself, then validates the coupon against `promotion-service`.

**PATCH /api/orders/:orderId/status** — request `{ "status": "completed" }`. The service saves the status and
emits it to the tracking room (Section 5).

---

## 4. Database schemas

### `CartDB` — collection `carts`

| Field | Type | Notes |
|---|---|---|
| `_id` | ObjectId | |
| `userId` | string | unique, one cart per customer |
| `items[].menuItemId` | string | |
| `items[].restaurantId` | string | |
| `items[].name` | string | copied at add time |
| `items[].quantity` | number | minimum 1 |
| `items[].unitPrice` | number | |
| `items[].totalPrice` | number | `quantity x unitPrice` |
| `totalPrice` | number | sum of the line totals |
| `createdAt` / `updatedAt` | Date | timestamps enabled |

### `OrdersDB` — collection `orders`

| Field | Type | Notes |
|---|---|---|
| `_id` | ObjectId | |
| `userId` | string | indexed |
| `restaurantId` | string | indexed |
| `items[]` | array | `menuItemId`, `quantity`, `unitPrice`, `name` |
| `subtotal` | number | computed by the service |
| `discountAmount` | number | 0 when no coupon |
| `couponCode` | string | optional |
| `deliveryFee` | number | optional |
| `totalPrice` | number | `subtotal - discount + deliveryFee` |
| `status` | enum | `pending`, `confirmed`, `preparing`, `out_for_delivery`, `completed`, `cancelled` |
| `deliveryAddress` | string | required |
| `customerName`, `customerPhone` | string | optional |
| `deliveryId`, `deliveryStatus`, `driverId` | string | written by `delivery-service` |
| `createdAt` / `updatedAt` | Date | timestamps enabled |

---

## 5. Real-time feature — WebSockets (Socket.IO)

`order-service` exposes a Socket.IO gateway in `src/order/order.gateway.ts`. This is the real-time method
assigned to Member 3; the other members use short polling, long polling, SSE and webhooks.

**Why WebSockets:** the order status is changed by a different actor (the restaurant admin, or the delivery
service), not by the customer's own action. The tracking page therefore has to learn about a change it did
not make. One socket stays open and delivers the change in the same second; polling cannot do that without
either lag or a request every second.

**Event flow:**

| Step | What happens |
|---|---|
| 1 | The tracking page opens the socket with `io(gatewayUrl, { transports: ['websocket', 'polling'] })`. |
| 2 | The client emits `joinOrderRoom` with the order id. The gateway joins the socket to the room `order_<orderId>` and answers `joinedOrderRoom`. |
| 3 | An admin calls `PATCH /api/orders/:orderId/status`. |
| 4 | `order-service` saves the new status, then `sendOrderUpdate` emits `orderStatusUpdated` to `order_<orderId>`. |
| 5 | Only the sockets in that room receive the new order, so the tracking page re-renders without a refresh. |

**How to test it:** open `/order-tracking/<orderId>` in one tab and the DevTools Network tab filtered on `WS`,
then change the status with `PATCH /api/orders/<orderId>/status` from Postman. The page updates with no
reload, and the `orderStatusUpdated` frame appears in the socket frames panel.

---

## 6. Next.js pages and rendering methods

Verified in the current frontend source; the line that decides the method is named for each page.

| Route | Method | Decided by | Reason |
|---|---|---|---|
| `/cart` | CSR | `'use client'` in `app/cart/page.tsx` | Quantity buttons, remove and clear are interactive and depend on the signed-in user, who is only known in the browser. |
| `/orders` | CSR | `'use client'` in `app/orders/page.tsx` | Checkout form plus the customer's own order list; both are per-user and interactive. |
| `/order-tracking/[id]` | CSR | `'use client'` in `app/order-tracking/[id]/page.tsx` | The page is driven by the socket connection, which only exists in the browser. |
| `/receipt/[id]` | SSR | `export const dynamic = 'force-dynamic'` in `app/receipt/[id]/page.tsx` | A receipt must be rendered per request from live data, never cached. |
| `/how-ordering-works` | SSG | `export const dynamic = 'force-static'` in `app/how-ordering-works/page.tsx` | Fixed explanatory content, built once. |
| `/order-now` | ISR | `export const revalidate = 60` in `app/order-now/page.tsx` | Restaurant and menu data change occasionally; a 60-second revalidation keeps it fresh without a request per visitor. |

All four methods are covered by this member's pages: CSR, SSR, SSG and ISR.

---

## 7. NestJS building blocks

| Block | Where it is used |
|---|---|
| **Controller** | `services/cart-service/src/cart/cart.controller.ts`; `services/order-service/src/order/order.controller.ts` |
| **Service** | `services/cart-service/src/cart/cart.service.ts`; `services/order-service/src/order/order.service.ts` |
| **Module** | `services/cart-service/src/cart/cart.module.ts`; `services/order-service/src/order/order.module.ts`, both registered in their `app.module.ts` |
| **DTO** | `cart-service/src/cart/dto/add-to-cart.dto.ts`, `update-cart.dto.ts`, `cart-response.dto.ts`; `order-service/src/order/dto/create-order.dto.ts`, `update-order-status.dto.ts`, `update-delivery-status.dto.ts` |
| **Guard** | `cart-service/src/common/jwt-auth.guard.ts`, applied at class level on `CartController`; `order-service/src/common/jwt-auth.guard.ts` and `service-key.guard.ts`, the second protecting the delivery callback |
| **Pipe** | `ValidationPipe` registered globally in both `main.ts`; `cart-service/src/common/parse-object-id.pipe.ts` on `:menuItemId`; `order-service/src/common/parse-object-id.pipe.ts` on `:orderId` |
| **Interceptor** | `cart-service/src/common/logging.interceptor.ts` and `order-service/src/common/logging.interceptor.ts`, registered with `app.useGlobalInterceptors(new LoggingInterceptor())` in each `main.ts` |

---

## 8. Integration with teammates' services

| Direction | Service | What it does |
|---|---|---|
| `order-service` to `menu-service` | teammate | Fetches the current price and availability of every `menuItemId` before the order is priced. |
| `order-service` to `promotion-service` | teammate | Validates the coupon with the user's own bearer token, then emits `order.created` so the redemption is recorded; `order.cancelled` rolls it back. |
| `order-service` to `delivery-service` | teammate | Creates the delivery record and accepts the signed delivery-status callback on `PATCH /api/orders/:orderId/delivery-status`. |
| `order-service` to `review-service` | teammate | Emits the signed `order.completed` webhook that lets a customer review a delivered order. |
| `auth-service` | shared | Issues the JWT both services verify. |
| `api-gateway` | shared | Routes `/api/cart`, `/api/orders` and the `/socket.io` upgrade to the two services. |

Service-to-service calls carry a signed service token, and every webhook is signed with the shared
`WEBHOOK_SECRET`.

---

## 9. Deployment

Platform: **Render** (Docker web services) for the frontend and every service, **MongoDB Atlas** for the
databases.

| Component | Online URL |
|---|---|
| Frontend | https://dinedash-frontend-1vt0.onrender.com |
| API Gateway | https://dinedash-pwz4.onrender.com |
| Cart Service | reached through the gateway: `https://dinedash-pwz4.onrender.com/api/cart/...` |
| Order Service | reached through the gateway: `https://dinedash-pwz4.onrender.com/api/orders/...` |
| Socket.IO | `wss://dinedash-pwz4.onrender.com/socket.io` |

The direct Render URL of each service is held in the gateway's environment variables
(`CART_SERVICE_URL`, `ORDER_SERVICE_URL`), so the gateway can be pointed at a different instance without a
code change.

**Environment variable names** (names only, no values):

| Service | Variables |
|---|---|
| cart-service | `MONGO_URI`, `JWT_SECRET`, `PORT` |
| order-service | `MONGO_URI`, `JWT_SECRET`, `SERVICE_API_KEY`, `WEBHOOK_SECRET`, `MENU_SERVICE_URL`, `DELIVERY_SERVICE_URL`, `PROMOTION_SERVICE_URL`, `REVIEW_SERVICE_WEBHOOK_URL`, `PROMOTION_SERVICE_WEBHOOK_URL`, `PORT` |

**Note on the free plan:** a Render free instance sleeps after a period of inactivity, so the first request
after a pause can take 20-30 seconds, or briefly return 502 while the container starts. Opening the frontend
a few minutes before a demonstration avoids this.

---

## 10. How to run and test locally

1. Start MongoDB, then `auth-service` and `api-gateway`.
2. Start `menu-service`, then `cart-service` and `order-service` (ports 3003 and 3004).
3. Start the frontend (`npm run dev` in `frontend`).
4. Register or sign in, and keep the JWT.
5. Cart: add an item, change its quantity, remove it, clear the cart. Check the `carts` collection after each step.
6. Order: create an order with valid menu ids, then with an unavailable item, then with items from two
   restaurants. The last two must be rejected with a clear message.
7. Change the order status and confirm the tracking page updates without a refresh (Section 5).
8. Confirm the delivery record is created and the delivery-status callback moves the order on.
9. Confirm the signed `order.completed` webhook reaches `review-service`.
10. Run the unit tests: `npm test` in each service (below).

### Automated tests

`npm test` in `cart-service` and `order-service` runs the Jest suites as ES modules: NestJS 12 ships ESM
only, so `jest.config.ts` sets `extensionsToTreatAsEsm` and ts-jest `useESM`.

| Service | Suites | Tests |
|---|---|---|
| cart-service | 3 | 5 |
| order-service | 4 | 9 |

### Screenshots

The screenshots of the running system are in `docs/screenshots/`: the cart, the order list, the order
tracking page, a receipt, and the Socket.IO frames panel showing a live `orderStatusUpdated` frame.

A second, full-resolution set taken against the deployed site on 24 December 2026 is in
`docs/screenshots/2026-12-24/`: cart, orders, reservations, live tables (long polling), table
availability (ISR), restaurants, promotions, my reviews and delivery tracking.
