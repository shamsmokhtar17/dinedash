# Deployment status - verified against the live site

Last verified: 24 December 2026, 03:46 EET.

## Check at 03:36 EET

| Service | Endpoint | Response |
|---|---|---|
| auth-service | /api/auth/health | 200 `{"status":"ok","service":"auth-service"}` |
| restaurant-service | /api/restaurants | 200, six restaurants |
| table-service | /api/tables | 200, one table (kfc, #348) |
| review-service | /api/reviews | 200, review documents |
| reservation-service | /api/reservations | 401 `Missing Bearer token` (route exists, guarded) |
| cart-service | /api/cart | 502 Bad gateway |
| order-service | /api/orders | 502 Bad gateway |
| promotion-service | /api/promotions | 502 Bad gateway |
| delivery-service | /api/deliveries | 502 Bad gateway |
| driver-service | /api/drivers | 502 Bad gateway |

The five 502s come back in about 0.2 seconds, so they are not cold starts: those containers are not running.
Everything below is the earlier 01:15 check, kept for comparison.

## Separate test at 03:46 EET

A booking that names a table was placed through the API and the table switched to `reserved` immediately, which proves
the Reservation Service's `SERVICE_TOKEN` is set correctly on the live deployment. The table was released again
afterwards so the demo can be repeated.

Every line below is a real HTTP response from the deployed system, not a plan.

## Frontend

https://dinedash-frontend-1vt0.onrender.com - HTTP 200 on every route tested:
`/`, `/login`, `/register`, `/restaurants`, `/restaurants/[id]`, `/orders`, `/cart`,
`/order-tracking/[id]`, `/receipt/[id]`, `/reservations`, `/tables`, `/availability`,
`/promotions`, `/reviews/new`, `/reviews/me`, `/track`, `/live`, `/admin/operations`,
`/admin/engagement`, `/how-ordering-works`, `/how-reservations-work`, `/how-delivery-works`,
`/about`, `/order-now`.

Cache headers observed, which is what proves the rendering method:

| Route | cache-control | Rendering |
|---|---|---|
| `/`, `/restaurants` | `s-maxage=30, stale-while-revalidate` | ISR (revalidate 30s) |
| `/login`, `/about`, `/orders`, `/track`, `/live`, `/reviews/new` | `s-maxage=31536000` + `x-nextjs-cache: HIT` | SSG |
| `/order-tracking/[id]`, `/receipt/[id]` | `private, no-cache, no-store` | SSR |
| `/cart`, `/orders`, `/tables` | client component, data fetched after load | CSR |

## API Gateway

https://dinedash-pwz4.onrender.com - `GET /health` returns
{"service":"dinedash-api-gateway","status":"ok"}.

## Services, reached through the gateway

| Service | Endpoint | Response when last checked |
|---|---|---|
| auth-service | /api/auth/health | 200 {"status":"ok","service":"auth-service"} |
| restaurant-service | /api/restaurants | 200, six restaurants with real documents |
| menu-service | /api/restaurants/:id/menu | 200, four items for Sakura Sushi Bar |
| cart-service | /api/cart/my | 401 Missing token (route exists, guarded) |
| order-service | /api/orders | 401 Missing token |
| reservation-service | /api/reservations | 401 Missing Bearer token |
| table-service | /api/tables | 200, table document |
| review-service | /api/reviews | 200, review documents |
| promotion-service | /api/promotions | 200, empty list |
| delivery-service | /api/deliveries | 502 at 01:15, was 401 at 00:43 |
| driver-service | /api/drivers | 502 at 01:15, was 200 with a driver document at 00:43 |

Each of these reads from its own MongoDB Atlas database, which is what proves the databases are
connected online rather than only configured.

## The two services that are not stable

delivery-service and driver-service answered normally at 00:43 and returned 502 at 01:15. The 502
arrives in about 0.2 seconds, which is not a cold start (a sleeping Render instance takes 20-30
seconds to wake). A fast 502 means the gateway reached Render and Render had no running instance
behind it, so the service is crashed, suspended, or the gateway is pointed at the wrong host.

To confirm, open the Render dashboard for those two services and check the status and the last log
line. The gateway's DELIVERY_SERVICE_URL and DRIVER_SERVICE_URL must match the real service URLs.

Everything else on this page was serving requests when it was checked.

## Free-plan behaviour to expect

A Render free instance sleeps after a period of inactivity. The first request after a pause can take
20-30 seconds, or briefly return 502 while the container starts. Open the frontend and every service
a few minutes before a discussion, or the first click can land on a sleeping instance.

## Note on render.yaml

render.yaml is the blueprint written before deployment, and the service names in it
(dinedash-frontend-cs425, dinedash-delivery-cs425 and so on) are not the names that were actually
created in the dashboard. The live URLs above are the authoritative ones; the blueprint is useful for
a clean re-deploy, not as a record of what is running.
