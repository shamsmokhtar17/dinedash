# Shared Component — API Gateway

**Component:** `api-gateway` (single entry point for the browser)
**Runtime:** Node.js 20 + Express 4 + `http-proxy-middleware` 3
**Port:** `4000`
**Source files:** `api-gateway/src/server.js`, `api-gateway/.env.example`, `api-gateway/Dockerfile`

The gateway is not a business service and owns no database. It exists so the
frontend has one origin (`http://localhost:4000/api`) instead of ten, and so the
ten services can stay independent of each other's ports.

---

## 1. Overview

| Responsibility | How it is done |
|---|---|
| Single public origin for the frontend | Every `/api/*` path is matched against an ordered route table and rewritten onto the upstream service |
| Path normalisation | Nest services that use a global `/api` prefix keep it (`/api/reviews`, `/api/promotions`); services that do not have it stripped (`/api/orders` → `/orders`) |
| Disambiguating two services on the same path | `/api/restaurants/:id/menu` goes to Menu Service, everything else under `/api/restaurants` goes to Restaurant Service |
| Webhook isolation | Review and Promotion both own `/api/webhooks/*`, so the gateway exposes `/api/review/webhooks/*` and `/api/promotion/webhooks/*` and rewrites each to `/api/webhooks/*` |
| WebSocket pass-through | Only the Order Service proxy handles `/socket.io` upgrades (Socket.IO order-status stream) |
| Failure isolation | An unreachable upstream answers `502 {"message":"Upstream service unavailable"}`, an unmatched path answers `404 {"message":"No API route for <path>"}` |

## 2. Architecture

```mermaid
flowchart LR
  FE[Next.js :3000] --> GW[API Gateway :4000]
  GW --> AUTH[Auth :4012]
  GW --> R[Restaurant :3001]
  GW --> M[Menu :3002]
  GW --> C[Cart :3003]
  GW --> O[Order :3004]
  GW --> RS[Reservation :3006]
  GW --> T[Table :3007]
  GW --> D[Delivery :3008]
  GW --> DR[Driver :3009]
  GW --> RV[Review :3010]
  GW --> P[Promotion :3011]
```

Each upstream gets **one** proxy instance, cached in a `Map` keyed by target URL.
Sharing the instance is deliberate: if every route subscribed to WebSocket
upgrades, all proxies would answer the same upgrade request and the frames would
corrupt (`Invalid frame header`).

## 3. Route table

Order matters — the first matching prefix wins.

| # | Public path | Upstream | Rewrite |
|---|---|---|---|
| 1 | `/api/review/webhooks/*` | Review `:3010` | `/api/webhooks/*` |
| 2 | `/api/promotion/webhooks/*` | Promotion `:3011` | `/api/webhooks/*` |
| 3 | `/api/review/admin/webhooks/*` | Review `:3010` | `/api/admin/webhooks/*` |
| 4 | `/api/promotion/admin/webhooks/*` | Promotion `:3011` | `/api/admin/webhooks/*` |
| 5 | `/socket.io/*` (HTTP + upgrade) | Order `:3004` | unchanged |
| 6 | `/api/auth/*` | Auth `:4012` | `/auth/*` |
| 7 | `/api/restaurants/*/menu*` | Menu `:3002` | strip `/api` |
| 8 | `/api/menu-items*` | Menu `:3002` | strip `/api` |
| 9 | `/api/restaurants*` | Restaurant `:3001` | strip `/api` |
| 10 | `/api/reservations*` | Reservation `:3006` | strip `/api` |
| 11 | `/api/tables*` | Table `:3007` | strip `/api` |
| 12 | `/api/cart*` | Cart `:3003` | strip `/api` |
| 13 | `/api/orders*` | Order `:3004` | strip `/api` |
| 14 | `/api/deliveries*` | Delivery `:3008` | strip `/api` |
| 15 | `/api/drivers*` | Driver `:3009` | strip `/api` |
| 16 | `/api/reviews*`, `/api/admin/reviews*` | Review `:3010` | unchanged |
| 17 | `/api/promotions*`, `/api/coupons*`, `/api/admin/redemptions*` | Promotion `:3011` | unchanged |

`GET /health` is answered by the gateway itself: `{"service":"dinedash-api-gateway","status":"ok"}`.

## 4. Configuration

Every upstream is configurable, so the same image works locally and in the cloud
(`api-gateway/.env.example`):

```
PORT=4000
RESTAURANT_SERVICE_URL=http://127.0.0.1:3001
MENU_SERVICE_URL=http://127.0.0.1:3002
CART_SERVICE_URL=http://127.0.0.1:3003
ORDER_SERVICE_URL=http://127.0.0.1:3004
RESERVATION_SERVICE_URL=http://127.0.0.1:3006
TABLE_SERVICE_URL=http://127.0.0.1:3007
DELIVERY_SERVICE_URL=http://127.0.0.1:3008
DRIVER_SERVICE_URL=http://127.0.0.1:3009
REVIEW_SERVICE_URL=http://127.0.0.1:3010
PROMOTION_SERVICE_URL=http://127.0.0.1:3011
AUTH_SERVICE_URL=http://127.0.0.1:4012
```

In the cloud each `*_SERVICE_URL` points at that service's public URL, for
example `https://dinedash-order.onrender.com`.

## 5. Express building blocks used

| Block | Where | Why it is there |
|---|---|---|
| `cors({ origin: true, credentials: true })` | `server.js` | The frontend calls the gateway directly from the browser with a bearer token |
| `app.disable('x-powered-by')` | `server.js` | Does not advertise the stack |
| Route-matching middleware | `server.js` (`app.use((req,res,next) => …)`) | Picks the first route whose prefix matches and applies its rewrite |
| Proxy factory + cache | `server.js` (`proxyByTarget`) | One `createProxyMiddleware` per upstream |
| Proxy error handler | `server.js` (`on.error`) | Turns a dead upstream into a JSON `502` instead of a socket hang-up |
| `server.on('upgrade')` | `server.js` | Forwards only `/socket.io` upgrades to Order Service |
| `GET /health` | `server.js` | Liveness check used by Docker/Render and the deployment checklist |

The gateway has no controllers, DTOs, guards or pipes of its own: authentication
and validation stay in the services, and the gateway forwards the
`Authorization` header untouched.

## 6. Run locally

```powershell
cd api-gateway
copy .env.example .env
npm install
npm start
# DineDash API Gateway listening on http://localhost:4000
```

Quick checks:

```powershell
curl http://localhost:4000/health
curl http://localhost:4000/api/restaurants
curl http://localhost:4000/api/tables
```

## 7. Deployment

The folder ships a `Dockerfile`, so it deploys as a Docker web service
(Render/Railway/Fly). Set `PORT` (the platform overrides it) and the eleven
`*_SERVICE_URL` values. `GET /health` is the health-check path.

## 8. Known limitations

- No rate limiting, caching or response aggregation — it is a router, not an
  API-composition layer.
- A 404 from the gateway means the path matched no route; a 404 from a service
  means the route matched but the record did not exist. Both look similar in the
  browser, so always read the JSON `message`.
- WebSocket upgrades are limited to `/socket.io` by design.
