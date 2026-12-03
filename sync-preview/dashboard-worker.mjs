// Generated from the sync-preview client modules for the Cloudflare dashboard editor.
const files = {
  "/": [
    "text/html;charset=utf-8",
    "<!doctype html>\n<html>\n<head>\n  <meta charset=\"utf-8\" />\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" />\n  <meta name=\"referrer\" content=\"no-referrer\" />\n  <title>WaterFlowering Sync</title>\n\n  <style>\n    * { box-sizing: border-box; }\n\n    body {\n      font-family: -apple-system, BlinkMacSystemFont, \"SF Pro Text\", Arial;\n      margin: 0;\n      background: #f6f6f8;\n      color: #1c1c1e;\n    }\n\n    .container {\n      max-width: 500px;\n      margin: 0 auto;\n      padding: 16px;\n    }\n\n    h2 {\n      text-align: center;\n      font-weight: 600;\n      margin-bottom: 16px;\n    }\n\n    .input-card {\n      background: white;\n      padding: 12px;\n      border-radius: 14px;\n      box-shadow: 0 2px 10px rgba(0,0,0,0.05);\n      margin-bottom: 16px;\n    }\n\n    input {\n      width: 100%;\n      padding: 12px;\n      margin: 6px 0;\n      border: 1px solid #e5e5ea;\n      border-radius: 10px;\n      font-size: 16px;\n    }\n\n    button {\n      width: 100%;\n      padding: 12px;\n      margin-top: 8px;\n      border: none;\n      border-radius: 12px;\n      font-size: 16px;\n      font-weight: 500;\n      color: white;\n    }\n\n    .add-btn { background: #ff8c42; }\n    .water-btn { background: #34c759; }\n    .back-btn { background: #444; }\n    .save-btn { background: #007aff; }\n    .delete-btn { background: #ff3b30; }\n\n    #list {\n      display: grid;\n      grid-template-columns: repeat(2, 1fr);\n      gap: 10px;\n    }\n\n    .card {\n      border-radius: 16px;\n      padding: 12px;\n      box-shadow: 0 2px 10px rgba(0,0,0,0.05);\n      min-height: 80px;\n    }\n\n    .card:active {\n      transform: scale(0.98);\n    }\n\n    .title {\n      font-size: 16px;\n      font-weight: 600;\n    }\n\n    .status {\n      font-size: 13px;\n      margin-top: 6px;\n      font-weight: 600;\n    }\n\n    .meta {\n      font-size: 14px;\n      color: #666;\n      margin-top: 4px;\n    }\n\n    .normal { background: white; }\n    .warning { background: #fff6d6; }\n    .danger { background: #ffe5e5; }\n    [hidden] { display: none !important; }\n    #syncStatus, #message { font-size: 15px; }\n    summary, button { cursor: pointer; }\n    .card-select { color: #1c1c1e; text-align: left; margin: 0; border: 0; }\n    .plant-detail { cursor: pointer; }\n    .settings-title {\n      display: flex;\n      align-items: center;\n      justify-content: center;\n      gap: .45rem;\n      min-height: 44px;\n      margin-bottom: 12px;\n      list-style: none;\n    }\n    .settings-title::-webkit-details-marker { display: none; }\n    .settings-title h2 { margin: 0; }\n    .settings-title::after {\n      content: \"\";\n      width: .43rem;\n      height: .43rem;\n      border-right: 2px solid currentColor;\n      border-bottom: 2px solid currentColor;\n      transform: translateY(-2px) rotate(45deg);\n    }\n    #settingsMenu[open] > .settings-title::after {\n      transform: translateY(2px) rotate(225deg);\n    }\n    .settings-title:focus-visible { outline: 2px solid #007aff; outline-offset: 2px; }\n  </style>\n</head>\n\n<body>\n<main class=\"container\">\n  <details id=\"settingsMenu\">\n    <summary class=\"settings-title\"><h2>WaterFlowering</h2></summary>\n    <div class=\"input-card\">\n      <details id=\"cloudDetails\">\n        <summary>Cloud sync</summary>\n        <form id=\"connectForm\">\n          <label for=\"key\">Household key</label>\n          <input id=\"key\" type=\"password\" minlength=\"24\" maxlength=\"128\" autocomplete=\"off\" required />\n          <button class=\"save-btn\">Connect</button>\n        </form>\n        <button type=\"button\" class=\"back-btn\" id=\"disconnect\" hidden>Disconnect cloud sync</button>\n        <p>The local copy stays on this device when you disconnect.</p>\n      </details>\n      <p id=\"syncStatus\" role=\"status\"></p>\n    </div>\n    <section class=\"input-card\">\n      <details>\n        <summary>Backup &amp; import</summary>\n        <p>Import adds missing plants by ID. It does not replace existing plants.</p>\n        <button type=\"button\" class=\"save-btn\" id=\"exportBackup\">Download backup</button>\n        <button type=\"button\" class=\"back-btn\" id=\"chooseBackup\">Import from file</button>\n        <input type=\"file\" id=\"backupFile\" accept=\".json,application/json\" hidden />\n      </details>\n    </section>\n  </details>\n  <form id=\"addForm\" class=\"input-card\">\n    <input id=\"plantName\" aria-label=\"Plant name\" placeholder=\"Plant name\" maxlength=\"200\" required />\n    <input id=\"days\" aria-label=\"Watering interval in days\" type=\"number\" placeholder=\"Watering interval (days)\" min=\"1\" max=\"36500\" step=\"1\" required />\n    <label for=\"date\">Last watered (optional)</label>\n    <input id=\"date\" type=\"date\" />\n    <button class=\"add-btn\">Add plant</button>\n  </form>\n  <p id=\"message\" role=\"status\"></p>\n  <div id=\"list\"></div>\n</main>\n<script type=\"module\" src=\"/app.mjs\"></script>\n</body>\n</html>\n"
  ],
  "/app.mjs": [
    "text/javascript;charset=utf-8",
    "import {format,readState,visiblePlants,queue,sync,localToday,daysUntil,nextDate,parseBackup,validInterval,validDate,cacheKey} from './sync.mjs';\n\nconst $ = id => document.getElementById(id);\nconst msg = s => { $('message').textContent = s; };\nconst status = s => { $('syncStatus').textContent = s; };\nconst tokenKey = 'waterflowering-household-key';\nlet token = sessionStorage.getItem(tokenKey) || '';\nlet selectedId, busy = false, kicked = false;\nfunction element(tag,text,className) {\n  const node=document.createElement(tag);\n  node.textContent=text;\n  if(className) node.className=className;\n  return node;\n}\nfunction button(label,css,fn) {\n  const b=element('button',label,css);\n  b.type='button';\n  b.addEventListener('click',fn);\n  return b;\n}\nfunction render() {\n  $('connectForm').hidden=!!token;\n  $('disconnect').hidden=!token;\n  const list=$('list'), today=localToday();\n  const plants=visiblePlants(readState(localStorage)).sort((a,b)=>daysUntil(a,today)-daysUntil(b,today));\n  const selected=plants.find(p=>p.id===selectedId);\n  list.replaceChildren();\n  if (selected) {\n    const card=element('div','','card normal plant-detail');\n    const goBack=()=>{selectedId=undefined;render();};\n    card.addEventListener('click',event=>{\n      const target=event.target instanceof Element ? event.target : event.target?.parentElement;\n      if (!target || event.defaultPrevented || target.closest(\n        'button,input,textarea,select,label,a,summary,[role=\"button\"],[contenteditable]'\n      )) return;\n      goBack();\n    });\n    const edit=element('input','');\n    edit.type='number';edit.min='1';edit.max='36500';edit.step='1';\n    edit.setAttribute('aria-label','New watering interval'); edit.value=selected.interval;\n    card.append(element('h3',selected.name || 'Unnamed plant'), element('p','Last: '+selected.lastWatering),\n      element('p','Next: '+nextDate(selected)),edit,\n      button('Save interval','save-btn',()=>{\n        if (!validInterval(Number(edit.value))) { msg('Enter a whole number between 1 and 36500.'); return; }\n        change([{kind:'interval',id:selected.id,interval:Number(edit.value)}]);\n      }),\n      button('Watered','water-btn',()=>{selectedId=undefined;change([{kind:'water',id:selected.id,lastWatering:localToday()}]);}),\n      button('Delete','delete-btn',()=>{\n        if(confirm('Delete this plant from the shared list?')) {selectedId=undefined;change([{kind:'delete',id:selected.id}]);}\n      }),\n      button('Back','back-btn',goBack));\n    list.append(card);\n    return;\n  }\n  selectedId=undefined;\n  if(!plants.length) list.append(element('p','No plants yet.'));\n  for(const p of plants) {\n    const days=daysUntil(p,today);\n    const card=button('', 'card card-select '+(days<0?'danger':days<=2?'warning':'normal'),()=>{selectedId=p.id;render();});\n    card.append(element('div', p.name || 'Unnamed plant', 'title'),\n      element('div', days===0 ? 'Полить сегодня' : days<0 ? 'Полив пропущен дней: '+(-days) : days+'d', 'status'));\n    list.append(card);\n  }\n}\nfunction localStatus() {\n  const n=readState(localStorage).pending.length;\n  return n ? n+' unsynced change'+(n===1?'':'s') : 'Local copy ready';\n}\nasync function refresh() {\n  if(busy){ kicked=true; return; }\n  if(!token || !navigator.onLine){status(localStatus()+(token?' · Offline':' · Cloud disconnected'));return;}\n  busy=true;\n  const keyUsed=token;\n  try {\n    let count;\n    status('Syncing…');\n    do {\n      count=await sync(localStorage,fetch.bind(window),keyUsed);\n      render();\n    } while(count && token===keyUsed && navigator.onLine);\n    status(token===keyUsed ? (count ? localStatus() : 'Synced') : localStatus()+' · Cloud disconnected');\n  } catch(e) {\n    if(e.status===401 && token===keyUsed) {\n      token='';sessionStorage.removeItem(tokenKey);render();$('cloudDetails').open=true;\n    }\n    status(localStatus()+' · '+(e.status ? e.message : 'Could not reach the server; changes stay on this device'));\n  } finally {\n    busy=false;\n    if(kicked){kicked=false;void refresh();}\n  }\n}\nasync function change(ops) {\n  try {\n    await queue(localStorage,ops);\n    msg('');\n    render();\n    void refresh();\n    return true;\n  } catch(e) {\n    msg('Nothing was saved on this device: '+e.message);\n    return false;\n  }\n}\n$('connectForm').addEventListener('submit',e=>{\n  e.preventDefault();\n  token=$('key').value.trim();\n  if (!/^[!-~]{24,128}$/.test(token)) { token=''; msg('Enter your household key without spaces.'); return; }\n  sessionStorage.setItem(tokenKey,token);\n  $('key').value='';\n  msg('');render();void refresh();\n});\n$('disconnect').addEventListener('click',()=>{token='';sessionStorage.removeItem(tokenKey);render();void refresh();});\n$('addForm').addEventListener('submit',async e=>{\n  e.preventDefault();\n  const name=$('plantName').value.trim(), interval=Number($('days').value), lastWatering=$('date').value||localToday();\n  if(!name||name.length>200||!validInterval(interval)||!validDate(lastWatering)){msg('Check the name, interval, and date.');return;}\n  if(await change([{kind:'add',id:crypto.randomUUID(),name,interval,lastWatering}])) e.target.reset();\n});\n$('exportBackup').addEventListener('click',()=>{\n  const data={format,version:1,plants:visiblePlants(readState(localStorage))};\n  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));\n  const a=element('a','');a.href=url;a.download='waterflowering-'+localToday()+'.json';\n  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);\n});\n$('chooseBackup').addEventListener('click',()=>$('backupFile').click());\n$('backupFile').addEventListener('change',async e=>{\n  const file=e.target.files[0];e.target.value='';if(!file)return;\n  try {\n    if(file.size>2*1024*1024)throw new Error('Backup exceeds 2 MB.');\n    const states=readState(localStorage);\n    const existing=new Set(visiblePlants(states).map(p=>p.id));\n    const ops=parseBackup(await file.text()).filter(p=>!existing.has(p.id)).map(p=>({...p,kind:'add'}));\n    if(!ops.length){msg('No missing plants in this backup.');return;}\n    if(confirm('Add '+ops.length+' missing plants to this list and sync them when connected?') && await change(ops)) msg('Import saved locally; cloud sync will follow.');\n  } catch(e){msg('Could not import: '+e.message);}\n});\nwindow.addEventListener('online',refresh);\nwindow.addEventListener('offline',()=>status(localStatus()+' · Offline'));\nwindow.addEventListener('focus',refresh);\nwindow.addEventListener('storage',e=>{if(e.key===cacheKey){render();if(!busy)status(localStatus());}});\nsetInterval(()=>{if(document.visibilityState==='visible')void refresh();},30000);\nif('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{});\nrender();void refresh();\n"
  ],
  "/sync.mjs": [
    "text/javascript;charset=utf-8",
    "export const format = 'waterflowering';\nexport const cacheKey = 'waterflowering-sync-v1';\nconst empty = () => ({revision: -1, plants: [], pending: []});\nexport function readState(storage) {\n  const serialized = storage.getItem(cacheKey);\n  return serialized ? JSON.parse(serialized) : empty();\n}\nexport function localToday(now = new Date()) {\n  const pad = n => String(n).padStart(2,'0');\n  return now.getFullYear() + '-' + pad(now.getMonth()+1) + '-' + pad(now.getDate());\n}\nexport function daysUntil(plant, today) {\n  return Math.round((Date.parse(plant.lastWatering) - Date.parse(today)) / 86400000) + plant.interval;\n}\nexport function nextDate(plant) {\n  return new Date(Date.parse(plant.lastWatering) + plant.interval * 86400000).toISOString().slice(0,10);\n}\nexport function validDate(v) {\n  if (typeof v !== 'string' || !/^\\d{4}-\\d{2}-\\d{2}$/.test(v)) return false;\n  const d = new Date(v + 'T00:00:00Z');\n  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === v;\n}\nexport const validInterval = n => Number.isInteger(n) && n >= 1 && n <= 36500;\nexport function parseBackup(text) {\n  const data = JSON.parse(text);\n  if (!data || data.format !== format || data.version !== 1 || !Array.isArray(data.plants)) {\n    throw new Error('Not a supported WaterFlowering backup.');\n  }\n  const ids = new Set();\n  return data.plants.map((p,i) => {\n    if (!p || typeof p.id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(p.id) || ids.has(p.id)\n      || typeof p.name !== 'string' || p.name.length > 200 || !validInterval(p.interval) || !validDate(p.lastWatering)) {\n      throw new Error('Plant ' + (i+1) + ' has invalid or duplicate data. Nothing was imported.');\n    }\n    ids.add(p.id);\n    return {id:p.id,name:p.name,interval:p.interval,lastWatering:p.lastWatering};\n  });\n}\nexport function visiblePlants(state) {\n  const plants = new Map(state.plants.map(p => [p.id, {...p}]));\n  const deleted = new Set();\n  for (const op of state.pending) {\n    const current = plants.get(op.id);\n    if (op.kind === 'add' && !current && !deleted.has(op.id)) {\n      plants.set(op.id,{id:op.id,name:op.name,interval:op.interval,lastWatering:op.lastWatering});\n    } else if (op.kind === 'delete') {\n      plants.delete(op.id);\n      deleted.add(op.id);\n    } else if (op.kind === 'interval' && current) {\n      current.interval = op.interval;\n    } else if (op.kind === 'water' && current && op.lastWatering > current.lastWatering) {\n      current.lastWatering = op.lastWatering;\n    }\n  }\n  return [...plants.values()];\n}\nexport async function locked(action) {\n  return globalThis.navigator?.locks ? navigator.locks.request(cacheKey,action) : action();\n}\nexport async function queue(storage, operations) {\n  await locked(() => {\n    const current = readState(storage);\n    if (current.pending.length + operations.length > 5000) throw new Error('Sync existing changes before adding more.');\n    const pending = operations.map(op => ({...op, opId: crypto.randomUUID()}));\n    storage.setItem(cacheKey,JSON.stringify({...current,pending:[...current.pending,...pending]}));\n  });\n}\nexport async function sync(storage, fetcher, token) {\n  const current = readState(storage);\n  const batch = current.pending.slice(0,25);\n  const options = {headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(10000)};\n  if (batch.length) {\n    options.method = 'POST';\n    options.headers['Content-Type'] = 'application/json';\n    options.body = JSON.stringify({operations:batch});\n  }\n  const response = await fetcher('/api/sync',options);\n  if (!response.ok) {\n    const message = (await response.json().catch(() => ({}))).error || 'Cloud sync is unavailable.';\n    throw Object.assign(new Error(message),{status:response.status});\n  }\n  const data = await response.json();\n  if (!Number.isSafeInteger(data.revision) || !Array.isArray(data.plants) || !Array.isArray(data.accepted)) {\n    throw new Error('Invalid sync response; local changes were retained.');\n  }\n  const sent = new Set(batch.map(op => op.opId));\n  const acknowledged = new Set(data.accepted.filter(id => sent.has(id)));\n  if (acknowledged.size !== sent.size) throw new Error('Changes not confirmed yet. They were saved locally.');\n  return await locked(() => {\n    const latest = readState(storage);\n    const snapshot = data.revision >= latest.revision ? {revision:data.revision,plants:data.plants} : latest;\n    const pending = latest.pending.filter(op => !acknowledged.has(op.opId));\n    storage.setItem(cacheKey,JSON.stringify({...snapshot,pending}));\n    return pending.length;\n  });\n}\n"
  ],
  "/sw.js": [
    "text/javascript;charset=utf-8",
    "const CACHE='waterflowering-shell-v4';\nconst ASSETS=new Set(['/','/app.mjs','/sync.mjs']);\nself.addEventListener('install',event=>{\n  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll([...ASSETS])));\n});\nself.addEventListener('activate',event=>{\n  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('waterflowering-shell-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));\n});\nself.addEventListener('fetch',event=>{\n  const url=new URL(event.request.url);\n  if(event.request.method!=='GET'||url.origin!==self.location.origin||!ASSETS.has(url.pathname))return;\n  event.respondWith(fetch(event.request).catch(()=>caches.open(CACHE).then(cache=>cache.match(url.pathname)).then(response=>response||Response.error())));\n});\n"
  ]
};
function staticAsset(request, path) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed',{status:405});
  const file = Object.hasOwn(files,path) && files[path];
  if (!file) return new Response('Not found',{status:404});
  return new Response(request.method==='HEAD'?null:file[1],{headers:{'Content-Type':file[0],'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'}});
}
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

const moscowClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
function moscowParts(ms) {
  return Object.fromEntries(moscowClock.formatToParts(ms).map(({type,value})=>[type,value]));
}
const dateKey = ({year,month,day}) => `${year}-${month}-${day}`;

async function sendWateringReminders(controller, env, {
  now = Date.now(), send = globalThis.fetch,
} = {}) {
  const token=env.TELEGRAM_BOT_TOKEN;
  const recipients=[...new Set((env.TELEGRAM_CHAT_IDS || '').split(',').map(s=>s.trim()).filter(Boolean))];
  if (!env.DB || typeof token !== 'string' || !/^\d+:[\w-]+$/.test(token) ||
      !recipients.length || recipients.some(id=>!/^[1-9]\d{0,15}$/.test(id))) return;
  const scheduled=moscowParts(controller.scheduledTime);
  const day=dateKey(scheduled);
  if (scheduled.hour !== '13' || scheduled.minute !== '00' || day !== dateKey(moscowParts(now))) return;

  const db=env.DB.withSession('first-primary');
  const {results}=await db.prepare(`
    SELECT name FROM plants
    WHERE deleted = 0 AND date(last_watering, '+' || interval || ' days') = ?
    ORDER BY name COLLATE NOCASE, id
  `).bind(day).all();
  if (!results.length) return;
  const text='Привет! Не забудь сегодня полить: '+results.map(({name})=>
    name.replace(/\s+/gu,' ').trim() || 'Без названия'
  ).join(', ');
  if ([...text].length > 4096) throw new Error('Telegram reminder exceeds the message limit');

  let failed=false;
  for (const id of recipients) {
    // Atomically claim this day before sending. Telegram has no sendMessage
    // idempotency key, so never re-send after an ambiguous transport failure.
    const claim=await db.prepare(`
      INSERT INTO watering_reminders (day, chat_id) VALUES (?, ?)
      ON CONFLICT(day, chat_id) DO NOTHING
    `).bind(day,id).run();
    if (!claim.meta.changes) continue;
    try {
      const result=await send('https://api.telegram.org/bot'+token+'/sendMessage',{
        method:'POST', headers:{'content-type':'application/json'},
        body:JSON.stringify({chat_id:id,text,link_preview_options:{is_disabled:true}}),
      });
      const response=await result.json();
      if (!result.ok || response.ok !== true) {
        if (response.ok === false) {
          await db.prepare('DELETE FROM watering_reminders WHERE day = ? AND chat_id = ?')
            .bind(day,id).run();
        }
        failed=true;
      }
    } catch { failed=true; }
  }
  if (failed) throw new Error('A Telegram reminder could not be confirmed');
}

export default {
  async scheduled(controller, env) {
    await sendWateringReminders(controller, env);
  },
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path !== '/api/sync') return path.startsWith('/api/') ? json({error:'Not found'},404) : staticAsset(request,path);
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
