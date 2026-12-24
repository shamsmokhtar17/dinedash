# Deployment

Member 5's two services are part of the integrated team project, so they are deployed the same way as every other
service: one Render Docker web service each, behind the team API Gateway.

## Live URLs

| Item | URL |
|---|---|
| Review Service | https://dinedash-pwz4.onrender.com/api/reviews (through the gateway) |
| Promotion Service | https://dinedash-pwz4.onrender.com/api/promotions (through the gateway) |
| Frontend | https://dinedash-frontend-1vt0.onrender.com (`/promotions`, `/coupons`, `/reviews/new`, `/reviews/me`) |

The latest live check of both services is in `docs/DEPLOYMENT-STATUS.md`.

## MongoDB Atlas

Two separate databases: `ReviewsDB` and `PromotionsDB`. Allow the hosting provider network in Atlas network access,
and point each service's `MONGODB_URI` at its own database.

## Environment variables

- Review Service: `PORT` (3010), `MONGODB_URI`, `JWT_SECRET`, `WEBHOOK_SECRET`, `CORS_ORIGINS`, `ORDER_SERVICE_URL`, `RESTAURANT_SERVICE_WEBHOOK_URL`
- Promotion Service: `PORT` (3011), `MONGODB_URI`, `JWT_SECRET`, `WEBHOOK_SECRET`, `CORS_ORIGINS`, `ORDER_SERVICE_WEBHOOK_URL`

Never commit secret values. Set them in the Render dashboard.

## CORS and webhooks

The gateway allows the frontend origin. Both services receive signed webhooks from the Order and Delivery services and
share the same `WEBHOOK_SECRET`. Register the deployed HTTPS webhook URLs with Member 3 and Member 4.

## Checking the deployment

1. `GET https://dinedash-pwz4.onrender.com/api/promotions` returns a list.
2. `GET https://dinedash-pwz4.onrender.com/api/reviews` returns review documents.
3. Place an order and confirm the promotion service receives the order webhook and the review service receives the
   delivery webhook.
