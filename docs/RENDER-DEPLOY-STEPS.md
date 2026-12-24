# Deploying DineDash on Render + MongoDB Atlas

Live URLs of the deployed project:

| Component | URL |
|---|---|
| Frontend | https://dinedash-frontend-1vt0.onrender.com |
| API Gateway | https://dinedash-pwz4.onrender.com |
| Auth | https://dinedash-pwz4.onrender.com/api/auth |
| Restaurant / Menu | https://dinedash-pwz4.onrender.com/api/restaurants , /api/menu-items |
| Cart / Order | https://dinedash-pwz4.onrender.com/api/cart , /api/orders |
| Reservation / Table | https://dinedash-pwz4.onrender.com/api/reservations , /api/tables |
| Delivery / Driver | https://dinedash-pwz4.onrender.com/api/deliveries , /api/drivers |
| Review / Promotion | https://dinedash-pwz4.onrender.com/api/reviews , /api/promotions |

The ten microservices are private Render web services. The browser never calls them directly: every request goes to the
API Gateway, which forwards it to the right service. `render.yaml` still carries the original `-cs425` service names,
which are not the names that were created in the dashboard.

## 1. MongoDB Atlas
1. Database Access: keep the database user. Network Access: add `0.0.0.0/0` (Render has no fixed IPs).
2. Each service uses its own database name (created automatically on first write): AuthDB, RestaurantsDB, MenuDB, CartDB,
   OrdersDB, reservations_db, tables_db, DeliveriesDB, DriversDB, ReviewsDB, PromotionsDB.

## 2. GitHub
Push this folder to one GitHub repository (secrets are git-ignored; `.env` files are never committed).

## 3. Render
1. Render dashboard > New > Blueprint > select the repository. Render reads `render.yaml` and creates 13 services and the
   shared group `dinedash-shared` (JWT_SECRET, SERVICE_API_KEY, WEBHOOK_SECRET are generated once and shared).
2. When asked for the `sync: false` variables, enter per service:
   - the MongoDB URI variable (`MONGO_URI` or `MONGODB_URI`) with its own database name in the path;
   - auth: `ADMIN_EMAIL`, `ADMIN_PASSWORD` (first admin account);
   - reservation: `SERVICE_TOKEN` (leave a placeholder for now).
3. Wait until all 13 services are Live (first build takes a while; the free plan sleeps when idle).
4. Create the reservation service token and paste it into reservation-service > Environment > `SERVICE_TOKEN`, then redeploy it:
   ```powershell
   $key = '<SERVICE_API_KEY value from the dinedash-shared group>'
   (Invoke-RestMethod -Method Post -Uri 'https://dinedash-pwz4.onrender.com/api/auth/service-token' `
     -Headers @{ 'x-service-key' = $key } -ContentType 'application/json' -Body '{"serviceName":"reservation-service"}').accessToken
   ```
5. Smoke test: open the frontend, log in with the admin account, create a restaurant and menu item, then run the order flow.

## Notes
- Free instances sleep after idle time: open every URL a few minutes before the discussion.
- Render free web services share a monthly hour allowance; with 13 services running all month it can run out. Deploy shortly
  before grading or upgrade the plan if needed.
- WebSocket (orders), SSE (delivery) and long polling (tables) work on Render web services (not on Vercel serverless).
