# Shared Component — Authentication Service

**Component:** `auth-service` (new shared component — none of the five member ZIPs contained an auth service)
**Runtime:** NestJS 10 + Mongoose + `@nestjs/jwt` + `bcryptjs`
**Port:** `4012`
**Database:** `AuthDB` → collection `users`
**Source files:** `auth-service/src/main.ts`, `app.module.ts`, `auth/auth.controller.ts`, `auth/auth.service.ts`, `auth/dto.ts`, `users/user.schema.ts`, `.env.example`, `Dockerfile`

Every member's services verify the same JWT, so one login issues a token that
works across all ten services and the gateway.

---

## 1. Overview

| Responsibility | Where |
|---|---|
| Register a customer (`role` is always `customer`) | `POST /auth/register` |
| Sign in and receive a JWT | `POST /auth/login` |
| Issue a 30-day service-to-service JWT | `POST /auth/service-token` (needs `x-service-key`) |
| Create the first admin on startup | `AuthService.onModuleInit()` |
| Liveness | `GET /auth/health` |

Passwords are stored only as bcrypt hashes (cost 12) and the hash field is
`select: false`, so it never leaves the service unless a login explicitly asks
for it.

## 2. Architecture

```mermaid
flowchart LR
  FE[Next.js] -->|POST /api/auth/login| GW[API Gateway :4000]
  GW -->|/auth/login| AUTH[Auth Service :4012]
  AUTH --> DB[(AuthDB.users)]
  AUTH -->|accessToken JWT HS256| FE
  FE -->|Authorization: Bearer token| GW
  GW --> S1[Restaurant / Menu / Cart / Order]
  GW --> S2[Reservation / Table / Delivery / Driver]
  GW --> S3[Review / Promotion]
```

Each service only needs `JWT_SECRET` to verify the token; it never calls the
Auth Service at request time. That keeps the Auth Service out of the hot path
and lets it restart without breaking live sessions.

## 3. Data model — `AuthDB.users`

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | Mongo generated |
| `name` | string | required, trimmed, 2–80 characters |
| `email` | string | required, unique, lowercased, trimmed, indexed |
| `passwordHash` | string | required, bcrypt cost 12, `select: false` |
| `role` | string | enum `customer` \| `admin` \| `driver`, default `customer` |
| `createdAt` / `updatedAt` | Date | `timestamps: true` |

## 4. API reference

Paths below are the service's own. Through the gateway they are prefixed with
`/api`: `http://localhost:4000/api/auth/login`.

### POST /auth/register

Request:

```json
{ "name": "Shams Mokhtar", "email": "shams@example.com", "password": "secret123" }
```

Response `201`:

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIs…",
  "user": { "id": "6751…", "name": "Shams Mokhtar", "email": "shams@example.com", "role": "customer" }
}
```

Errors: `400` validation (name < 2, invalid email, password < 8), `409` `Email already registered`.

### POST /auth/login

Request:

```json
{ "email": "shams@example.com", "password": "secret123" }
```

Response `200`: same shape as register.

Errors: `400` validation, `401` `Invalid email or password` (one message for both
cases, so the endpoint cannot be used to discover which emails exist).

### POST /auth/service-token

Used once per deployment to create the token Reservation Service uses when it
calls Table and Order Service.

Headers: `x-service-key: <SERVICE_API_KEY>`
Request: `{ "serviceName": "reservation-service" }`

Response `200`:

```json
{ "accessToken": "eyJhbGciOiJIUzI1NiIs…" }
```

Errors: `401` `Invalid service key` when the header is missing or wrong, or when
`SERVICE_API_KEY` is not set at all.

### GET /auth/health

`200 {"status":"ok","service":"auth-service"}`

## 5. JWT contents

| Claim | Value |
|---|---|
| `sub` | user id (or the service name for service tokens) |
| `name` | display name |
| `email` | email |
| `role` | `customer` \| `admin` \| `driver` \| `service` |
| `exp` | user tokens: 8 h · service tokens: 30 d |

Signed HS256 with `JWT_SECRET`. The same secret must be set in every service
`.env`, or every protected route answers `401` even with a fresh token.

## 6. NestJS building blocks used

| Block | File |
|---|---|
| Module (root; `MongooseModule.forRoot` + `JwtModule.register`) | `src/app.module.ts` |
| Feature module | `src/auth/auth.module.ts` |
| Controller | `src/auth/auth.controller.ts` |
| Service (bcrypt, JWT signing, admin bootstrap) | `src/auth/auth.service.ts` |
| Mongoose schema / model | `src/users/user.schema.ts` |
| DTOs with `class-validator` decorators | `src/auth/dto.ts` |
| Global `ValidationPipe` (`whitelist`, `transform`, `forbidNonWhitelisted`) | `src/main.ts` |
| Lifecycle hook (`OnModuleInit` → first admin) | `src/auth/auth.service.ts` |
| CORS | `src/main.ts` |

## 7. Configuration

```
PORT=4012
MONGODB_URI=mongodb://127.0.0.1:27017/AuthDB
JWT_SECRET=replace-with-one-long-random-shared-secret
SERVICE_API_KEY=replace-with-a-long-random-service-key
ADMIN_EMAIL=
ADMIN_PASSWORD=
```

`ADMIN_EMAIL` + `ADMIN_PASSWORD` are optional. When both are set, the first
start creates that admin account (`role: admin`) if it does not exist yet. Set
them, start the service once, then remove `ADMIN_PASSWORD` from the environment.

## 8. Run locally

```powershell
cd auth-service
copy .env.example .env      # then edit JWT_SECRET, SERVICE_API_KEY, ADMIN_EMAIL/PASSWORD
npm install
npm run build
npm run start:prod
```

Smoke test:

```powershell
curl http://localhost:4012/auth/health
```

## 9. How the rest of the system uses it

1. The frontend posts to `/api/auth/register` or `/api/auth/login` and stores
   `accessToken` in `localStorage`.
2. Every later request sends `Authorization: Bearer <token>`.
3. Each service's JWT guard verifies the signature with `JWT_SECRET` and reads
   `role` from the payload: `admin` for management routes, `customer` for
   own-data routes, `service` for internal calls (Reservation → Table/Order,
   Order → Delivery, Review → Order).
4. Reservation Service's long-lived service token is created once through
   `POST /auth/service-token` and stored as `SERVICE_TOKEN` in its `.env`.

## 10. Deployment

Ships a `Dockerfile`; deploy as a Docker web service, set `PORT` (platform
provided), `MONGODB_URI` (MongoDB Atlas connection string), `JWT_SECRET` and
`SERVICE_API_KEY`. `GET /auth/health` is the health-check path.

## 11. Known limitations

- No refresh token and no server-side logout: a token stays valid until `exp`
  (8 h). The frontend just deletes it from `localStorage`.
- No password reset or email verification.
- No rate limiting on `/auth/login`.
- `role` can only become `admin` through the bootstrap variables; public
  registration always creates a `customer`.
