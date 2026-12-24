# DineDash — Documentation Index

This folder holds the written documentation for the CS425 DineDash project:
one document per member, one document per shared component, plus the deployment
and readiness guides.

Start here, then open the member file you need.

---

## 1. Where everything lives

| Document | Covers |
|---|---|
| `member1/MEMBER1_DOCUMENTATION.md` | Restaurant Service `:3001`, Menu Service `:3002` — short polling |
| `member2/DOCUMENTATION.md` | Reservation Service `:3006`, Table Service `:3007` — long polling |
| `member3/DOCUMENTATION.md` | Cart Service `:3003`, Order Service `:3004` — WebSockets |
| `member4/DOCUMENTATION.md` | Delivery Service `:3008`, Driver Service `:3009` — SSE |
| `member5/DOCUMENTATION.md` (+ `API.md`, `WEBHOOKS.md`, `RENDERING-STRATEGIES.md`, `DEPLOYMENT.md`, `SCREENSHOTS.md`, `INTEGRATION_CONTRACT.md`, `NESTJS-BUILDING-BLOCKS.md`) | Review Service `:3010`, Promotion Service `:3011` - webhooks |
| `shared/API_GATEWAY.md` | The Express gateway on `:4000` that gives the frontend one origin |
| `shared/AUTH_SERVICE.md` | The shared NestJS auth service on `:4012` (register, login, service tokens) |
| `DEPLOYMENT-GUIDE.md` | How the whole system is deployed (Atlas + Render + Vercel) |
| `FINAL-READINESS-CHECKLIST.md` | The checklist to tick before the discussion |
| `WHATS_MISSING.md` | Gap analysis against the doctor's requirements |
| `screenshots/` | Proof screenshots, one sub-folder per member (see `screenshots/README.md`) |

The top-level `README.md` in the repository root is the integration overview:
architecture diagram, ports, startup order and the gateway route table.

## 2. Requirement coverage matrix

The numbers are section numbers inside each member's document. A dash means the
item is not covered as its own section in that file.

| Requirement | M1 | M2 | M3 | M4 | M5 | Shared |
|---|---|---|---|---|---|---|
| Overview of the two microservices | 1 | 1 | 1 | 1 | 1 | Gateway 1 / Auth 1 |
| Architecture and integration diagram | 7 | 2 | 2 | 2 | 2 | Gateway 2 / Auth 2 |
| API endpoints (method, path, auth, request, response) | 3 | 3 | 3 | 3 | 3 | Gateway 3 / Auth 4 |
| Database schemas | 2 | 4 | 4 | 4 | 4 | Auth 3 |
| Real-time feature (one unique technique per member) | 6 short polling | 5 long polling | 5 WebSockets | 5 SSE | 5 webhooks | Gateway 2 (Socket.IO upgrade) |
| Next.js rendering: CSR, SSR, SSG, ISR | 8 | 6 | 6 | 6 | 6 | — |
| NestJS building blocks with file references | 4 | 7 | 7 | 7 | 7 | Auth 6 (gateway is Express, see Gateway 5) |
| Authentication and authorization | 5 | 8 | 10 | 8 | 8 | Auth 5 + 9 |
| Deployment | 10 | 10 | 9 | 9 | 9 | Gateway 7 / Auth 10 |
| Run and test locally | 9 | 9 | 8 | 10 | 10 | Gateway 6 / Auth 8 |
| Screenshots and test evidence | 11 | 8 | 8 | 10 | 10 | `screenshots/` |

## 3. Ports and databases at a glance

| App | Port | Database |
|---|---|---|
| Frontend (Next.js) | 3000 | — |
| API Gateway | 4000 | — |
| Restaurant Service | 3001 | `RestaurantsDB` |
| Menu Service | 3002 | `MenuDB` |
| Cart Service | 3003 | `CartDB` |
| Order Service | 3004 | `OrdersDB` |
| Reservation Service | 3006 | `reservations_db` |
| Table Service | 3007 | `tables_db` |
| Delivery Service | 3008 | `DeliveriesDB` |
| Driver Service | 3009 | `DriversDB` |
| Review Service | 3010 | `ReviewsDB` |
| Promotion Service | 3011 | `PromotionsDB` |
| Auth Service | 4012 | `AuthDB` |

## 4. Rendering matrix (Next.js App Router)

| Member | CSR | SSR | SSG | ISR |
|---|---|---|---|---|
| 1 | `/live`, `/admin` | `/restaurants/[id]` | `/about` | `/restaurants` |
| 2 | `/reservations`, `/tables` | `/tables/[id]` | `/how-reservations-work` | `/availability` |
| 3 | `/cart`, `/orders`, `/order-tracking/[id]` | `/receipt/[id]` | `/how-ordering-works` | `/order-now` |
| 4 | `/track` | `/deliveries` | `/how-delivery-works` | `/drivers` |
| 5 | `/reviews/new`, `/reviews/me` | `/coupons` | `/promotions` | `/restaurants/[id]/reviews` |

## 5. Documentation status

Ready:

- Every member has a document covering the ten required items above.
- Both shared components are documented (`shared/API_GATEWAY.md`, `shared/AUTH_SERVICE.md`).
- Deployment guide and readiness checklist exist.
- The frontend, all ten services, the gateway and the auth service each have a
  `Dockerfile` and a `.env.example`.

Still outstanding — these need a running system, not more writing:

1. **Screenshots.** No images are committed yet. See `screenshots/README.md` for
   the exact list and the file naming to use.
2. **Deployment URLs.** The deployment guide and the Dockerfiles are prepared,
   but no service is hosted yet, so the URL tables still contain
   `<fill-in>` placeholders.
3. **Runtime evidence.** `npm ci` + `npm run build` and the full
   register → cart → order → delivery → review flow have not been executed and
   captured yet.
