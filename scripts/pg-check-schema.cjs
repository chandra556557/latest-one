const { Pool } = require('pg');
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
  port: parseInt(process.env.PGPORT || '5432', 10),
  database: process.env.PGDATABASE || 'playwright_suite',
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD || 'postgres',
  ssl: process.env.PGSSL ? { rejectUnauthorized: false } : undefined,
};

(async () => {
  const pool = new Pool(config);
  try {
    console.log('Connecting with config:', config);
    const tables = [
      'users','refresh_tokens','test_suites','test_cases','test_steps','executions','ai_elements'
    ];
    for (const t of tables) {
      const q = `SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name=$1) AS exists;`;
      const r = await pool.query(q, [t]);
      console.log(`${t}:`, r.rows[0]?.exists ? 'present' : 'missing');
    }
  } catch (err) {
    console.error('Schema check failed:', err.message);
    if (err.code) console.error('Error code:', err.code);
  } finally {
    try { await pool.end(); } catch {}
  }
})();