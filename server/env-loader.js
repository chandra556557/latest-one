import fs from 'fs';
import path from 'path';

function loadEnvFile(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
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
    console.log(`[env-loader] Loaded ${filePath}`);
    return true;
  } catch (err) {
    return false;
  }
}

const cwd = process.cwd();
const candidates = [];
if (process.env.NODE_ENV === 'production') {
  candidates.push(path.join(cwd, '.env.production'));
}
// Always attempt base .env as fallback
candidates.push(path.join(cwd, '.env'));

for (const p of candidates) {
  if (loadEnvFile(p)) break;
}