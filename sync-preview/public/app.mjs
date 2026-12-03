import {format,readState,visiblePlants,queue,sync,localToday,daysUntil,nextDate,parseBackup,validInterval,validDate,cacheKey} from './sync.mjs';

const $ = id => document.getElementById(id);
const msg = s => { $('message').textContent = s; };
const status = s => { $('syncStatus').textContent = s; };
const tokenKey = 'waterflowering-household-key';
let token = sessionStorage.getItem(tokenKey) || '';
let selectedId, busy = false, kicked = false;
function element(tag,text,className) {
  const node=document.createElement(tag);
  node.textContent=text;
  if(className) node.className=className;
  return node;
}
function button(label,css,fn) {
  const b=element('button',label,css);
  b.type='button';
  b.addEventListener('click',fn);
  return b;
}
function render() {
  $('connectForm').hidden=!!token;
  $('disconnect').hidden=!token;
  const list=$('list'), today=localToday();
  const plants=visiblePlants(readState(localStorage)).sort((a,b)=>daysUntil(a,today)-daysUntil(b,today));
  const selected=plants.find(p=>p.id===selectedId);
  list.replaceChildren();
  if (selected) {
    const card=element('div','','card normal plant-detail');
    const goBack=()=>{selectedId=undefined;render();};
    card.addEventListener('click',event=>{
      const target=event.target instanceof Element ? event.target : event.target?.parentElement;
      if (!target || event.defaultPrevented || target.closest(
        'button,input,textarea,select,label,a,summary,[role="button"],[contenteditable]'
      )) return;
      goBack();
    });
    const edit=element('input','');
    edit.type='number';edit.min='1';edit.max='36500';edit.step='1';
    edit.setAttribute('aria-label','New watering interval'); edit.value=selected.interval;
    card.append(element('h3',selected.name || 'Unnamed plant'), element('p','Last: '+selected.lastWatering),
      element('p','Next: '+nextDate(selected)),edit,
      button('Save interval','save-btn',()=>{
        if (!validInterval(Number(edit.value))) { msg('Enter a whole number between 1 and 36500.'); return; }
        change([{kind:'interval',id:selected.id,interval:Number(edit.value)}]);
      }),
      button('Watered','water-btn',()=>{selectedId=undefined;change([{kind:'water',id:selected.id,lastWatering:localToday()}]);}),
      button('Delete','delete-btn',()=>{
        if(confirm('Delete this plant from the shared list?')) {selectedId=undefined;change([{kind:'delete',id:selected.id}]);}
      }),
      button('Back','back-btn',goBack));
    list.append(card);
    return;
  }
  selectedId=undefined;
  if(!plants.length) list.append(element('p','No plants yet.'));
  for(const p of plants) {
    const days=daysUntil(p,today);
    const card=button('', 'card card-select '+(days<0?'danger':days<=2?'warning':'normal'),()=>{selectedId=p.id;render();});
    card.append(element('div', p.name || 'Unnamed plant', 'title'),
      element('div', days===0 ? 'Полить сегодня' : days<0 ? 'Полив пропущен дней: '+(-days) : days+'d', 'status'));
    list.append(card);
  }
}
function localStatus() {
  const n=readState(localStorage).pending.length;
  return n ? n+' unsynced change'+(n===1?'':'s') : 'Local copy ready';
}
async function refresh() {
  if(busy){ kicked=true; return; }
  if(!token || !navigator.onLine){status(localStatus()+(token?' · Offline':' · Cloud disconnected'));return;}
  busy=true;
  const keyUsed=token;
  try {
    let count;
    status('Syncing…');
    do {
      count=await sync(localStorage,fetch.bind(window),keyUsed);
      render();
    } while(count && token===keyUsed && navigator.onLine);
    status(token===keyUsed ? (count ? localStatus() : 'Synced') : localStatus()+' · Cloud disconnected');
  } catch(e) {
    if(e.status===401 && token===keyUsed) {
      token='';sessionStorage.removeItem(tokenKey);render();$('cloudDetails').open=true;
    }
    status(localStatus()+' · '+(e.status ? e.message : 'Could not reach the server; changes stay on this device'));
  } finally {
    busy=false;
    if(kicked){kicked=false;void refresh();}
  }
}
async function change(ops) {
  try {
    await queue(localStorage,ops);
    msg('');
    render();
    void refresh();
    return true;
  } catch(e) {
    msg('Nothing was saved on this device: '+e.message);
    return false;
  }
}
$('connectForm').addEventListener('submit',e=>{
  e.preventDefault();
  token=$('key').value.trim();
  if (!/^[!-~]{24,128}$/.test(token)) { token=''; msg('Enter your household key without spaces.'); return; }
  sessionStorage.setItem(tokenKey,token);
  $('key').value='';
  msg('');render();void refresh();
});
$('disconnect').addEventListener('click',()=>{token='';sessionStorage.removeItem(tokenKey);render();void refresh();});
$('addForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const name=$('plantName').value.trim(), interval=Number($('days').value), lastWatering=$('date').value||localToday();
  if(!name||name.length>200||!validInterval(interval)||!validDate(lastWatering)){msg('Check the name, interval, and date.');return;}
  if(await change([{kind:'add',id:crypto.randomUUID(),name,interval,lastWatering}])) e.target.reset();
});
$('exportBackup').addEventListener('click',()=>{
  const data={format,version:1,plants:visiblePlants(readState(localStorage))};
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const a=element('a','');a.href=url;a.download='waterflowering-'+localToday()+'.json';
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
});
$('chooseBackup').addEventListener('click',()=>$('backupFile').click());
$('backupFile').addEventListener('change',async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  try {
    if(file.size>2*1024*1024)throw new Error('Backup exceeds 2 MB.');
    const states=readState(localStorage);
    const existing=new Set(visiblePlants(states).map(p=>p.id));
    const ops=parseBackup(await file.text()).filter(p=>!existing.has(p.id)).map(p=>({...p,kind:'add'}));
    if(!ops.length){msg('No missing plants in this backup.');return;}
    if(confirm('Add '+ops.length+' missing plants to this list and sync them when connected?') && await change(ops)) msg('Import saved locally; cloud sync will follow.');
  } catch(e){msg('Could not import: '+e.message);}
});
window.addEventListener('online',refresh);
window.addEventListener('offline',()=>status(localStatus()+' · Offline'));
window.addEventListener('focus',refresh);
window.addEventListener('storage',e=>{if(e.key===cacheKey){render();if(!busy)status(localStatus());}});
setInterval(()=>{if(document.visibilityState==='visible')void refresh();},30000);
if('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{});
render();void refresh();
