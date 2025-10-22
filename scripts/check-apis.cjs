const crypto = require('crypto');
const fs = require('fs');

function loadEnv(path) {
  if (fs.existsSync(path)) {
    const content = fs.readFileSync(path, 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m) process.env[m[1]] = m[2];
    }
  }
}

async function request(path, { method = 'GET', headers = {}, body = null, token = null } = {}) {
  headers = { ...headers };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${path}`, { method, headers, body });
  const text = await res.text();
  return { status: res.status, body: text };
}

function logResult(label, res) {
  console.log(label, res.status, res.body);
}

loadEnv('.env');

const PORT = parseInt(process.env.PORT || '3001', 10);
const BASE_URL = `http://localhost:${PORT}`;

function encryptPassword(plain) {
  // Removed AES encryption; use plain password
  return plain;
}

(async function main() {
  console.log('Checking backend APIs on', BASE_URL);

  // Health/touch
  logResult('GET /auth/touch', await request('/auth/touch'));

  // Register a user
  const uid = crypto.randomBytes(6).toString('hex');
  const username = `apitest_${uid}`;
  const email = `${username}@example.com`;
  const passwordPlain = 'TestPass123!';
  const regBody = JSON.stringify({
    email,
    username,
    full_name: 'API Tester',
    company_name: 'API Testers Inc',
    password: passwordPlain,
    confirm_password: passwordPlain,
  });
  logResult('POST /auth/register', await request('/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: regBody
  }));

  // Login to get tokens
  const form = new URLSearchParams({ username, password: passwordPlain });
  const loginRes = await request('/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form
  });
  logResult('POST /auth/login', loginRes);

  let accessToken, refreshToken;
  try {
    const parsed = JSON.parse(loginRes.body);
    accessToken = parsed.access_token;
    refreshToken = parsed.refresh_token;
  } catch {}

  // Me (requires bearer)
  logResult('GET /auth/me', await request('/auth/me', { token: accessToken }));

  // Refresh
  const refreshRes = await request('/auth/refresh', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: refreshToken })
  });
  logResult('POST /auth/refresh', refreshRes);
})();