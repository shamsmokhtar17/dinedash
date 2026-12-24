# DineDash Project Overview

## What is DineDash?

DineDash is a web application for ordering food, reserving restaurant tables, and following orders and deliveries. Customers can browse restaurants and menus, add items to a cart, apply coupons, place orders, and view order progress. The platform also includes restaurant administration, driver and delivery management, customer reviews, and promotions.

The project is built as a service-oriented system: a Next.js web application communicates with an API Gateway, which routes requests to independently deployed backend services. Each domain service owns its own MongoDB database.

## Main capabilities

- Browse restaurants and menus, including current availability.
- Register, sign in, and use role-based access for customer and administrative actions.
- Manage a cart, submit an order, and apply eligible coupons.
- View live order status and delivery progress.
- Create and manage restaurant reservations and table availability.
- Manage drivers and deliveries.
- Submit restaurant reviews and manage promotions.
- Provide administrative pages for restaurant and platform operations.

Payment and GPS behavior are simulated; the project does not provide production payment processing or real map-based driver tracking.

## Architecture

```mermaid
flowchart LR
  Browser[Customer or admin browser] --> Frontend[Next.js frontend]
  Frontend --> Gateway[API Gateway]
  Gateway --> Auth[Authentication Service]
  Gateway --> Restaurants[Restaurant and Menu]
  Gateway --> Cart[Cart and Orders]
  Gateway --> Reservations[Reservations and Tables]
  Gateway --> Delivery[Delivery and Drivers]
  Gateway --> Engagement[Reviews and Promotions]
  Restaurants --> RestaurantDB[(Restaurant DB)]
  Restaurants --> MenuDB[(Menu DB)]
  Cart --> CartDB[(Cart DB)]
  Cart --> OrderDB[(Order DB)]
  Reservations --> ReservationDB[(Reservation DB)]
  Reservations --> TableDB[(Table DB)]
  Delivery --> DeliveryDB[(Delivery DB)]
  Delivery --> DriverDB[(Driver DB)]
  Engagement --> ReviewDB[(Review DB)]
  Engagement --> PromotionDB[(Promotion DB)]
  Auth --> AuthDB[(Auth DB)]
```

The system contains ten NestJS domain services, one shared Authentication Service, one Express API Gateway, and one Next.js frontend:

| Domain | Services | Responsibility |
|---|---|---|
| Restaurants and menus | `restaurant-service`, `menu-service` | Restaurant listings, availability, menus, and menu items |
| Shopping and orders | `cart-service`, `order-service` | Cart contents, checkout, order lifecycle, and status |
| Reservations | `reservation-service`, `table-service` | Reservation requests and table availability |
| Delivery | `delivery-service`, `driver-service` | Delivery progress and driver assignment |
| Customer engagement | `review-service`, `promotion-service` | Reviews, coupons, promotions, and redemptions |
| Shared platform | `auth-service`, `api-gateway`, `frontend` | Authentication, API routing, and the user interface |

The Gateway provides a single API entry point for the frontend and routes requests to configured upstream services. Backend services also communicate directly when a workflow needs another domain—for example, orders consult menus and promotions, and deliveries coordinate with drivers.

## Technology

- **Frontend:** Next.js 14, React 18, and TypeScript.
- **Backend:** NestJS services written in TypeScript, with an Express-based API Gateway.
- **Persistence:** MongoDB, with logically separate databases for each service.
- **Live updates:** Socket.IO for order updates, Server-Sent Events for delivery events, polling for restaurant changes and table availability, and signed webhooks for order-related review and promotion events.
- **Local infrastructure:** Docker Compose can run MongoDB for development.
- **Deployment configuration:** Docker-based service definitions are provided for Render.

## Typical order flow

1. A customer selects a restaurant and menu items through the frontend.
2. The cart and order services use menu data to validate the order.
3. The order service processes the order and can request coupon validation from the promotion service.
4. Once confirmed, an order can trigger delivery creation. The delivery service coordinates with the driver service.
5. Order and delivery progress is returned to the frontend using the project's real-time update mechanisms.
6. Order-completion and cancellation events can be sent to review and promotion services using signed webhooks.

Reservations follow a separate flow: the reservation service checks restaurant information and coordinates table availability with the relevant services.

## Running and further documentation

For Windows local setup instructions, required environment variables, and service startup steps, see the [root README](../README.md). The detailed service-by-service reference is in [PROJECT-DOCUMENTATION.md](./PROJECT-DOCUMENTATION.md), and deployment preparation is described in the [deployment guide](./DEPLOYMENT-GUIDE.md).

Local development requires Node.js, npm, and Docker Desktop. Configuration examples are provided in each service's `.env.example` file. Secrets and database credentials must be supplied through local environment files or the deployment platform; they should not be committed to source control.

## Scope and limitations

- Payment is simulated; no real payment provider is integrated.
- GPS/map-based tracking is simulated; delivery progress does not represent live driver coordinates.
- The project is composed of multiple services, so local startup and deployment require consistent service URLs, database configuration, and shared authentication and webhook secrets.
- Features that depend on live service data require the relevant backend services and databases to be running and configured.
