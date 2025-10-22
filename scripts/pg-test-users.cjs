const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

function loadEnv(filePath) {
  try {
    const envPath = path.resolve(filePath);
    const content = fs.readFileSync(envPath, 'utf8');
    content.split(/\r?\n/).forEach(line => {
      if (!line || /^\s*#/.test(line)) return;
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m) {
        let [, key, value] = m;
        value = (value || '').trim();
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
          value = value.slice(1, -1);
        }
        if (!(key in process.env)) {
          process.env[key] = value;
        }
      }
    });
    console.log('Loaded env from', envPath);
  } catch (err) {
    console.warn('No .env file found or cannot read:', err.message);
  }
}

loadEnv('.env');

const config = {
  host: process.env.PGHOST || 'localhost',
  port: parseInt(process.env.PGPORT || '5433', 10),
  database: process.env.PGDATABASE || 'crx',
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD || 'postgres',
  ssl: process.env.PGSSL ? { rejectUnauthorized: false } : undefined,
};

(async () => {
  const pool = new Pool(config);
  try {
    const uid = crypto.randomBytes(6).toString('hex');
    const id = crypto.randomUUID();
    const email = `apitest_${uid}@example.com`;
    const username = `apitest_${uid}`;
    const full_name = 'API Tester';
    const company_name = 'API Testers Inc';
    const password = await bcrypt.hash('TestPass123!', 10);
    const sql = `INSERT INTO users (id, email, username, full_name, company_name, password)
                 VALUES ($1, $2, $3, $4, $5, $6)`;
    const res = await pool.query(sql, [id, email, username, full_name, company_name, password]);
    console.log('Insert users result rowCount:', res.rowCount);
    const got = await pool.query('SELECT id, email, username FROM users WHERE id = $1', [id]);
    console.log('Selected:', got.rows[0]);
  } catch (err) {
    console.error('PG insert users failed:', err.message);
    if (err.code) console.error('Error code:', err.code);
  } finally {
    try { await pool.end(); } catch {}
  }
})();