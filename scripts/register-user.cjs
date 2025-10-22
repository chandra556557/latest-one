#!/usr/bin/env node
/**
 * Register a new user against local backend and print credentials.
 * - Sends plain password to match simplified backend.
 * - Calls /auth/register (JSON) and /auth/login (form) to verify.
 */
const crypto = require('crypto');
const http = require('http');

const PORT = process.env.PORT ? Number(process.env.PORT) : 3001;
const HOST = process.env.HOST || 'localhost';

function postJson(path, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = http.request({
      host: HOST,
      port: PORT,
      path,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data)
      }
    }, (res) => {
      let chunks = '';
      res.on('data', (d) => chunks += d);
      res.on('end', () => {
        try {
          const parsed = chunks ? JSON.parse(chunks) : {};
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(parsed);
          } else {
            const err = new Error(`HTTP ${res.statusCode}: ${chunks}`);
            err.statusCode = res.statusCode;
            err.body = parsed;
            reject(err);
          }
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function postForm(path, form) {
  return new Promise((resolve, reject) => {
    const data = new URLSearchParams(form).toString();
    const req = http.request({
      host: HOST,
      port: PORT,
      path,
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(data)
      }
    }, (res) => {
      let chunks = '';
      res.on('data', (d) => chunks += d);
      res.on('end', () => {
        try {
          const parsed = chunks ? JSON.parse(chunks) : {};
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(parsed);
          } else {
            const err = new Error(`HTTP ${res.statusCode}: ${chunks}`);
            err.statusCode = res.statusCode;
            err.body = parsed;
            reject(err);
          }
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

(async () => {
  const suffix = crypto.randomBytes(3).toString('hex');
  const username = `apitest_${suffix}`;
  const email = `${username}@example.com`;
  const full_name = 'Playwright Suite User';
  const company_name = 'Trae AI';
  const passwordPlain = 'TestPass123!';

  console.log('Registering user at', `http://${HOST}:${PORT}/auth/register`);

  try {
    const reg = await postJson('/auth/register', {
      email,
      username,
      full_name,
      company_name,
      password: passwordPlain,
      confirm_password: passwordPlain
    });
    console.log('Registration OK:', {
      user: reg.user,
      access_token: !!reg.access_token,
      refresh_token: !!reg.refresh_token
    });

    console.log('Verifying login at', `http://${HOST}:${PORT}/auth/login`);
    const login = await postForm('/auth/login', {
      username,
      password: passwordPlain
    });

    const output = {
      username,
      email,
      password: passwordPlain
    };

    console.log('CREATED_USER:', JSON.stringify(output, null, 2));
    console.log('TOKENS_PRESENT:', {
      access_token: !!login.access_token,
      refresh_token: !!login.refresh_token
    });
  } catch (err) {
    console.error('Error creating user:', err.message);
    if (err.body) {
      console.error('Server response:', JSON.stringify(err.body));
    }
    process.exitCode = 1;
  }
})();