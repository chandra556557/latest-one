import fetch from 'node-fetch';
import crypto from 'crypto';
import { initializeDatabase, getDb } from '../server/services/database.js';

function parseArgs() {
  const args = process.argv.slice(2);
  const out = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--')) {
      const key = a.replace(/^--/, '');
      const next = args[i + 1];
      if (next && !next.startsWith('--')) {
        out[key] = next;
        i++;
      } else {
        out[key] = true;
      }
    }
  }
  return out;
}

async function main() {
  const { sessionId, language, serverUrl = 'http://localhost:3001' } = parseArgs();
  if (!sessionId) {
    console.error('Usage: node scripts/save_code_by_session.js --sessionId <id> [--language js] [--serverUrl http://localhost:3001]');
    process.exit(1);
  }

  const url = `${serverUrl}/api/codegen/code/${encodeURIComponent(sessionId)}${language ? `?language=${encodeURIComponent(language)}` : ''}`;

  console.log(`Fetching generated code from: ${url}`);
  const resp = await fetch(url);
  if (!resp.ok) {
    const text = await resp.text();
    console.error(`Failed to fetch code: HTTP ${resp.status} - ${text}`);
    process.exit(1);
  }
  const json = await resp.json();
  const code = json?.data?.code;
  if (!code || !code.trim()) {
    console.error('No generated code returned for this session.');
    process.exit(1);
  }

  await initializeDatabase();
  const db = getDb();
  const id = crypto.randomUUID();

  // Insert into generated_scripts, letting timestamps use defaults
  await db.run(
    'INSERT INTO generated_scripts (id, session_id, language, code) VALUES (?, ?, ?, ?)',
    [id, sessionId, language || null, code]
  );

  console.log(JSON.stringify({ status: 'success', data: { id, sessionId, language: language || null, size: code.length } }, null, 2));
}

main().catch(err => {
  console.error('Error saving script by session:', err);
  process.exit(1);
});