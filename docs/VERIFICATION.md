# DineDash - verification after the fixes

Everything below was run on a clean copy of the project on 24 December 2026.

## Build

| Part | Result |
|---|---|
| api-gateway | no build step (plain Express, node src/server.js) |
| auth-service | build OK |
| cart-service | build OK |
| order-service | build OK |
| table-service | build OK |
| reservation-service | build OK |
| restaurant-service | build OK |
| menu-service | build OK |
| delivery-service | build OK |
| driver-service | build OK |
| promotion-service | build OK |
| review-service | build OK |

## Tests - npm test in each service

| Service | Suites | Tests |
|---|---|---|
| cart-service | 3 | 5 |
| order-service | 4 | 9 |
| table-service | 1 | 8 |
| reservation-service | 1 | 6 |
| restaurant-service | 1 | 3 |
| menu-service | 1 | 3 |
| delivery-service | 1 | 2 |
| driver-service | 1 | 3 |
| promotion-service | 7 | 26 |
| review-service | 7 | 29 |
| **Total** | **27** | **94** |

Before these fixes: 0 tests ran anywhere (the ESM problem), and four services had no test setup at all.

## What changed

1. **Jest now runs.** NestJS 12 ships ES modules only, so every suite has to run as ESM
   (extensionsToTreatAsEsm, ts-jest useESM, --experimental-vm-modules), and specs that call
   jest.fn() import jest from @jest/globals.
2. **Four services got a test setup**: table, reservation, restaurant and menu now have a
   jest.config.ts, a test script and their first specs.
3. **delivery and driver** had a Jest config that pointed at files that did not exist. They now
   have real specs.
4. **cart-service** got the custom ParseObjectIdPipe it was missing, applied to :menuItemId.
5. **docs/member3/DOCUMENTATION.md** rewritten against the ten required sections, with the real
   socket event names, the real rendering directives, the real deployment URLs and an explicit
   integration section.
6. One review-service test asserted the wrong response shape; the test was corrected, the service
   code was already right.

## How to run the whole project locally

    cd DineDash
    install-all.bat          (or npm install in each folder)
    start-all.bat            (or npm run start:dev in each folder)
    cd frontend && npm run dev

Then open http://localhost:3000.

Order matters on the first run: MongoDB, then auth-service, then api-gateway, then the rest.

## Still open (needs the Render dashboard, not code)

- SERVICE_TOKEN for reservation-service: done on the live deployment. A booking that names a table was placed
  through the API and the table switched to reserved immediately, which proves the token is set. It expires after
  30 days, so regenerate it if the table hold ever starts returning 401.
- Render free instances sleep; open the site a few minutes before the discussion.
