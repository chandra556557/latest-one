#!/usr/bin/env node
/*
 * Create a new user via backend API and dump DB record.
 * - Reads .env for PORT and Postgres connection.
 * - Registers user, verifies login, and writes credentials to scripts/created-user.json
 * - Queries Postgres for the created user record and writes to scripts/created-user-db.json
 */
const fs = require('fs');
const http = require('http');
const crypto = require('crypto');
const { Pool } = require('pg');

function loadEnv(path) {
  try {
    if (!fs.existsSync(path)) return;
    const content = fs.readFileSync(path, 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m) {
        let val = m[2];
        // Remove optional surrounding quotes
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith('\'') && val.endsWith('\''))) {
          val = val.slice(1, -1);
        }
        process.env[m[1]] = val;
      }
    }
  } catch (e) {
    console.warn('Could not load .env:', e.message);
  }
}

loadEnv('.env');

const PORT = parseInt(process.env.PORT || '3001', 10);
const HOST = process.env.HOST || 'localhost';
const BASE_URL = `http://${HOST}:${PORT}`;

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
        'Content-Length': Buffer.byteLength(data),
        'Accept': 'application/json'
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
        'Content-Length': Buffer.byteLength(data),
        'Accept': 'application/json'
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

async function queryDb(username) {
  const pool = new Pool({
    host: process.env.PGHOST || 'localhost',
    port: parseInt(process.env.PGPORT || '5432', 10),
    database: process.env.PGDATABASE || 'playwright_suite',
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD || 'postgres',
    ssl: /^(1|true|yes)$/i.test(process.env.PGSSL || '') ? { rejectUnauthorized: false } : undefined,
  });
  try {
    const res = await pool.query(
      'SELECT id, email, username, full_name, company_name, password, created_at, updated_at, last_login FROM users WHERE username = $1',
      [username]
    );
    return res.rows[0] || null;
  } finally {
    await pool.end();
  }
}

(async function main() {
  const suffix = crypto.randomBytes(3).toString('hex');
  const username = `apitest_${suffix}`;
  const email = `${username}@example.com`;
  const full_name = 'API User';
  const company_name = 'Trae AI';
  const password = 'TestPass123!';

  console.log('Registering user at', `${BASE_URL}/auth/register`);
  const reg = await postJson('/auth/register', {
    email,
    username,
    full_name,
    company_name,
    password,
    confirm_password: password
  });

  console.log('Login to verify tokens at', `${BASE_URL}/auth/login`);
  const login = await postForm('/auth/login', { username, password });

  const creds = { username, email, password, access_token: login.access_token || reg.access_token, refresh_token: login.refresh_token || reg.refresh_token };
  fs.writeFileSync('scripts/created-user.json', JSON.stringify(creds, null, 2));

  const dbUser = await queryDb(username);
  fs.writeFileSync('scripts/created-user-db.json', JSON.stringify(dbUser, null, 2));

  console.log('Created user credentials written to scripts/created-user.json');
  console.log('DB record written to scripts/created-user-db.json');
})();