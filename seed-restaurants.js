/**
 * seed-restaurants.js - adds 4 sample restaurants with menu items.
 *
 * Run (from the DineDash root folder, with all services started):
 *     node seed-restaurants.js
 *
 * Safe to run more than once: if restaurants already exist it does nothing.
 */
const fs = require('fs');
const path = require('path');
const { createRequire } = require('module');

const ROOT = __dirname;
const RESTAURANT_API = process.env.RESTAURANT_API || 'http://localhost:3001';
const MENU_API = process.env.MENU_API || 'http://localhost:3002';

function readEnv(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

const restaurantDir = path.join(ROOT, 'services', 'restaurant-service');
const secret = process.env.JWT_SECRET || readEnv(path.join(restaurantDir, '.env')).JWT_SECRET;
if (!secret) {
  console.error('JWT_SECRET not found. Make sure services/restaurant-service/.env exists.');
  process.exit(1);
}

let jwt;
try {
  jwt = createRequire(path.join(ROOT, 'services', 'table-service', 'package.json'))('jsonwebtoken');
} catch {
  console.error('Run first: cd services/table-service && npm install');
  process.exit(1);
}
const token = jwt.sign(
  { sub: 'seed-admin', email: 'admin@dinedash.local', role: 'admin' },
  secret,
  { expiresIn: '1h' },
);
const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

const DATA = [
  {
    name: 'Nile Grill House', cuisine: 'Egyptian Grill', address: '12 Corniche St, Giza',
    openingHours: '12:00-00:00',
    menu: [
      ['Mixed Grill Platter', 'Mains', 220, 'Kofta, kebab and chicken'],
      ['Grilled Chicken', 'Mains', 150, 'Half chicken with rice'],
      ['Baba Ghanoush', 'Starters', 45, ''],
      ['Umm Ali', 'Desserts', 55, 'Warm milk pudding'],
    ],
  },
  {
    name: 'Cairo Koshary Corner', cuisine: 'Egyptian Street Food', address: '5 Tahrir Sq, Cairo',
    openingHours: '09:00-23:00',
    menu: [
      ['Koshary Regular', 'Mains', 40, 'Rice, lentils, pasta, tomato sauce'],
      ['Koshary Large', 'Mains', 60, ''],
      ['Rice Pudding', 'Desserts', 25, ''],
      ['Lemon Mint', 'Drinks', 20, ''],
    ],
  },
  {
    name: 'Bella Napoli Pizzeria', cuisine: 'Italian', address: '33 Road 9, Maadi',
    openingHours: '11:00-01:00',
    menu: [
      ['Margherita', 'Pizza', 130, 'Tomato, mozzarella, basil'],
      ['Pepperoni', 'Pizza', 160, ''],
      ['Fettuccine Alfredo', 'Pasta', 145, ''],
      ['Tiramisu', 'Desserts', 70, ''],
    ],
  },
  {
    name: 'Sakura Sushi Bar', cuisine: 'Japanese', address: '8 Mohandessin St, Giza',
    openingHours: '13:00-23:30',
    menu: [
      ['Salmon Nigiri (4 pcs)', 'Sushi', 180, ''],
      ['California Roll (8 pcs)', 'Sushi', 165, ''],
      ['Miso Soup', 'Starters', 40, ''],
      ['Green Tea', 'Drinks', 25, ''],
    ],
  },
];

const unwrap = (body) => (body && typeof body === 'object' && 'data' in body ? body.data : body);

async function call(url, init) {
  let res;
  try {
    res = await fetch(url, init);
  } catch {
    throw new Error(`Cannot reach ${url}. Is that service running?`);
  }
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = text; }
  if (!res.ok) throw new Error(`${url} -> ${res.status}: ${text.slice(0, 300)}`);
  return unwrap(json);
}

(async () => {
  const existing = await call(`${RESTAURANT_API}/restaurants`);
  const list = Array.isArray(existing) ? existing : existing?.data || existing?.items || [];
  if (list.length) {
    console.log(`Already ${list.length} restaurants, skipping. Nothing changed.`);
    return;
  }

  let restaurants = 0;
  let items = 0;
  for (const { menu, ...restaurant } of DATA) {
    const created = await call(`${RESTAURANT_API}/restaurants`, {
      method: 'POST', headers, body: JSON.stringify(restaurant),
    });
    const id = created?._id || created?.id;
    if (!id) throw new Error(`Restaurant "${restaurant.name}" was created but no id came back.`);
    restaurants += 1;
    for (const [name, category, price, description] of menu) {
      await call(`${MENU_API}/menu-items`, {
        method: 'POST', headers,
        body: JSON.stringify({ restaurantId: id, name, category, price, ...(description && { description }) }),
      });
      items += 1;
    }
    console.log(`  + ${restaurant.name} (${menu.length} menu items)`);
  }
  console.log(`\nDone: ${restaurants} restaurants and ${items} menu items added.`);
  console.log('Next: node seed-tables.js   (adds the table layout to each restaurant)');
})().catch((err) => {
  console.error(`\nFailed: ${err.message}`);
  process.exit(1);
});
