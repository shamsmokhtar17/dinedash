# Running DineDash from scratch on Windows

Follow these in order. Each step has a checkpoint, so you know it worked before moving on.

## 0. What has to be installed

- **Node.js 20 or later** - `node -v`
- **MongoDB** running locally on port 27017 (MongoDB Compass or the Windows service)
- **PowerShell** (already on Windows)

## 1. Put the project in a short path

Extract the zip to something like `C:\DineDash`.

Avoid `Desktop`, `Downloads`, OneDrive folders and any path with a space in it. Long paths break
`npm install` on Windows and the errors look unrelated.

**Checkpoint:** `C:\DineDash\api-gateway` and `C:\DineDash\services` both exist.

## 2. Create the .env files

Open PowerShell in the project root (`C:\DineDash`) and run:

    node setup-local.js

This writes a `.env` for all 13 apps and, most importantly, puts the **same** `JWT_SECRET` in every
one of them. If one service has a different secret, every request to it fails with 401 and it is
very hard to spot.

**Checkpoint:** the output ends with `13 written, 0 kept.` and prints the admin account
(`admin@dinedash.local` / `Admin12345`) and the `SERVICE_API_KEY`.

If you had `.env` files already and want them replaced:

    node setup-local.js --force

## 3. Install dependencies

    install-all.bat

Takes a few minutes; it installs the frontend, the gateway, auth and the ten services.

**Checkpoint:** it ends with `All dependencies installed.`

## 4. Start MongoDB

Make sure the MongoDB service is running. **Checkpoint:** `mongodb://127.0.0.1:27017` connects in
Compass.

## 5. Start everything

    powershell -ExecutionPolicy Bypass -File .\start-all.ps1

This opens 13 PowerShell windows. Leave them open.

**Checkpoint:** each window ends with something like `Application startup complete` or
`Nest application successfully started`, and the frontend window prints
`ready - started server on 0.0.0.0:3000`.

Give it 60-90 seconds; the Nest services compile on first start.

Quick check that the gateway sees the services:

    curl http://localhost:4000/api/restaurants

Should return a JSON list, not an error.

## 6. Create the reservation service token (once)

Booking a table calls the table service with a service token. Without it, booking fails with a
message telling you to set `SERVICE_TOKEN`.

In a new PowerShell window, run the command `setup-local.js` printed at the end (it already has your
`SERVICE_API_KEY` in it). It returns JSON with an `accessToken`.

Copy that value into `services\reservation-service\.env`:

    SERVICE_TOKEN=paste-the-token-here

Then close the **Reservation** window and start it again:

    cd C:\DineDash\services\reservation-service
    npm run start:dev

The token expires after 30 days; regenerate it the same way if booking stops working.

## 7. Use the site

Open http://localhost:3000

- Register a customer account, or log in with the admin account from step 2.
- Restaurants → Order now → add to cart → Cart → place the order → order tracking.
- Reserve → pick a restaurant, a date and a table → book.
- As admin, change an order status and watch the tracking page update without a refresh.

## 8. Run the tests

In each service folder:

    npm test

Expected: 27 suites, 94 tests, all passing. See `docs/VERIFICATION.md` for the per-service table.

## When something does not work

| Symptom | Cause |
|---|---|
| 401 on every request | `JWT_SECRET` differs between services. Re-run `node setup-local.js --force` and restart everything. |
| 502 from the gateway | The service behind that path is not running. Check its PowerShell window. |
| Booking says "Set SERVICE_TOKEN" | Step 6 was skipped, or the token expired. |
| `EADDRINUSE` | Something already uses that port. Close the extra window. |
| Frontend loads but every call fails | `frontend\.env` points at the wrong gateway URL, or the gateway is not on port 4000. |
| `npm install` fails on a long path | Move the project to `C:\DineDash`. |
