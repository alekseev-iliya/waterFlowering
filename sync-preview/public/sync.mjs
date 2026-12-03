export const format = 'waterflowering';
export const cacheKey = 'waterflowering-sync-v1';
const empty = () => ({revision: -1, plants: [], pending: []});
export function readState(storage) {
  const serialized = storage.getItem(cacheKey);
  return serialized ? JSON.parse(serialized) : empty();
}
export function localToday(now = new Date()) {
  const pad = n => String(n).padStart(2,'0');
  return now.getFullYear() + '-' + pad(now.getMonth()+1) + '-' + pad(now.getDate());
}
export function daysUntil(plant, today) {
  return Math.round((Date.parse(plant.lastWatering) - Date.parse(today)) / 86400000) + plant.interval;
}
export function nextDate(plant) {
  return new Date(Date.parse(plant.lastWatering) + plant.interval * 86400000).toISOString().slice(0,10);
}
export function validDate(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === v;
}
export const validInterval = n => Number.isInteger(n) && n >= 1 && n <= 36500;
export function parseBackup(text) {
  const data = JSON.parse(text);
  if (!data || data.format !== format || data.version !== 1 || !Array.isArray(data.plants)) {
    throw new Error('Not a supported WaterFlowering backup.');
  }
  const ids = new Set();
  return data.plants.map((p,i) => {
    if (!p || typeof p.id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(p.id) || ids.has(p.id)
      || typeof p.name !== 'string' || p.name.length > 200 || !validInterval(p.interval) || !validDate(p.lastWatering)) {
      throw new Error('Plant ' + (i+1) + ' has invalid or duplicate data. Nothing was imported.');
    }
    ids.add(p.id);
    return {id:p.id,name:p.name,interval:p.interval,lastWatering:p.lastWatering};
  });
}
export function visiblePlants(state) {
  const plants = new Map(state.plants.map(p => [p.id, {...p}]));
  const deleted = new Set();
  for (const op of state.pending) {
    const current = plants.get(op.id);
    if (op.kind === 'add' && !current && !deleted.has(op.id)) {
      plants.set(op.id,{id:op.id,name:op.name,interval:op.interval,lastWatering:op.lastWatering});
    } else if (op.kind === 'delete') {
      plants.delete(op.id);
      deleted.add(op.id);
    } else if (op.kind === 'interval' && current) {
      current.interval = op.interval;
    } else if (op.kind === 'water' && current && op.lastWatering > current.lastWatering) {
      current.lastWatering = op.lastWatering;
    }
  }
  return [...plants.values()];
}
export async function locked(action) {
  return globalThis.navigator?.locks ? navigator.locks.request(cacheKey,action) : action();
}
export async function queue(storage, operations) {
  await locked(() => {
    const current = readState(storage);
    if (current.pending.length + operations.length > 5000) throw new Error('Sync existing changes before adding more.');
    const pending = operations.map(op => ({...op, opId: crypto.randomUUID()}));
    storage.setItem(cacheKey,JSON.stringify({...current,pending:[...current.pending,...pending]}));
  });
}
export async function sync(storage, fetcher, token) {
  const current = readState(storage);
  const batch = current.pending.slice(0,25);
  const options = {headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(10000)};
  if (batch.length) {
    options.method = 'POST';
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify({operations:batch});
  }
  const response = await fetcher('/api/sync',options);
  if (!response.ok) {
    const message = (await response.json().catch(() => ({}))).error || 'Cloud sync is unavailable.';
    throw Object.assign(new Error(message),{status:response.status});
  }
  const data = await response.json();
  if (!Number.isSafeInteger(data.revision) || !Array.isArray(data.plants) || !Array.isArray(data.accepted)) {
    throw new Error('Invalid sync response; local changes were retained.');
  }
  const sent = new Set(batch.map(op => op.opId));
  const acknowledged = new Set(data.accepted.filter(id => sent.has(id)));
  if (acknowledged.size !== sent.size) throw new Error('Changes not confirmed yet. They were saved locally.');
  return await locked(() => {
    const latest = readState(storage);
    const snapshot = data.revision >= latest.revision ? {revision:data.revision,plants:data.plants} : latest;
    const pending = latest.pending.filter(op => !acknowledged.has(op.opId));
    storage.setItem(cacheKey,JSON.stringify({...snapshot,pending}));
    return pending.length;
  });
}
