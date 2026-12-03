const moscowClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
function moscowParts(ms) {
  return Object.fromEntries(moscowClock.formatToParts(ms).map(({type,value})=>[type,value]));
}
const dateKey = ({year,month,day}) => `${year}-${month}-${day}`;

export async function sendWateringReminders(controller, env, {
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
