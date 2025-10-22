import { Pool } from 'pg';

let pool;
let initialized = false;

function mapSql(sql) {
  let i = 0;
  let mapped = sql.replace(/\?/g, () => `$${++i}`);
  mapped = mapped.replace(/datetime\('now'\)/g, 'CURRENT_TIMESTAMP');
  return mapped;
}

export async function initializeDatabase() {
  if (initialized) return getDb();

  const sslFlag = (process.env.PGSSL || '').trim().toLowerCase();
  const sslEnabled = sslFlag === '1' || sslFlag === 'true' || sslFlag === 'yes';
  pool = new Pool({
    host: process.env.PGHOST || 'localhost',
    port: parseInt(process.env.PGPORT || '5432', 10),
    database: process.env.PGDATABASE || 'playwright_suite',
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD || 'postgres',
    ssl: sslEnabled ? { rejectUnauthorized: false } : undefined,
  });

  // Create required tables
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
    CREATE INDEX IF NOT EXISTS idx_test_cases_suite_id ON test_cases(suite_id);
    CREATE TABLE IF NOT EXISTS test_steps (
      id TEXT PRIMARY KEY,
      case_id TEXT,
      type TEXT NOT NULL,
      target TEXT,
      value TEXT,
      description TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_test_steps_case_id ON test_steps(case_id);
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
    CREATE INDEX IF NOT EXISTS idx_executions_suite_id ON executions(suite_id);
    CREATE INDEX IF NOT EXISTS idx_executions_status ON executions(status);
    CREATE INDEX IF NOT EXISTS idx_executions_start_time ON executions(startTime);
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
    CREATE INDEX IF NOT EXISTS idx_ai_elements_url ON ai_elements(url);
    CREATE INDEX IF NOT EXISTS idx_ai_elements_suite_url_name ON ai_elements(suite_id, url, name);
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
    CREATE TABLE IF NOT EXISTS generated_scripts (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      language TEXT,
      code TEXT NOT NULL,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_generated_scripts_session ON generated_scripts(session_id);
  `;
  await pool.query(ddl);

  initialized = true;
  console.log('Connected to Postgres and ensured schema.');
  return getDb();
}

export function getDb() {
  if (!pool) {
    throw new Error('Database not initialized. Call initializeDatabase() first.');
  }
  return {
    async get(sql, params = []) {
      try {
        const mapped = mapSql(sql);
        const res = await pool.query(mapped, params);
        return res.rows[0] || null;
      } catch (err) {
        console.error('[DB:get] error', { sql, params, code: err.code, message: err.message });
        throw err;
      }
    },
    async all(sql, params = []) {
      try {
        const mapped = mapSql(sql);
        const res = await pool.query(mapped, params);
        return res.rows || [];
      } catch (err) {
        console.error('[DB:all] error', { sql, params, code: err.code, message: err.message });
        throw err;
      }
    },
    async run(sql, params = []) {
      try {
        const mapped = mapSql(sql);
        const res = await pool.query(mapped, params);
        return { changes: res.rowCount };
      } catch (err) {
        console.error('[DB:run] error', { sql, params, code: err.code, message: err.message });
        throw err;
      }
    },
    async exec(sql) {
      try {
        await pool.query(sql);
        return true;
      } catch (err) {
        console.error('[DB:exec] error', { sql, code: err.code, message: err.message });
        throw err;
      }
    },
    async close() {
      await pool.end();
    }
  };
}
