# Screenshots

The doctor asks for proof that the system actually runs, not mock images.
Drop real screenshots in this folder, one sub-folder per member:

```
docs/screenshots/member1/   restaurants + menu
docs/screenshots/member2/   reservations + tables
docs/screenshots/member3/   cart + orders
docs/screenshots/member4/   delivery + drivers
docs/screenshots/member5/   reviews + promotions
docs/screenshots/shared/    gateway health, auth login, MongoDB, terminals
```

## Naming

`NN-short-description.png`, for example:

```
member2/01-tables-live-long-polling.png
member2/02-availability-isr-before.png
member2/03-availability-isr-after-30s.png
member2/04-table-ssr-page.png
member2/05-reservation-created-201.png
```

Numbers keep the order they should be read in.

## Minimum set per member

1. The two services running (terminal or `GET /health` responses).
2. One create/update request with its response (`201`/`200`).
3. The member's real-time feature working, ideally before/after.
4. Each of the four rendering modes: CSR, SSR, SSG, ISR (for ISR show the
   rendered-at timestamp changing after the revalidate window).
5. The Swagger page of each service at `/api/docs`.

## Shared set

- `GET http://localhost:4000/health` returning `ok`.
- Register and login through the gateway, with the JWT visible.
- MongoDB Compass (or `mongosh`) showing the databases and a document.
- The `start-all.bat` windows running all twelve apps.
- The deployed URLs answering in a browser.

## Rules

- Real screenshots of the running app only. No mockups, no edited images.
- Show the browser address bar so the port or URL is visible.
- PNG, full window, readable text.
