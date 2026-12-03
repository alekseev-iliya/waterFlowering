import {sendWateringReminders} from './reminders.mjs';

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const json = (body, status = 200) => Response.json(body, { status, headers });

const isId = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(v);
const isInterval = v => Number.isInteger(v) && v >= 1 && v <= 36500;
const isDate = v => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

function normalize(op) {
  if (!op || !isId(op.opId) || !isId(op.id)) return null;
  let name = null, interval = null, date = null;
  switch (op.kind) {
    case 'add':
      if (typeof op.name !== 'string' || op.name.length > 200) return null;
      name = op.name;
      if (!isInterval(op.interval) || !isDate(op.lastWatering)) return null;
      interval = op.interval;
      date = op.lastWatering;
      break;
    case 'interval':
      if (!isInterval(op.interval)) return null;
      interval = op.interval;
      break;
    case 'water':
      if (!isDate(op.lastWatering)) return null;
      date = op.lastWatering;
      break;
    case 'delete': break;
    default: return null;
  }
  return [op.opId, op.kind, op.id, name, interval, date];
}

async function authorized(request, secret) {
  const match = /^Bearer ([!-~]{24,128})$/.exec(request.headers.get('Authorization') || '');
  if (!match) return false;
  const encoder = new TextEncoder();
  const [a,b] = await Promise.all([match[1],secret].map(s => crypto.subtle.digest('SHA-256', encoder.encode(s))));
  const left = new Uint8Array(a), right = new Uint8Array(b);
  let diff = 0;
  for (let i=0; i<left.length; i++) diff |= left[i] ^ right[i];
  return diff === 0;
}

export default {
  async scheduled(controller, env) {
    await sendWateringReminders(controller, env);
  },
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path !== '/api/sync') return path.startsWith('/api/') ? json({error:'Not found'},404) : env.ASSETS.fetch(request);
    if (!env.DB || typeof env.HOUSEHOLD_KEY !== 'string' || !/^[!-~]{24,128}$/.test(env.HOUSEHOLD_KEY)) {
      return json({error:'Cloud sync is not configured'},503);
    }
    if (!await authorized(request, env.HOUSEHOLD_KEY)) return json({error:'Enter your household key'},401);
    if (!['GET','POST'].includes(request.method)) return json({error:'Method not allowed'},405);
    try {
      const db = env.DB.withSession('first-primary');
      const statements = [];
      let accepted = [];
      if (request.method === 'POST') {
        if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
          return json({error:'Expected JSON'},415);
        }
        // Read a bounded buffer even when no Content-Length is present.
        const reader = request.body?.getReader();
        if (!reader) return json({error:'Missing request body'},400);
        const decoder = new TextDecoder('utf-8', { fatal: true });
        let length = 0, text = '';
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            length += value.byteLength;
            if (length > 65536) {
              await reader.cancel();
              return json({error:'Request too large'},413);
            }
            text += decoder.decode(value,{stream:true});
          }
          text += decoder.decode();
        } catch { return json({error:'Invalid request body'},400); }
        let operations;
        try { operations = JSON.parse(text)?.operations; } catch { return json({error:'Invalid JSON'},400); }
        if (!Array.isArray(operations) || operations.length < 1 || operations.length > 25) return json({error:'Expected 1 to 25 changes'},400);
        const rows = operations.map(normalize);
        if (rows.some(row => !row)) return json({error:'Invalid plant change'},400);
        accepted = rows.map(row => row[0]);
        for (const row of rows) {
          statements.push(db.prepare('INSERT INTO sync_ops (op_id,kind,plant_id,name,interval,last_watering) VALUES (?,?,?,?,?,?) ON CONFLICT(op_id) DO NOTHING').bind(...row));
        }
      }
      statements.push(db.prepare('SELECT COALESCE(MAX(seq),0) AS revision FROM sync_ops'));
      statements.push(db.prepare('SELECT id,name,interval,last_watering AS lastWatering FROM plants WHERE deleted = 0 ORDER BY id'));
      const results = await db.batch(statements);
      return json({ revision: results.at(-2).results[0].revision, plants: results.at(-1).results, accepted });
    } catch (error) {
      console.error('Plant sync failed', error?.name);
      return json({error:'Cloud sync is temporarily unavailable'},503);
    }
  },
};
