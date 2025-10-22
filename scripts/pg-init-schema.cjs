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

const ddl = `
    CREATE TABLE IF NOT EXISTS test_suites (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      tags TEXT,
      createdAt TIMESTAMP NOT NULL,
      updatedAt TIMESTAMP NOT NULL
    );
    CREATE TABLE IF NOT EXISTS test_cases (
      id TEXT PRIMARY KEY,
      suite_id TEXT,
      name TEXT NOT NULL,
      url TEXT,
      browser TEXT
    );
    CREATE TABLE IF NOT EXISTS test_steps (
      id TEXT PRIMARY KEY,
      case_id TEXT,
      type TEXT NOT NULL,
      target TEXT,
      value TEXT,
      description TEXT
    );
    CREATE TABLE IF NOT EXISTS executions (
      id TEXT PRIMARY KEY,
      suite_id TEXT NOT NULL,
      status TEXT NOT NULL,
      startTime TIMESTAMP NOT NULL,
      endTime TIMESTAMP,
      duration INTEGER,
      summary TEXT,
      reportUrl TEXT
    );
    CREATE TABLE IF NOT EXISTS ai_elements (
      id TEXT PRIMARY KEY,
      suite_id TEXT,
      url TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT,
      locator TEXT,
      selectors TEXT,
      aiSelectors TEXT,
      fallbackSelectors TEXT,
      aiConfidence DOUBLE PRECISION,
      metadata TEXT,
      updatedAt TIMESTAMP NOT NULL,
      UNIQUE (suite_id, url, name)
    );
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      username TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      company_name TEXT NOT NULL,
      password TEXT NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_login TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL,
      expires_at TIMESTAMP NOT NULL,
      revoked_at TIMESTAMP,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens(user_id);
    CREATE INDEX IF NOT EXISTS idx_refresh_tokens_token_hash ON refresh_tokens(token_hash);
`;

(async () => {
  const pool = new Pool(config);
  try {
    console.log('Connecting with config:', config);
    await pool.query(ddl);
    console.log('Schema ensured successfully.');
  } catch (err) {
    console.error('Schema init failed:', err.message);
    if (err.code) console.error('Error code:', err.code);
  } finally {
    try { await pool.end(); } catch {}
  }
})();