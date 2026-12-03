import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {sendWateringReminders} from '../reminders.mjs';

const scheduledTime=Date.parse('2026-12-10T10:00:00Z');
function fixtures(){
  const db=new DatabaseSync(':memory:');
  for(const name of ['0001_init','0002_watering_reminders']){
    db.exec(readFileSync(new URL('../migrations/'+name+'.sql',import.meta.url),'utf8'));
  }
  const env={TELEGRAM_BOT_TOKEN:'123:fake_test_only',TELEGRAM_CHAT_IDS:'123',
    DB:{withSession(mode){
      assert.equal(mode,'first-primary');
      return {prepare(sql){return {bind(...args){return {
        async all(){return {results:db.prepare(sql).all(...args)}},
        async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}},
      }}}}};
    }},
  };
  const sent=[];
  const send=async(url, init)=>{
    assert.equal(url,'https://api.telegram.org/bot123:fake_test_only/sendMessage');
    assert.equal(init.method,'POST');
    sent.push(JSON.parse(init.body));
    return Response.json({ok:true});
  };
  const plant=(name,date,deleted=0)=>db.prepare('INSERT INTO plants VALUES (?,?,?,?,?)')
      .run(name,name,7,date,deleted);
  const run=(overrides={},time=scheduledTime)=>sendWateringReminders({scheduledTime:time},env,{
    now:scheduledTime,send,...overrides,
  });
  return {env,sent,plant,run};
}

test('13:00 Moscow sends only today’s synced active plants, in one plain-text message', async()=>{
  const {sent,plant,run,env}=fixtures();
  env.TELEGRAM_CHAT_IDS='123, 123, 456';
  plant('Фикус','2026-12-03');
  plant('Монстера','2026-12-03');
  plant('Просрочен','2026-12-02');
  plant('Не пора','2026-12-04');
  plant('Сегодня уже полит','2026-12-10');
  plant('Удалён','2026-12-03',1);
  await Promise.all([run(),run()]);
  assert.deepEqual(sent.map(s=>s.chat_id).sort(),['123','456']);
  for(const s of sent) assert.equal(s.text,'Привет! Не забудь сегодня полить: Монстера, Фикус');
});

test('quiet on empty days, without configuration, at another hour or after midnight Moscow', async()=>{
  const {sent,plant,run,env}=fixtures();
  await run();
  plant('Монстера','2026-12-03');
  await run({},scheduledTime-3600000);
  await run({now:Date.parse('2026-12-10T21:00:00Z')});
  delete env.TELEGRAM_CHAT_IDS;
  await run();
  assert.deepEqual(sent,[]);
});

test('retries explicit Telegram rejections but not ambiguous transport failures',async()=>{
  const {sent,plant,run}=fixtures();
  plant('Фикус','2026-12-03');
  await assert.rejects(run({send:async()=>Response.json({ok:false},{status:429})}));
  let calls=0;
  await assert.rejects(run({send:async()=>{calls++;throw new Error('network');}}));
  await run();
  assert.equal(calls,1);
  assert.deepEqual(sent,[]);
});
