// Seeds a test database with the AI instructions server.js keeps in kv_cache ('server_text'),
// from the same file the admin "Update AI instructions" button uploads.
import { readFileSync } from 'node:fs';
const text = readFileSync(new URL('../data/server-text.json', import.meta.url), 'utf8');
export const seedServerText = db => db.prepare("INSERT OR REPLACE INTO kv_cache(key,value,updated_at) VALUES('server_text',?,?)").run(JSON.stringify(JSON.parse(text)), new Date().toISOString());
