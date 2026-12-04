import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../worker.mjs';
import {cacheKey, queue, readState, visiblePlants, sync, parseBackup, daysUntil, nextDate} from '../public/sync.mjs';

const key='local-test-key-only-never-use-in-a-real-account';
const dummy={id:'plant-a',name:'Test fern < & >',interval:7,lastWatering:'2026-12-03'};
function fixtures(){
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../migrations/0001_init.sql',import.meta.url),'utf8'));
  const session={
    prepare(sql){return {sql,args:[],bind(...args){return {sql,args}}}},
    async batch(statements){
      sqlite.exec('BEGIN');
      try {
        const results=statements.map(({sql,args})=>{
          const statement=sqlite.prepare(sql);
          if(sql.startsWith('SELECT'))return {results:statement.all(...args).map(row=>({...row}))};
          statement.run(...args);return {results:[]};
        });
        sqlite.exec('COMMIT');return results;
      }catch(e){sqlite.exec('ROLLBACK');throw e;}
    }
  };
  const env={DB:{withSession(mode){assert.equal(mode,'first-primary');return session;}},HOUSEHOLD_KEY:key};
  const fetcher=(path,init)=>worker.fetch(new Request('https://waterflowering.test'+path,init),env);
  return {sqlite,env,fetcher};
}
function storage(saved) {
  const values=new Map(saved ? [[cacheKey,saved]] : []);
  return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
}

test('two browsers, durable offline watering, retry after lost acknowledgement', async()=>{
  const {sqlite,fetcher}=fixtures();
  const a=storage(), b=storage();
  await queue(a,[{...dummy,kind:'add'}]);
  assert.deepEqual(visiblePlants(readState(a)),[dummy]);
  await sync(a,fetcher,key);
  await sync(b,fetcher,key);
  assert.deepEqual(visiblePlants(readState(b)),[dummy]);
  await queue(b,[{kind:'water',id:dummy.id,lastWatering:'2026-12-06'}]);
  const reopened=storage(b.getItem(cacheKey));
  assert.equal(visiblePlants(readState(reopened))[0].lastWatering,'2026-12-06');
  await assert.rejects(sync(reopened,async()=>{throw new Error('offline');},key),/offline/);
  assert.equal(readState(reopened).pending.length,1);
  await assert.rejects(sync(reopened,async(...args)=>{await fetcher(...args);throw new Error('response lost');},key),/response lost/);
  assert.equal(readState(reopened).pending.length,1);
  await sync(reopened,fetcher,key);
  assert.equal(readState(reopened).pending.length,0);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM sync_ops WHERE kind='water'").get().n,1);
  await sync(a,fetcher,key);
  assert.equal(visiblePlants(readState(a))[0].lastWatering,'2026-12-06');
  await queue(a,[{kind:'water',id:dummy.id,lastWatering:'2026-12-04'}]);
  await sync(a,fetcher,key);
  assert.equal(visiblePlants(readState(a))[0].lastWatering,'2026-12-06');
});
test('interval changes, deletion and stale re-import',async()=>{
  const {fetcher}=fixtures(), a=storage(),b=storage();
  await queue(a,[{...dummy,kind:'add'},{kind:'interval',id:dummy.id,interval:10}]);
  await sync(a,fetcher,key);
  await sync(b,fetcher,key);
  assert.equal(visiblePlants(readState(b))[0].interval,10);
  await queue(a,[{kind:'delete',id:dummy.id}]);
  await sync(a,fetcher,key);
  await queue(b,[{...dummy,kind:'add'}]);
  await sync(b,fetcher,key);
  assert.deepEqual(visiblePlants(readState(b)),[]);
});
test('authentication, atomic validation and unconfigured API fail closed',async()=>{
  const {fetcher,sqlite}=fixtures();
  assert.equal((await fetcher('/api/sync')).status,401);
  assert.equal((await fetcher('/api/sync',{headers:{Authorization:'Bearer '+'a'.repeat(30)}})).status,401);
  assert.equal((await worker.fetch(new Request('https://test.invalid/api/sync'),{})).status,503);
  const a=storage();
  await queue(a,[{...dummy,kind:'add'},{kind:'water',id:dummy.id,lastWatering:'2026-02-31'}]);
  await assert.rejects(sync(a,fetcher,key),/Invalid plant change/);
  assert.equal(readState(a).pending.length,2);
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM plants').get().n,0);
});
test('backup v1 is compatible and due date matches the countdown',()=>{
  assert.deepEqual(parseBackup(JSON.stringify({format:'waterflowering',version:1,plants:[dummy]})),[dummy]);
  assert.equal(nextDate(dummy),'2026-12-10');
  assert.equal(daysUntil(dummy,'2026-12-10'),0);
  assert.throws(()=>parseBackup(JSON.stringify({format:'waterflowering',version:1,plants:[dummy,dummy]})),/duplicate/);
});
test('a change made during an in-flight call stays queued',async()=>{
  const {fetcher}=fixtures(),a=storage();
  await queue(a,[{...dummy,kind:'add'}]);
  await sync(a,async(...args)=>{
    const response=await fetcher(...args);
    await queue(a,[{kind:'interval',id:dummy.id,interval:8}]);
    return response;
  },key);
  assert.equal(visiblePlants(readState(a))[0].interval,8);
  assert.equal(readState(a).pending.length,1);
  await sync(a,fetcher,key);assert.equal(readState(a).pending.length,0);
});
