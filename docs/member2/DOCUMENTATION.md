# DineDash - Member 2 Documentation

**Student:** Shams Mokhtar
**Part:** Member 2 - Reservation Management
**Microservices:** `reservation-service` (port 3006), `table-service` (port 3007)
**Databases:** `reservations_db`, `tables_db` (two separate MongoDB databases)
**Real-time feature:** Long polling (live table availability)
**Frontend:** Next.js App Router with CSR, SSR, SSG and ISR
**Deployment:** Render

> This document follows the ten sections the CS425 project description requires, in the same
> order, so each requirement can be checked off one by one.

---

## 1. Overview of my microservices

| Service | Port | Database | Purpose |
| --- | --- | --- | --- |
| `reservation-service` | 3006 | `reservations_db` | Table bookings: who booked, for which restaurant, which date and time, how many people, which table, and whether the booking is `pending`, `confirmed`, `seated` or `cancelled`. It is also the service that decides whether a booking is allowed at all. |
| `table-service` | 3007 | `tables_db` | The physical tables of each restaurant: number, capacity, location (indoor / outdoor / window / rooftop) and whether each one is `free`, `reserved` or `occupied`. This service also runs the **long-polling** endpoint that powers the live availability page. |

Each service is a separate NestJS application with its own `main.ts`, its own MongoDB database and
its own port. No service reads another service's database: everything crosses service boundaries
over HTTP, which is what makes it a service-oriented system rather than one application split into
folders.

### What the reservation service does when a booking arrives

1. Validate the body with `CreateReservationDto` (name length, phone shape, party size 1-30, date
   format `YYYY-MM-DD`, time format `HH:mm`).
2. Ask `restaurant-service` (Member 1) whether the restaurant exists. A "not found" answer rejects
   the booking with `400`.
3. If the customer sent an optional pre-order, ask `order-service` (Member 3) whether that order
   exists.
4. Ask `table-service` (mine) to **hold** the chosen table for that date and time. The hold is the
   step that makes double-booking impossible: the table service refuses a second hold on the same
   slot.
5. Save the reservation with status `pending` and return `201`.

Cancelling (`PATCH /reservations/:id/status` with `cancelled`) or deleting a reservation releases
the table again, so it becomes bookable for the next customer.

---

## 2. Architecture diagram

```
                         ┌──────────────────────────┐
                         │   Next.js frontend       │
                         │   (CSR/SSR/SSG/ISR)      │
                         └────────────┬─────────────┘
                                      │ HTTP
        ┌─────────────────────────────┼──────────────────────────────┐
        │                             │                              │
┌───────▼───────────┐        ┌────────▼──────────┐         ┌─────────▼─────────┐
│ reservation       │        │ table             │         │ restaurant        │
│ -service   :3006  │        │ -service  :3007   │         │ -service   :3001  │
│ (mine)            │        │ (mine)            │         │ (Member 1)        │
└───────┬───────────┘        └────────┬──────────┘         └───────────────────┘
        │  hold / release             │
        └────────────────────────────►│
        │                             │
 ┌──────▼───────────┐        ┌────────▼──────────┐
 │ reservations_db  │        │ tables_db         │
 └──────────────────┘        └───────────────────┘
        │
        │  restaurant exists?          ┌───────────────────┐
        └─────────────────────────────►│ restaurant-service│  (Member 1)
        │                             └───────────────────┘
        │  optional pre-order?         ┌───────────────────┐
        └─────────────────────────────►│ order-service     │  (Member 3)
                                      └───────────────────┘
```

The browser never talks to a service directly: every call goes to the shared **API Gateway**, which
forwards `/api/reservations` to my reservation service and `/api/tables` to my table service.

**Integration arrows that matter in my part**

- `reservation-service` → `restaurant-service`: confirm the restaurant exists before a booking is
  accepted.
- `reservation-service` → `order-service`: confirm an optional pre-order.
- `reservation-service` → `table-service`: hold the table on booking, release it on cancellation.
- `table-service` → frontend: the long-polling endpoint `GET /tables/updates`.

Section 8 describes these integrations in full.

---

## 3. API endpoints

### reservation-service (port 3006)

Every endpoint is guarded: it needs `Authorization: Bearer <token>`.

| Method | Path | Roles | Purpose |
| --- | --- | --- | --- |
| POST | `/reservations` | admin, customer | Create a reservation |
| GET | `/reservations` | admin, customer | List. Filters: `restaurantId`, `status`, `date`, `limit`, `page` |
| GET | `/reservations/:id` | admin, customer | One reservation |
| PATCH | `/reservations/:id/status` | admin, customer | Confirm, seat or cancel |
| DELETE | `/reservations/:id` | admin | Delete |
| GET | `/health` | public | Health check |

**Create request**

```json
POST /reservations
{
  "restaurantId": "6b206f188b47450d5b883443",
  "customerName": "Nour Hassan",
  "customerPhone": "01099887766",
  "partySize": 4,
  "date": "2026-12-24",
  "time": "20:30",
  "tableId": "6b206f1a8b47450d5b883499"
}
```

**Create response (201)**

```json
{
  "_id": "6b207a2c8b47450d5b8834aa",
  "restaurantId": "6b206f188b47450d5b883443",
  "customerName": "Nour Hassan",
  "customerPhone": "01099887766",
  "partySize": 4,
  "date": "2026-12-24",
  "time": "20:30",
  "status": "pending",
  "tableId": "6b206f1a8b47450d5b883499",
  "orderId": null,
  "note": null,
  "createdAt": "2026-12-20T18:31:07.000Z",
  "updatedAt": "2026-12-20T18:31:07.000Z"
}
```

**Cancel a booking**

```json
PATCH /reservations/6b207a2c8b47450d5b8834aa/status
{ "status": "cancelled", "note": "Customer changed plans" }
```

Errors that matter:

- `400` restaurant does not exist / pre-order does not exist.
- `409` that table is already booked for this date and time.

### table-service (port 3007)

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/tables` | public | List tables. Filters: `restaurantId`, `status`, `minCapacity`, `limit` |
| GET | `/tables/updates` | public | **Long polling** - held open until a table changes |
| GET | `/tables/:id` | public | One table |
| POST | `/tables` | admin | Create a table |
| PATCH | `/tables/:id` | admin | Update a table |
| POST | `/tables/:id/hold` | admin, customer | Mark the table reserved for a reservation |
| POST | `/tables/:id/release` | admin, customer | Free the table again |
| DELETE | `/tables/:id` | admin | Delete a free table |
| GET | `/health` | public | Health check |

**Create request**

```json
POST /tables
{
  "restaurantId": "6b206f188b47450d5b883443",
  "tableNumber": 4,
  "capacity": 4,
  "location": "window"
}
```

**Long-polling response (a change happened)**

```json
{
  "changed": true,
  "version": 1766252001123,
  "count": 3,
  "tables": [
    { "_id": "…", "tableNumber": 1, "capacity": 4, "location": "indoor", "status": "free", "version": 1766252001123 },
    { "_id": "…", "tableNumber": 2, "capacity": 2, "location": "window", "status": "reserved", "version": 1766252001123 },
    { "_id": "…", "tableNumber": 4, "capacity": 4, "location": "rooftop", "status": "free", "version": 1766252001123 }
  ],
  "waitedMs": 4200
}
```

**Long-polling response (nothing changed before the timeout)**

```json
{ "changed": false, "version": 1766252001123, "count": 0, "tables": [], "waitedMs": 25000 }
```

---

## 4. Database schemas

### `reservations_db.reservations`

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | ObjectId | |
| `restaurantId` | string | indexed |
| `customerName` | string | 2-80 characters |
| `customerPhone` | string | must look like a phone number |
| `partySize` | number | 1-30 |
| `date` | string | `YYYY-MM-DD`, indexed, so it sorts and compares cleanly |
| `time` | string | `HH:mm`, 24-hour |
| `status` | string | `pending` \| `confirmed` \| `seated` \| `cancelled`, indexed |
| `tableId` | string \| null | the table this booking holds |
| `orderId` | string \| null | optional pre-order from Member 3 |
| `note` | string \| null | free text |
| `createdAt` / `updatedAt` | Date | timestamps |

Index: `{ tableId: 1, date: 1, time: 1 }` - one table cannot hold two active bookings for the same
slot.

### `tables_db.tables`

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | ObjectId | |
| `restaurantId` | string | indexed |
| `tableNumber` | number | unique inside one restaurant |
| `capacity` | number | 1-20 seats |
| `location` | string | `indoor` \| `outdoor` \| `window` \| `rooftop` |
| `status` | string | `free` \| `reserved` \| `occupied`, indexed |
| `currentReservationId` | string \| null | set while a booking holds the table |
| `version` | number | bumped on every change; the long-polling endpoint compares it |
| `createdAt` / `updatedAt` | Date | timestamps |

Index: `{ restaurantId: 1, tableNumber: 1 }` unique.

---

## 5. The real-time feature: long polling

**Method:** long polling (`GET /tables/updates`). The other four lab methods are taken by my
teammates - Member 1 uses short polling, Member 3 uses WebSockets, Member 4 uses SSE and Member 5
uses webhooks - so each of the five methods appears exactly once in the team, which is what the
project requires.

**Why long polling here.** A table's status changes only when somebody books, cancels, seats or
frees it, and the page must show that within a second or two. Short polling would either be slow
(a long interval) or wasteful (an interval of a second means 60 empty requests per minute per open
tab). WebSockets and SSE would need a permanently open connection and a second server-side
mechanism on top of the gateway. Long polling gives near-instant updates over plain HTTP: the
request is opened, and the server answers it the moment something actually changes.

**Event flow.**

1. The browser sends the version it already has: `GET /tables/updates?restaurantId=<id>&since=<version>&timeout=25`.
2. If the server's current version is newer, it answers immediately.
3. If not, the request is **held open** (25 seconds by default, never more than 30) until some
   table changes.
4. Any write - create, update, hold, release, delete - publishes an event through
   `TableEventsService` (an RxJS `Subject`). Every held request wakes up, reads the new state and
   answers.
5. If the timeout passes with no change, the server answers `changed: false` and the browser asks
   again immediately. That is what makes it *long* polling instead of plain polling: the request
   is not answered until something happens.

The browser side is `frontend/app/tables/page.tsx`. It keeps one request open at a time, counts how
many live updates it has received, and displays the counter and the last-change time, so the demo
proves the page updated itself with no refresh.

**How to test it.**

1. Open `http://localhost:3000/tables` and choose a restaurant. The page shows
   `Waiting for a change…` and a `version` number: the request is open on the server.
2. Open `http://localhost:3000/reservations` in a second tab and book a table at the same
   restaurant.
3. Go back to the first tab **without refreshing it**. The booked table has changed to `reserved`,
   the live-update counter has gone up by one, and `last change` shows the current time.

The same thing can be shown with `curl`, which proves the request really is held:

```bash
time curl -s "http://localhost:3007/tables/updates?since=0&timeout=25"
```

The call returns after roughly 25 seconds with `"changed": false` and `"waitedMs": 25xxx` when
nothing happened, and returns immediately with `"changed": true` if a table changes while it is
open.

---

## 6. Next.js pages and the rendering method of each

| Page | File | Method | Why |
| --- | --- | --- | --- |
| `/how-reservations-work` | `app/how-reservations-work/page.tsx` | **SSG** | Pure static content that never changes at runtime. `export const dynamic = 'force-static'` builds it once at build time and serves the same HTML to everyone. |
| `/availability` | `app/availability/page.tsx` | **ISR** | `export const revalidate = 30`. Table availability changes during the evening, so a page built once would go stale, but rebuilding on every request would be wasteful. It is served from cache and rebuilt in the background at most every 30 seconds, and it prints the time it was rendered so the rebuild can be seen. |
| `/tables/[id]` | `app/tables/[id]/page.tsx` | **SSR** | `export const dynamic = 'force-dynamic'`. One table's status can change at any moment, so the page is rendered on the server for every request and never cached. |
| `/tables` | `app/tables/page.tsx` | **CSR** | `'use client'`. The live page: everything runs in the browser, which keeps itself up to date with long polling. A server-rendered page could not hold the request open. |
| `/reservations` | `app/reservations/page.tsx` | **CSR** | `'use client'`. The booking form depends on what the customer types and on live table availability, so it belongs in the browser. |

`npm run build` in `frontend/` prints the legend for each route (`○ static`, `ƒ dynamic`,
`○ static + revalidate`), and the deployed site confirms it through cache headers:

| Route | `cache-control` observed | Rendering |
| --- | --- | --- |
| `/how-reservations-work` | `s-maxage=31536000` + `x-nextjs-cache: HIT` | SSG |
| `/availability` | `s-maxage=30, stale-while-revalidate` | ISR |
| `/tables/[id]` | `private, no-cache, no-store` | SSR |
| `/tables`, `/reservations` | client component, data fetched after load | CSR |

---

## 7. The NestJS building blocks

| Block | Where |
| --- | --- |
| **Controller** | `TablesController`, `ReservationsController`, `HealthController` |
| **Service** | `TablesService`, `TableEventsService`, `ReservationsService` |
| **Module** | `AppModule`, `TablesModule`, `ReservationsModule` |
| **Pipes** | `ParseObjectIdPipe` (custom, rejects a bad ObjectId with `400`), plus the global `ValidationPipe` in `main.ts` |
| **Interceptor** | `LoggingInterceptor` - logs method, URL and duration of every request |
| **DTO** | `CreateTableDto`, `UpdateTableDto`, `QueryTablesDto`, `UpdatesQueryDto`, `HoldTableDto`, `CreateReservationDto`, `QueryReservationsDto`, `UpdateReservationStatusDto` |
| **Guard** | `JwtAuthGuard` (verifies the JWT with `JWT_SECRET`), `RolesGuard` + `@Roles('admin')` |

File locations:

```
services/table-service/src/
  main.ts                              global ValidationPipe + LoggingInterceptor
  tables/tables.controller.ts          controller
  tables/tables.service.ts             service
  tables/table-events.service.ts       service (RxJS Subject behind long polling)
  tables/tables.module.ts              module
  tables/dto/*.dto.ts                  DTOs
  common/jwt-auth.guard.ts             guard
  common/roles.guard.ts                guard
  common/parse-object-id.pipe.ts       pipe
  common/logging.interceptor.ts        interceptor

services/reservation-service/src/
  reservations/reservations.controller.ts
  reservations/reservations.service.ts
  reservations/reservations.module.ts
  reservations/dto/*.dto.ts
  clients/table-service.client.ts      HTTP client used for hold / release
  clients/restaurant-service.client.ts HTTP client used for the existence check
  clients/order-service.client.ts      HTTP client used for the optional pre-order
```

The DTOs are the reason a bad request never reaches the database: the global `ValidationPipe` runs
`class-validator` on every body and query, rejects unknown fields (`forbidNonWhitelisted`), and
converts query strings to numbers.

---

## 8. Integration with a teammate's service

My reservation service cannot work alone: a booking is only meaningful if the restaurant exists and
the table can be held. Both of those live in other services, so the reservation service calls them
over HTTP and decides what to do with each answer.

### 8.1 With Member 1 - `restaurant-service` (port 3001)

**What it is for:** a customer must not be able to book a table at a restaurant that does not exist.

**Where:** `services/reservation-service/src/clients/restaurant-service.client.ts`, called from
`ReservationsService.create()` before anything is saved.

**Contract:** `GET {RESTAURANT_SERVICE_URL}/restaurants/:id`

- `200` → the restaurant exists, the booking continues.
- `404` → the reservation service answers `400` with
  `{"message":"Restaurant does not exist","statusCode":400}` and nothing is written.
- The service is unreachable → the booking is still accepted, deliberately. This keeps my part
  demonstrable on its own, and it means a slow restaurant service cannot block a paying customer.
  A restaurant that actively answers "not found" is a different thing from one that does not
  answer at all, and only the first one is treated as a rejection.

**How to prove it:** with everything running, book with a valid `restaurantId` → `201`. Then book
with `"restaurantId": "000000000000000000000000"` → `400 Restaurant does not exist`, and no
document is created in `reservations_db`.

### 8.2 With Member 3 - `order-service` (port 3004)

**What it is for:** a customer can attach an existing order as a pre-order to the reservation, so
the kitchen already knows what to make when they arrive.

**Where:** `services/reservation-service/src/clients/order-service.client.ts`.

**Contract:** `GET {ORDER_SERVICE_URL}/orders/:id`. A `200` stores the id in `orderId`; a `404`
rejects the booking with `400 Order does not exist`.

### 8.3 With myself - `table-service` (port 3007)

The reservation service holds the table through the table service, using a long-lived admin token
in `SERVICE_TOKEN`:

- `POST /tables/:id/hold` with the reservation id → the table becomes `reserved` and
  `currentReservationId` is set. A second hold on the same table, date and time is refused, which
  is what makes double-booking impossible.
- `POST /tables/:id/release` on cancel or delete → the table becomes `free` again.
- If `SERVICE_TOKEN` is missing or expired the booking fails with a clear message telling the
  operator to set it, rather than silently creating a reservation with no table.

### 8.4 The other direction - `table-service` feeding the frontend

The table service is not only a consumer of calls: its long-polling endpoint
`GET /tables/updates` is what the live page in the Next.js frontend depends on. This is the
integration that the demo shows most clearly, because a booking made in one tab changes the table
list in another tab with no refresh.

---

## 9. Deployment

**Platform:** Render, free plan, one Docker web service per application. Each service folder
contains its own `Dockerfile`.

| What | Online URL |
| --- | --- |
| Frontend (Next.js) | https://dinedash-frontend-1vt0.onrender.com |
| API Gateway | https://dinedash-pwz4.onrender.com |
| `reservation-service` (public endpoint) | https://dinedash-pwz4.onrender.com/api/reservations |
| `table-service` (public endpoint) | https://dinedash-pwz4.onrender.com/api/tables |
| `table-service` long polling | https://dinedash-pwz4.onrender.com/api/tables/updates?since=0&timeout=25 |

Both of my services run as their own Render web service. They are not exposed directly to the
public: the API Gateway is the single entry point for the whole team, which is the architecture the
project asks for, so the public online URL of each service is its gateway path above. The gateway
proxies `/api/reservations` to the reservation service and `/api/tables` to the table service.

**Databases:** MongoDB Atlas, one database per service - `reservations_db` and `tables_db`. Each
service connects with its own connection string; neither can see the other's data.

**Environment variable names** (names only, no secrets):

| `reservation-service` | `table-service` | Frontend |
| --- | --- | --- |
| `PORT` | `PORT` | `NEXT_PUBLIC_API_URL` |
| `MONGODB_URI` | `MONGODB_URI` | `API_URL` |
| `JWT_SECRET` | `JWT_SECRET` | `NEXT_PUBLIC_API_ORIGIN` |
| `RESTAURANT_SERVICE_URL` | | |
| `TABLE_SERVICE_URL` | | |
| `ORDER_SERVICE_URL` | | |
| `SERVICE_TOKEN` | | |

`JWT_SECRET` must be identical in every service, because the token is signed by the shared
Authentication Service and verified by each service independently.

**Free-plan behaviour:** a Render free instance sleeps after a period of inactivity, so the first
request after a pause can take 20-30 seconds or briefly return `502`. Open the frontend and the
services a few minutes before the discussion.

---

## 10. How to run and test locally

### 10.1 Requirements

- Node.js 20 or later (`node -v`)
- MongoDB running on `localhost:27017` - check with `Get-Service MongoDB`; the status must say
  `Running`
- PowerShell on Windows
- The project extracted to a **short path** without spaces or brackets, for example
  `E:\DineDash`. Long paths break `npm install` on Windows and the errors look unrelated.

### 10.2 Steps

All commands run in the project root (the folder that contains `install-all.bat`).

```powershell
# 1. create all 13 .env files with one shared JWT_SECRET
node setup-local.js

# 2. install dependencies for every app (a few minutes)
.\install-all.bat

# 3. start all 13 apps, each in its own window; leave the windows open
powershell -ExecutionPolicy Bypass -File .\start-all.ps1

# 4. sample data: 4 restaurants with 16 menu items, then 24 tables
node seed-restaurants.js
node seed-tables.js

# 5. give the reservation service its admin token, then restart that one window
node fix-service-token.js
```

After step 5, close the Reservation window and start it again:

```powershell
cd services\reservation-service
npm run start:dev
```

Open **http://localhost:3000**, register a customer account, and use the site.

Checkpoints: `13 written, 0 kept.` → `All dependencies installed.` → every service window shows
`Nest application successfully started` → `Done: 4 restaurants and 16 menu items added.` →
`Done: 24 created, 0 skipped, 0 failed.` → `Reservation Service listening on http://localhost:3006`.

### 10.3 Screenshots of the working features

All of these were taken on the local machine after the steps above, at `http://localhost:3000`.

**The restaurants and menus served by Member 1's service, read through the gateway:**

![Restaurants list](screenshots/01-restaurants-list.png)

**A booking accepted by `reservation-service` - the table is now held:**

![Booking confirmed](screenshots/02-booking-confirmed.png)

**The long-polling page, after a booking changed a table to `reserved` - no refresh:** the
`Waiting for a change…` label shows the request is open on the server, and the `reserved` row is
the booking made in the other tab.

![Live tables](screenshots/03-live-tables-long-polling.png)

**The frontend itself:**

![Home page](screenshots/04-home-page.png)

### 10.4 Tests

Each service has its own Jest suite. In each service folder:

```powershell
cd services\table-service
npm test        # 1 suite, 8 tests
cd ..\reservation-service
npm test        # 1 suite, 6 tests
```

Both suites pass. `docs/VERIFICATION.md` holds the full per-service table for the whole project
(27 suites, 94 tests across the ten services).

### 10.5 Proving the requirements quickly

| Requirement | How to show it in one minute |
| --- | --- |
| Two microservices, separate databases | Two windows on 3006 and 3007; `reservations_db` and `tables_db` in Compass |
| Long polling | The two-tab test in section 5, or the `curl` timing test |
| SSG / ISR / SSR / CSR | `/how-reservations-work`, `/availability` (reload after 30 s and the "rendered at" time moves), `/tables/<id>`, `/tables` |
| Building blocks | The table and file list in section 7 |
| Integration | Section 8.1: a bad `restaurantId` returns `400` |
| Deployment | The URLs in section 9 |
