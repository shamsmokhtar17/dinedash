/**
 * fix-service-token.js - gives the Reservation Service its admin token.
 *
 * Run (from the DineDash root folder):
 *     node fix-service-token.js
 *
 * Then close the Reservation window and start it again.
 */
const fs = require('fs');
const path = require('path');
const { createRequire } = require('module');

const ROOT = __dirname;
const reservationDir = path.join(ROOT, 'services', 'reservation-service');
const envPath = path.join(reservationDir, '.env');

if (!fs.existsSync(envPath)) {
  console.error('services/reservation-service/.env not found. Run: node setup-local.js');
  process.exit(1);
}

function readEnv(file) {
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

const secret = readEnv(envPath).JWT_SECRET;
if (!secret) {
  console.error('JWT_SECRET missing from services/reservation-service/.env. Run: node setup-local.js');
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
  { sub: 'reservation-service', email: 'service@dinedash.local', role: 'admin' },
  secret,
  { expiresIn: '365d' },
);

let text = fs.readFileSync(envPath, 'utf8');
if (/^SERVICE_TOKEN=.*$/m.test(text)) {
  text = text.replace(/^SERVICE_TOKEN=.*$/m, `SERVICE_TOKEN=${token}`);
} else {
  text = `${text.replace(/\s*$/, '')}\nSERVICE_TOKEN=${token}\n`;
}
fs.writeFileSync(envPath, text);

console.log('SERVICE_TOKEN written to services/reservation-service/.env');
console.log('Valid for 365 days, signed with the same JWT_SECRET as the other services.');
console.log('\nNow close the Reservation window and start it again:');
console.log('    cd services\\reservation-service');
console.log('    npm run start:dev');
