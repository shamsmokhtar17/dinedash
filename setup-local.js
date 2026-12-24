#!/usr/bin/env node
/*
 * setup-local.js - writes a working .env for every app in this repository.
 *
 *   node setup-local.js            keep any .env that already exists
 *   node setup-local.js --force    overwrite them
 *
 * It generates the three shared secrets once and writes the SAME value into every app that needs
 * it. Doing that by hand is the step that breaks a local run: one service with a different
 * JWT_SECRET is enough to make every request fail with 401.
 *
 * MongoDB is assumed to be running locally on 127.0.0.1:27017, one database per service.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const force = process.argv.includes('--force');
const root = __dirname;

const secret = () => crypto.randomBytes(32).toString('base64').replace(/[^A-Za-z0-9]/g, '');

const JWT_SECRET = secret();
const SERVICE_API_KEY = secret();
const WEBHOOK_SECRET = secret();

const ADMIN_EMAIL = 'admin@dinedash.local';
const ADMIN_PASSWORD = 'Admin12345';
const MONGO = 'mongodb://127.0.0.1:27017';

const files = {
  'api-gateway/.env': [
    'PORT=4000',
    'RESTAURANT_SERVICE_URL=http://127.0.0.1:3001',
    'MENU_SERVICE_URL=http://127.0.0.1:3002',
    'CART_SERVICE_URL=http://127.0.0.1:3003',
    'ORDER_SERVICE_URL=http://127.0.0.1:3004',
    'RESERVATION_SERVICE_URL=http://127.0.0.1:3006',
    'TABLE_SERVICE_URL=http://127.0.0.1:3007',
    'DELIVERY_SERVICE_URL=http://127.0.0.1:3008',
    'DRIVER_SERVICE_URL=http://127.0.0.1:3009',
    'REVIEW_SERVICE_URL=http://127.0.0.1:3010',
    'PROMOTION_SERVICE_URL=http://127.0.0.1:3011',
    'AUTH_SERVICE_URL=http://127.0.0.1:4012',
  ],

  'auth-service/.env': [
    'PORT=4012',
    `MONGODB_URI=${MONGO}/AuthDB`,
    `JWT_SECRET=${JWT_SECRET}`,
    `SERVICE_API_KEY=${SERVICE_API_KEY}`,
    `ADMIN_EMAIL=${ADMIN_EMAIL}`,
    `ADMIN_PASSWORD=${ADMIN_PASSWORD}`,
  ],

  'frontend/.env': [
    'NEXT_PUBLIC_API_URL=http://localhost:4000/api',
    'API_URL=http://localhost:4000/api',
    'NEXT_PUBLIC_API_ORIGIN=http://localhost:4000',
  ],

  'services/restaurant-service/.env': [
    'PORT=3001',
    `MONGO_URI=${MONGO}/RestaurantsDB`,
    `JWT_SECRET=${JWT_SECRET}`,
  ],

  'services/menu-service/.env': [
    'PORT=3002',
    `MONGO_URI=${MONGO}/MenuDB`,
    `JWT_SECRET=${JWT_SECRET}`,
    'RESTAURANT_SERVICE_URL=http://127.0.0.1:3001',
  ],

  'services/cart-service/.env': [
    'PORT=3003',
    `MONGO_URI=${MONGO}/CartDB`,
    `JWT_SECRET=${JWT_SECRET}`,
    'MENU_SERVICE_URL=http://127.0.0.1:3002',
  ],

  'services/order-service/.env': [
    'PORT=3004',
    `MONGO_URI=${MONGO}/OrdersDB`,
    'MENU_SERVICE_URL=http://127.0.0.1:3002',
    'PROMOTION_SERVICE_URL=http://127.0.0.1:3011',
    'DELIVERY_SERVICE_URL=http://127.0.0.1:3008',
    `JWT_SECRET=${JWT_SECRET}`,
    `SERVICE_API_KEY=${SERVICE_API_KEY}`,
    `WEBHOOK_SECRET=${WEBHOOK_SECRET}`,
    'REVIEW_SERVICE_WEBHOOK_URL=http://127.0.0.1:3010/api/webhooks/orders',
    'PROMOTION_SERVICE_WEBHOOK_URL=http://127.0.0.1:3011/api/webhooks/orders',
  ],

  'services/reservation-service/.env': [
    'PORT=3006',
    `MONGODB_URI=${MONGO}/reservations_db`,
    `JWT_SECRET=${JWT_SECRET}`,
    'RESTAURANT_SERVICE_URL=http://127.0.0.1:3001',
    'TABLE_SERVICE_URL=http://127.0.0.1:3007',
    'ORDER_SERVICE_URL=http://127.0.0.1:3004',
    'SERVICE_TOKEN=FILL-THIS-AFTER-AUTH-IS-RUNNING',
  ],

  'services/table-service/.env': [
    'PORT=3007',
    `MONGODB_URI=${MONGO}/tables_db`,
    `JWT_SECRET=${JWT_SECRET}`,
  ],

  'services/delivery-service/.env': [
    'PORT=3008',
    `MONGODB_URI=${MONGO}/DeliveriesDB`,
    'DRIVER_SERVICE_URL=http://127.0.0.1:3009',
    'ORDER_SERVICE_URL=http://127.0.0.1:3004',
    `SERVICE_API_KEY=${SERVICE_API_KEY}`,
    `JWT_SECRET=${JWT_SECRET}`,
    'AUTH_DISABLED=false',
  ],

  'services/driver-service/.env': [
    'PORT=3009',
    `MONGODB_URI=${MONGO}/DriversDB`,
    `JWT_SECRET=${JWT_SECRET}`,
    'AUTH_DISABLED=false',
  ],

  'services/review-service/.env': [
    'PORT=3010',
    `MONGODB_URI=${MONGO}/ReviewsDB`,
    `JWT_SECRET=${JWT_SECRET}`,
    `WEBHOOK_SECRET=${WEBHOOK_SECRET}`,
    'CORS_ORIGINS=http://localhost:3000',
    'MOCK_EXTERNAL_SERVICES=false',
    'ORDER_SERVICE_URL=http://127.0.0.1:3004',
  ],

  'services/promotion-service/.env': [
    'PORT=3011',
    `MONGODB_URI=${MONGO}/PromotionsDB`,
    `JWT_SECRET=${JWT_SECRET}`,
    `WEBHOOK_SECRET=${WEBHOOK_SECRET}`,
    'CORS_ORIGINS=http://localhost:3000',
  ],
};

let written = 0;
let kept = 0;

for (const rel of Object.keys(files)) {
  const target = path.join(root, rel);
  if (fs.existsSync(target) && !force) {
    console.log(`kept     ${rel}`);
    kept += 1;
    continue;
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, files[rel].join('\n') + '\n', 'utf8');
  console.log(`written  ${rel}`);
  written += 1;
}

console.log('');
console.log(`${written} written, ${kept} kept.`);
console.log('');
console.log('The three shared secrets were generated once and used everywhere:');
console.log('  JWT_SECRET       every service');
console.log('  SERVICE_API_KEY  auth, order, delivery');
console.log('  WEBHOOK_SECRET   order, review, promotion');
console.log('');
console.log(`Admin account created on the first start of auth-service: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
console.log('');
console.log('LAST STEP - the reservation service token. With auth-service and api-gateway running:');
console.log('');
console.log('  curl -X POST http://localhost:4000/api/auth/service-token \\');
console.log(`       -H "content-type: application/json" -H "x-service-key: ${SERVICE_API_KEY}" \\`);
console.log('       -d "{\\"serviceName\\":\\"reservation-service\\"}"');
console.log('');
console.log('Put the accessToken from the response into services/reservation-service/.env as');
console.log('SERVICE_TOKEN=... and restart that service. Without it, booking a table fails with');
console.log('"Set SERVICE_TOKEN".');
