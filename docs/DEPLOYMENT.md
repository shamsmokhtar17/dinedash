# DineDash — Online Deployment

## What is deployed

The complete system (Next.js frontend, API Gateway, Authentication Service and the
eleven NestJS microservices) runs as one stack and is published on the internet
through HTTPS tunnels (Cloudflare Tunnel). Every component is reachable online
through the two URLs below.

| Component | Online URL |
| --- | --- |
| Frontend (Next.js) | https://hotel-builders-trends-calgary.trycloudflare.com |
| API Gateway (public entry point for all services) | https://statutory-robinson-characterization-queens.trycloudflare.com/api |

The gateway exposes each microservice on its own path, so every service is
reachable online:

| Service | Online path (through the gateway) | Example |
| --- | --- | --- |
| Authentication | `/api/auth` | `https://statutory-robinson-characterization-queens.trycloudflare.com/api/auth/login` |
| Restaurant | `/api/restaurants` | `https://statutory-robinson-characterization-queens.trycloudflare.com/api/restaurants` |
| Menu | `/api/restaurants/{id}/menu`, `/api/menu-items` | `https://statutory-robinson-characterization-queens.trycloudflare.com/api/menu-items` |
| Cart | `/api/cart` | `https://statutory-robinson-characterization-queens.trycloudflare.com/api/cart` |
| Order | `/api/orders` (+ `/socket.io` for WebSockets) | `https://statutory-robinson-characterization-queens.trycloudflare.com/api/orders` |
| Reservation | `/api/reservations` | `https://statutory-robinson-characterization-queens.trycloudflare.com/api/reservations` |
| Table | `/api/tables` (+ `/api/tables/updates` long polling) | `https://statutory-robinson-characterization-queens.trycloudflare.com/api/tables` |
| Delivery | `/api/deliveries` (+ SSE stream) | `https://statutory-robinson-characterization-queens.trycloudflare.com/api/deliveries` |
| Driver | `/api/drivers` | `https://statutory-robinson-characterization-queens.trycloudflare.com/api/drivers` |
| Review | `/api/reviews`, `/api/review/webhooks` | `https://statutory-robinson-characterization-queens.trycloudflare.com/api/reviews` |
| Promotion | `/api/promotions`, `/api/coupons`, `/api/promotion/webhooks` | `https://statutory-robinson-characterization-queens.trycloudflare.com/api/promotions` |

Health check of the gateway: `https://statutory-robinson-characterization-queens.trycloudflare.com/api/health`

## Platform

- **Frontend:** Next.js 14 (production build), published through Cloudflare Tunnel.
- **Backend:** API Gateway + 11 NestJS services, published through a second Cloudflare Tunnel.
- **Database:** MongoDB Atlas (cloud cluster, one database per service).

## Environment variable names (names only)

Frontend (`.env`):

```
NEXT_PUBLIC_API_URL      # gateway URL used by the browser
API_URL                  # gateway URL used by server-side rendering
NEXT_PUBLIC_API_ORIGIN   # gateway origin used by the Socket.IO client
```

Each backend service (`.env`):

```
PORT
MONGODB_URI
JWT_SECRET
SERVICE_TOKEN
SERVICE_API_KEY
WEBHOOK_SECRET
CORS_ORIGINS
```

Gateway (`.env`):

```
PORT
RESTAURANT_SERVICE_URL
MENU_SERVICE_URL
CART_SERVICE_URL
ORDER_SERVICE_URL
RESERVATION_SERVICE_URL
TABLE_SERVICE_URL
DELIVERY_SERVICE_URL
DRIVER_SERVICE_URL
REVIEW_SERVICE_URL
PROMOTION_SERVICE_URL
AUTH_SERVICE_URL
```

## How the online stack is started

1. Start the whole backend locally (MongoDB Atlas is the database): `.\start-all.ps1`
2. Start the frontend: `cd frontend; npm run dev`
3. Publish the backend: `cloudflared tunnel --url http://127.0.0.1:4000`
4. Publish the frontend: `cloudflared tunnel --url http://127.0.0.1:3000`

> The two tunnel URLs are regenerated every time the tunnels are restarted. While
> the tunnels and the local stack are running, the URLs above are live and any
> browser on the internet can use the system.
