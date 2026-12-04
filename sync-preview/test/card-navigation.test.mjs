import test from 'node:test';
import assert from 'node:assert/strict';
import {cacheKey} from '../public/sync.mjs';

test('plant detail closes from its text and background but not its controls',async()=>{
  class El {
    constructor(tag){this.tag=tag;this.children=[];this.handlers={};}
    append(...children){for(const c of children){c.parentElement=this;this.children.push(c);}}
    replaceChildren(){this.children=[];}
    addEventListener(event,fn){this.handlers[event]=fn;}
    setAttribute(){}
    closest(selector) {
      return selector.split(',').includes(this.tag) ? this : this.parentElement?.closest(selector)??null;
    }
  }
  const dom=new Map(), get=id=> {
    if(!dom.has(id))dom.set(id,new El('div'));
    return dom.get(id);
  };
  const now=new Date();
  const dateAgo=days=>{
    const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()-days);
    return [d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
  };
  const globals={
    Element:El,
    document:{getElementById:get,createElement:tag=>new El(tag)},
    window:{addEventListener(){}},
    navigator:{onLine:false},
    localStorage:{getItem:k=>k===cacheKey?JSON.stringify({revision:1,plants:[{id:'one',name:'Test fern',interval:7,lastWatering:dateAgo(10)},{id:'two',name:'Today fern',interval:7,lastWatering:dateAgo(7)},{id:'three',name:'Future fern',interval:7,lastWatering:dateAgo(5)}],pending:[]}):null},
    sessionStorage:{getItem:()=>null},
    setInterval:()=>0,
  };
  const saved=Object.fromEntries(Object.keys(globals).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  for(const [k,value] of Object.entries(globals))Object.defineProperty(globalThis,k,{configurable:true,value});
  try {
    await import('../public/app.mjs');
    const card=()=>get('list').children[0];
    const select=section=>section.children[1].children[0];
    assert.deepEqual(get('list').children.map(el=>el.children[0].textContent),[
      'Просрочено','Сегодня','Предстоящие'
    ]);
    assert.deepEqual(get('list').children.map(el=>select(el).children[1].children[1].textContent),[
      'Просрочка: 3 дня','Полить сегодня','Через 2 дня'
    ]);
    const open=()=>select(card()).handlers.click();
    const surface=target=>card().handlers.click({target,defaultPrevented:false});
    const isGrid=()=>assert.match(select(card()).className,/card-select/);
    const isDetail=()=>assert.match(card().className,/plant-detail/);
    isGrid();open();isDetail();
    const input=card().children.find(el=>el.tag==='input');
    const save=card().children.find(el=>el.textContent==='Сохранить интервал');
    surface(input);isDetail();
    surface(save);isDetail();
    surface(card().children[0]);isGrid();
    open();surface(card());isGrid();
    open();card().children.find(el=>el.textContent==='К списку').handlers.click();isGrid();
  } finally {
    for(const [k,desc] of Object.entries(saved)){if(desc)Object.defineProperty(globalThis,k,desc);else delete globalThis[k];}
  }
});
