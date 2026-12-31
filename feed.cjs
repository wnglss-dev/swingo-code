'use strict';
const {demo,parseCSV}=require('./core.js');
const fs=require('node:fs/promises');
const path=require('node:path');
const started=Date.now();
const ny=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
class IndexBars{
  constructor(){this.bars=new Map();this.day='';this.partial=true;this.last=0}
  gap(){this.partial=true;const last=this.bars.get(this.minute);if(last)last.partial=true}
  add(e){
    if(e.ev!=='A'||e.sym!=='I:SPX'||!Number.isSafeInteger(e.s)||e.s<=0||e.s>8640000000000000||
       ![e.o,e.h,e.l,e.c].every(n=>Number.isFinite(n)&&n>0)||e.l>Math.min(e.o,e.c)||e.h<Math.max(e.o,e.c))return;
    if(e.s<this.last)return;
    const d=Object.fromEntries(ny.formatToParts(e.s).map(x=>[x.type,x.value]));
    const day=d.year+'-'+d.month+'-'+d.day, m=Number(d.hour)*60+Number(d.minute);
    if(day!==this.day){this.day=day;this.bars.clear();this.partial=true}
    let candle=this.bars.get(m);
    if(!candle){
      const partial=this.partial || (this.bars.size>0 && m!==this.minute+1);
      candle={m,o:e.o,h:e.h,l:e.l,c:e.c,partial};
      this.bars.set(m,candle);
    }
    this.partial=false;this.last=e.s;this.minute=m;
    candle.h=Math.max(candle.h,e.h);candle.l=Math.min(candle.l,e.l);candle.c=e.c;
  }
}
function makeStream(key,Socket=globalThis.WebSocket){
  const index=new IndexBars();
  let socket,again,watch,closed=false,refused=false,attempt=0,state='Подключение';
  function connect(){
    if(!key||!Socket||closed||refused)return;
    state='Подключение';
    const ws=socket=new Socket('wss://socket.massive.com/indices');
    function arm(ms){clearTimeout(watch);watch=setTimeout(()=>ws.close(),ms);watch.unref()}
    arm(18000);
    ws.onmessage=({data})=>{
      if(closed||refused||ws!==socket)return;
      let events;try{events=JSON.parse(data)}catch{return}
      if(!Array.isArray(events))return;
      for(const e of events){
        if(e?.ev==='status'){
          if(e.status==='connected')ws.send(JSON.stringify({action:'auth',params:key}));
          if(e.status==='auth_success')ws.send(JSON.stringify({action:'subscribe',params:'A.I:SPX'}));
          if(e.status==='success'){state='Подписка активна';attempt=0;clearTimeout(watch)}
          if(['error','auth_failed','not_authorized'].includes(e.status)){
            refused=true;state='Нет доступа к потоку SPX. Проверь подписку и ключ.';ws.close();return;
          }
        }else if(e?.ev==='A')index.add(e);
      }
    };
    ws.onerror=()=>{try{ws.close()}catch{}};
    ws.onclose=()=>{
      clearTimeout(watch);index.gap();
      if(closed||refused)return;
      state='Связь прервана. Переподключение';
      again=setTimeout(connect,Math.min(60000,3000*2**Math.min(attempt++,5)));again.unref();
    };
  }
  return {
    read(){
      if(!key)throw Error('Ключ Massive не задан. Выбери демо или свой CSV.');
      if(!Socket)throw Error('Для SPX требуется Node.js 22.4+ с WebSocket.');
      if(!socket)connect();
      const age=index.last?Math.max(0,Math.floor((Date.now()-index.last)/1000)):null;
      return {bars:Array.from(index.bars.values()),state,day:index.day,age};
    },
    end(){closed=true;clearTimeout(again);clearTimeout(watch);socket?.close()}
  };
}
const stream=makeStream(process.env.MASSIVE_API_KEY);
async function snapshot(source){
  if(source==='demo')return {bars:demo(Date.now()-started),state:'Симуляция · цикл 50 минут'};
  if(source==='spx')return stream.read();
  if(source==='csv'){
    const file=path.join(__dirname,'live.csv');
    let stat;try{stat=await fs.stat(file)}catch{throw Error('Помести live.csv рядом с START.cmd. Сервер сам повторит проверку.')}
    if(stat.size>1048576||!stat.isFile())throw Error('Нужен live.csv размером до 1 МБ.');
    return {bars:parseCSV(await fs.readFile(file,'utf8')),state:'Файл · возраст последней записи на диск',age:Math.max(0,Math.round((Date.now()-stat.mtimeMs)/1000))};
  }
  throw Error('Неизвестный источник');
}
module.exports={demo,IndexBars,snapshot,makeStream,stream};
