const crypto = require('crypto');

const PORT = parseInt(process.env.PORT || '3001', 10);
const BASE_URL = `http://localhost:${PORT}`;

async function run() {
  const uid = crypto.randomBytes(6).toString('hex');
  const username = `apitest_${uid}`;
  const email = `${username}@example.com`;
  const passwordPlain = 'TestPass123!';

  // Register
  const regRes = await fetch(`${BASE_URL}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({
      email,
      username,
      full_name: 'API Tester',
      company_name: 'API Testers Inc',
      password: passwordPlain,
      confirm_password: passwordPlain,
    })
  });
  const regText = await regRes.text();
  console.log('Register:', regRes.status, regText);

  // Login
  const form = new URLSearchParams({ username, password: passwordPlain });
  const loginRes = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json' },
    body: form
  });
  const loginText = await loginRes.text();
  console.log('Login:', loginRes.status, loginText);
}

run().catch(err => console.error(err));