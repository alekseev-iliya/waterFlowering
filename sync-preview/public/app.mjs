import {format,readState,visiblePlants,queue,sync,localToday,daysUntil,nextDate,parseBackup,validInterval,validDate,cacheKey} from './sync.mjs';
import {getPhoto,savePhoto,deletePhoto,compressPhoto,photoDataUrl} from './photos.mjs';

const $ = id => document.getElementById(id);
const msg = s => { $('message').textContent = s; };
const status = s => { $('syncStatus').textContent = s; };
const tokenKey = 'waterflowering-household-key';
let token = sessionStorage.getItem(tokenKey) || '';
let selectedId, busy = false, kicked = false;
const watering = new Set();
const dateFormat = new Intl.DateTimeFormat('ru-RU', {dateStyle:'medium',timeZone:'UTC'});
const dayPlural = new Intl.PluralRules('ru');
const dayWords = {one:'день',few:'дня',many:'дней',other:'дня'};
const daysText = n => n+' '+dayWords[dayPlural.select(n)];
const displayDate = value => validDate(value) ? dateFormat.format(new Date(value+'T00:00:00Z')) : value;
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
function showPhoto(frame,blob) {
  const image=element('img','');
  image.alt='';
  const url=URL.createObjectURL(blob);
  const release=()=>URL.revokeObjectURL(url);
  image.onload=release;
  image.onerror=release;
  image.src=url;
  frame.replaceChildren(image);
}
function photoFrame(id) {
  const frame=element('span','🌱','plant-photo');
  frame.setAttribute('aria-hidden','true');
  if(typeof indexedDB!=='undefined') {
    void getPhoto(id).then(blob=>{if(blob&&frame.isConnected) showPhoto(frame,blob);}).catch(()=>{});
  }
  return frame;
}
function photoControl(label,onFile) {
  const control=element('span','','photo-control');
  const input=element('input','');
  input.type='file';input.accept='image/*';input.hidden=true;
  const trigger=button('','photo-trigger',()=>input.click());
  trigger.setAttribute('aria-label',label);
  trigger.title=label;
  trigger.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h3l2-3h4"/><circle cx="11.5" cy="14" r="3"/><path d="M19 3v6m-3-3h6"/></svg>';
  input.addEventListener('change',()=>{
    const file=input.files[0];
    input.value='';
    if(file) onFile(file,trigger);
  });
  control.append(trigger,input);
  return control;
}
function plantPhotoControl(plant) {
  const name=plant.name || 'Растение без названия';
  return photoControl('Добавить или заменить фото: '+name,async (file,trigger)=>{
    trigger.disabled=true;
    try {
      await savePhoto(plant.id,await compressPhoto(file));
      render();
      msg('Фото сохранено на этом устройстве.');
    } catch { msg('Не удалось сохранить фото. Попробуйте выбрать другой снимок.'); }
    finally { trigger.disabled=false; }
  });
}
let addPhotoTask;
let draftPhoto;
if(typeof indexedDB!=='undefined') {
  const preview=element('p','');
  const control=photoControl('Добавить фото растения',file=>{
    const task=compressPhoto(file);
    addPhotoTask=task;
    preview.textContent='Подготавливаем фото…';
    void task.then(photo=>{
      if(addPhotoTask!==task) return;
      draftPhoto=photo;
      preview.textContent='Фото готово к сохранению';
    },()=>{
      if(addPhotoTask!==task) return;
      preview.textContent='Не удалось открыть фото. Попробуйте выбрать другой снимок.';
    }).finally(()=>{if(addPhotoTask===task) addPhotoTask=undefined;});
  });
  $('addPhoto').append(control,preview);
}
async function waterPlant(plant, control) {
  if (watering.has(plant.id)) return;
  watering.add(plant.id);
  control.disabled=true;
  const saved=await change([{kind:'water',id:plant.id,lastWatering:localToday()}],()=>{
    watering.delete(plant.id);
    selectedId=undefined;
  });
  if (saved) msg('Полив отмечен · '+(plant.name || 'Растение без названия'));
  else {
    watering.delete(plant.id);
    render();
  }
}
function render() {
  $('connectForm').hidden=!!token;
  $('disconnect').hidden=!token;
  const list=$('list'), today=localToday();
  const plants=visiblePlants(readState(localStorage)).sort((a,b)=>daysUntil(a,today)-daysUntil(b,today));
  const selected=plants.find(p=>p.id===selectedId);
  list.replaceChildren();
  if (selected) {
    const card=element('div','','plant-detail');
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
    edit.id='editInterval';edit.value=selected.interval;
    const label=element('label','Интервал полива (дни)');
    label.htmlFor=edit.id;
    const water=button('Полить','water-btn',event=>waterPlant(selected,event.currentTarget));
    water.disabled=watering.has(selected.id);
    card.append(element('h2',selected.name || 'Растение без названия'),photoFrame(selected.id),
      plantPhotoControl(selected),
      element('p','Последний полив: '+displayDate(selected.lastWatering)),
      element('p','Следующий полив: '+displayDate(nextDate(selected))),label,edit,
      button('Сохранить интервал','save-btn',()=>{
        if (!validInterval(Number(edit.value))) { msg('Введите целое число от 1 до 36 500.'); return; }
        change([{kind:'interval',id:selected.id,interval:Number(edit.value)}]);
      }),
      water,
      button('Удалить','delete-btn',async ()=>{
        if(confirm('Удалить растение из общего списка?')) {
          selectedId=undefined;
          if(await change([{kind:'delete',id:selected.id}])) {
            await deletePhoto(selected.id).catch(()=>{});
          }
        }
      }),
      button('К списку','back-btn',goBack));
    list.append(card);
    return;
  }
  selectedId=undefined;
  if(!plants.length) {
    list.append(element('p','Пока нет растений.','empty'));
    return;
  }
  const groups = [
    {label:'Просрочено',style:'danger',rows:[]},
    {label:'Сегодня',style:'warning',rows:[]},
    {label:'Предстоящие',style:'normal',rows:[]}
  ];
  for(const p of plants) {
    const days=daysUntil(p,today);
    const name=p.name || 'Растение без названия';
    const row=element('div','','plant-row');
    const card=button('', 'card-select',()=>{selectedId=p.id;render();});
    const copy=element('span','','plant-copy');
    copy.append(element('span',name,'title'),
      element('span',days===0?'Полить сегодня':days<0?'Просрочка: '+daysText(-days):'Через '+daysText(days),'status'));
    card.append(photoFrame(p.id),copy);
    const water=button('Полить','water-btn',event=>waterPlant(p,event.currentTarget));
    water.setAttribute('aria-label','Полить: '+name);
    water.disabled=watering.has(p.id);
    row.append(card,water,plantPhotoControl(p));
    groups[Math.sign(days)+1].rows.push(row);
  }
  for (const {label,style,rows} of groups) {
    if (!rows.length) continue;
    const section=element('section','','plant-section '+style);
    const heading=element('h2',label);
    heading.append(element('span',String(rows.length),'count'));
    section.append(heading,...rows);
    list.append(section);
  }
}
function localStatus() {
  const n=readState(localStorage).pending.length;
  return n ? 'Ожидают синхронизации: '+n : 'Локальная копия готова';
}
async function refresh() {
  if(busy){ kicked=true; return; }
  if(!token || !navigator.onLine){status(localStatus()+(token?' · Нет подключения к сети':' · Облако отключено'));return;}
  busy=true;
  const keyUsed=token;
  try {
    let count;
    status('Синхронизация…');
    do {
      count=await sync(localStorage,fetch.bind(window),keyUsed);
      render();
    } while(count && token===keyUsed && navigator.onLine);
    status(token===keyUsed ? (count ? localStatus() : 'Синхронизировано') : localStatus()+' · Облако отключено');
  } catch(e) {
    if(e.status===401 && token===keyUsed) {
      token='';sessionStorage.removeItem(tokenKey);render();$('cloudDetails').open=true;
    }
    status(localStatus()+' · '+(e.status===401 ? 'Проверьте общий ключ' : e.status ? 'Ошибка синхронизации ('+e.status+')' : 'Связь с сервером недоступна. Изменения сохранены на устройстве.'));
  } finally {
    busy=false;
    if(kicked){kicked=false;void refresh();}
  }
}
async function change(ops,onSaved) {
  try {
    await queue(localStorage,ops);
    onSaved?.();
    msg('');
    render();
    void refresh();
    return true;
  } catch(e) {
    msg('Изменения не сохранены. Попробуйте синхронизировать список и повторить действие.');
    return false;
  }
}
$('connectForm').addEventListener('submit',e=>{
  e.preventDefault();
  token=$('key').value.trim();
  if (!/^[!-~]{24,128}$/.test(token)) { token=''; msg('Введите общий ключ без пробелов.'); return; }
  sessionStorage.setItem(tokenKey,token);
  $('key').value='';
  msg('');render();void refresh();
});
$('disconnect').addEventListener('click',()=>{token='';sessionStorage.removeItem(tokenKey);render();void refresh();});
$('addForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const name=$('plantName').value.trim(), interval=Number($('days').value), lastWatering=$('date').value||localToday();
  if(!name||name.length>200||!validInterval(interval)||!validDate(lastWatering)){msg('Проверьте название, интервал и дату.');return;}
  const submit=e.submitter;
  if(submit.disabled) return;
  submit.disabled=true;
  const id=crypto.randomUUID();
  try {
    if(addPhotoTask) await addPhotoTask;
    if(draftPhoto) await savePhoto(id,draftPhoto);
    if(await change([{kind:'add',id,name,interval,lastWatering}])) {
      e.target.reset();
      $('addPhoto').querySelector('p').textContent='';
      draftPhoto=undefined;
      $('addPanel').open=false;
    } else if(draftPhoto) await deletePhoto(id);
  } catch { msg('Не удалось сохранить фото растения. Попробуйте ещё раз.'); }
  finally { submit.disabled=false; }
});
const backupLimit=64*1024*1024;
$('exportBackup').addEventListener('click',async ()=>{
  const data={format,version:1,plants:visiblePlants(readState(localStorage))};
  try {
    data.photos=[];
    let bytes=0;
    for(const plant of data.plants) {
      const photo=await getPhoto(plant.id);
      if(!photo) continue;
      const jpeg=await photoDataUrl(photo);
      bytes+=jpeg.length;
      if(bytes>backupLimit) { msg('Копия с фото превышает 64 МБ.');return; }
      data.photos.push({id:plant.id,jpeg});
    }
    const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
    if(blob.size>backupLimit) { msg('Копия превышает 64 МБ.');return; }
    const url=URL.createObjectURL(blob);
    const a=element('a','');a.href=url;a.download='waterflowering-'+localToday()+'.json';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  } catch { msg('Не удалось скачать резервную копию.'); }
});
$('chooseBackup').addEventListener('click',()=>$('backupFile').click());
$('backupFile').addEventListener('change',async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  try {
    if(file.size>backupLimit) { msg('Размер копии превышает 64 МБ.');return; }
    const states=readState(localStorage);
    const existing=new Set(visiblePlants(states).map(p=>p.id));
    const text=await file.text();
    const plants=parseBackup(text);
    const ops=plants.filter(p=>!existing.has(p.id)).map(p=>({...p,kind:'add'}));
    const ids=new Set(plants.map(p=>p.id));
    const photos=[];
    for(const entry of JSON.parse(text).photos ?? []) {
      if(!entry || !ids.has(entry.id) || typeof entry.jpeg!=='string' ||
        !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(entry.jpeg)) throw new Error('Invalid photo');
      if(!await getPhoto(entry.id)) {
        const blob=await (await fetch(entry.jpeg)).blob();
        photos.push({id:entry.id,blob:await compressPhoto(blob)});
      }
    }
    if(!ops.length&&!photos.length){msg('В этой копии нет новых растений или фото.');return;}
    if(!confirm('Добавить из копии растения ('+ops.length+') и фото ('+photos.length+')?')) return;
    if(ops.length && !await change(ops)) return;
    const active=new Set(visiblePlants(readState(localStorage)).map(p=>p.id));
    for(const {id,blob} of photos) {
      if(active.has(id) && !await getPhoto(id)) await savePhoto(id,blob);
    }
    render();
    msg('Резервная копия импортирована.');
  } catch { msg('Импорт не завершён. Проверьте копию и попробуйте ещё раз.'); }
});
window.addEventListener('online',refresh);
window.addEventListener('offline',()=>status(localStatus()+' · Нет подключения к сети'));
window.addEventListener('focus',refresh);
window.addEventListener('storage',e=>{if(e.key===cacheKey){render();if(!busy)status(localStatus());}});
setInterval(()=>{if(document.visibilityState==='visible')void refresh();},30000);
if('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{});
render();void refresh();
