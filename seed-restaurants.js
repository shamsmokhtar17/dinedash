/**
 * seed-restaurants.js - adds demo restaurants and their menus.
 *
 * Run (from the DineDash-Integrated root folder):
 *     node seed-restaurants.js
 *
 * Requires: api-gateway (4000), restaurant-service (3001) and menu-service (3002) running.
 * Safe to run more than once: restaurants that already exist are skipped.
 */
const fs = require('fs');
const path = require('path');
const { createRequire } = require('module');

const ROOT = __dirname;
const GATEWAY = process.env.GATEWAY_URL || 'http://localhost:4000/api';
const restaurantDir = path.join(ROOT, 'services', 'restaurant-service');

function readEnv(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

const secret = process.env.JWT_SECRET || readEnv(path.join(restaurantDir, '.env')).JWT_SECRET;
if (!secret) {
  console.error('JWT_SECRET not found. Make sure services/restaurant-service/.env exists.');
  process.exit(1);
}

let jwt;
try {
  jwt = createRequire(path.join(restaurantDir, 'package.json'))('jsonwebtoken');
} catch {
  console.error('Run first: cd services/restaurant-service && npm install');
  process.exit(1);
}

const token = jwt.sign(
  { sub: 'seed-admin', email: 'admin@dinedash.local', role: 'admin' },
  secret,
  { expiresIn: '1h' },
);

const DATA = [
  {
    name: 'Abou El Sid',
    cuisine: 'Egyptian',
    address: '26 July St, Zamalek, Cairo',
    phone: '02 2735 9640',
    openingHours: '13:00-01:00',
    menu: [
      { name: 'Molokhia with rabbit', category: 'Main', price: 145, description: 'Slow-cooked molokhia served with rice and rabbit.' },
      { name: 'Stuffed pigeon', category: 'Main', price: 165, description: 'Fully boned pigeon stuffed with herbed rice.' },
      { name: 'Koshary', category: 'Main', price: 65, description: 'Rice, lentils and pasta with spiced tomato sauce.' },
      { name: 'Om Ali', category: 'Dessert', price: 85, description: 'Warm bread pudding with milk, nuts and raisins.' },
      { name: 'Sugarcane juice', category: 'Drink', price: 35, description: 'Fresh pressed sugarcane, served cold.' },
    ],
  },
  {
    name: 'Zooba',
    cuisine: 'Egyptian street food',
    address: 'Road 9, Maadi, Cairo',
    phone: '02 2358 7000',
    openingHours: '08:00-02:00',
    menu: [
      { name: "Ta'ameya sandwich", category: 'Main', price: 25, description: 'Fava bean falafel in baladi bread with tahini.' },
      { name: 'Koshary bowl', category: 'Main', price: 60, description: 'Street-style koshary with crispy onions.' },
      { name: 'Hawawshi', category: 'Main', price: 90, description: 'Spiced minced beef baked inside baladi bread.' },
      { name: 'Beetroot burger', category: 'Main', price: 110, description: 'Beetroot and bean patty with pickles and tahini.' },
      { name: 'Hibiscus iced tea', category: 'Drink', price: 25, description: 'Cold karkade, lightly sweetened.' },
    ],
  },
  {
    name: 'Koshary El Tahrir',
    cuisine: 'Koshary',
    address: '12 Tahrir St, Downtown, Cairo',
    phone: '02 2574 0000',
    openingHours: '09:00-02:00',
    menu: [
      { name: 'Koshary small', category: 'Main', price: 30, description: 'The classic bowl, small size.' },
      { name: 'Koshary large', category: 'Main', price: 45, description: 'The classic bowl, large size, extra crispy onions.' },
      { name: 'Extra daqqa sauce', category: 'Side', price: 10, description: 'Garlic and vinegar sauce on the side.' },
      { name: 'Rice pudding', category: 'Dessert', price: 35, description: 'Baked rice pudding with cinnamon.' },
    ],
  },
  {
    name: 'Crave',
    cuisine: 'International',
    address: 'Arkan Plaza, Sheikh Zayed, Giza',
    phone: '02 3850 4000',
    openingHours: '11:00-01:00',
    menu: [
      { name: 'Grilled chicken platter', category: 'Main', price: 210, description: 'Half chicken with rice and garlic sauce.' },
      { name: 'Beef burger', category: 'Main', price: 195, description: 'Beef patty, cheddar, pickles and house sauce.' },
      { name: 'Caesar salad', category: 'Side', price: 130, description: 'Romaine, parmesan and grilled chicken.' },
      { name: 'Cheesecake', category: 'Dessert', price: 95, description: 'New York style slice with berry coulis.' },
    ],
  },
];

const list = (d) => (Array.isArray(d) ? d : d?.data ?? []);
const idOf = (b) => b?.data?._id || b?._id || b?.data?.id || b?.id;

async function main() {
  const res = await fetch(`${GATEWAY}/restaurants`);
  if (!res.ok) throw new Error(`restaurants answered ${res.status}`);
  const existing = list(await res.json());
  const have = new Set(existing.map((r) => (r.name || '').toLowerCase()));

  let created = 0, skipped = 0, items = 0, failed = 0;

  for (const r of DATA) {
    if (have.has(r.name.toLowerCase())) {
      skipped++;
      console.log(`- ${r.name} already exists, skipped`);
      continue;
    }
    const resp = await fetch(`${GATEWAY}/restaurants`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name: r.name, cuisine: r.cuisine, address: r.address,
        phone: r.phone, openingHours: r.openingHours, isOpen: true,
      }),
    });
    if (!resp.ok) {
      failed++;
      console.log(`FAIL ${r.name}: ${resp.status} ${await resp.text()}`);
      continue;
    }
    const id = idOf(await resp.json());
    created++;
    console.log(`OK ${r.name} (${id})`);

    for (const m of r.menu) {
      const mr = await fetch(`${GATEWAY}/menu-items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ restaurantId: id, ...m, isAvailable: true }),
      });
      if (mr.ok) { items++; console.log(`   + ${m.name} (${m.price} EGP)`); }
      else { failed++; console.log(`   FAIL ${m.name}: ${mr.status} ${await mr.text()}`); }
    }
  }

  console.log(`\nDone: ${created} restaurants created, ${skipped} skipped, ${items} menu items added, ${failed} failed.`);
}

main().catch((e) => {
  console.error('Error:', e.message);
  console.error('Make sure the api-gateway, restaurant-service and menu-service are running.');
  process.exit(1);
});
