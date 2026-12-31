'use strict';
(()=>{
const state=$('state'),stamp=$('last'),source=$('src');
let paused=false,seq=0,timer,waiting=false,history=[],saved,ready=false,request=0,version=0;
const labels={demo:'ДЕМО · ИСКУССТВЕННЫЕ ДАННЫЕ',spx:'SPX · MASSIVE · С НАЧАЛА ПОДКЛЮЧЕНИЯ',csv:'LIVE.CSV · ВАШИ ДАННЫЕ'};
const pretty=v=>Number(v.toFixed(5)).toString();
const started=location.protocol==='http:' && location.hostname==='127.0.0.1';
const opened=Date.now();
async function api(url,payload){
  if(!started){
    if(url==='/api/bars?source=demo')return {bars:demo(Date.now()-opened),state:'Симуляция в браузере · цикл 50 минут'};
    throw Error('Эта функция требует локального сервера.');
  }
  const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(payload?95000:4500),
    ...(payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{})});
  const data=await response.json();
  if(!response.ok)throw Error(data.error||'Сервер не отвечает.');
  return data;
}
function clearReview(){version++;$('answer').textContent='';history=[]}
window.sourceChanged=clearReview;
window.updateSummary=rows=>{
  if(window.inStream&&!ready)return;
  history=window.inStream?rows.slice(0,-1).filter(d=>!d.partial):rows;
  const d=history.at(-1);
  const ids=['closePrice','bodySize','wickUp','wickDown'];
  $('scope').textContent=d?'Закрытая свеча · '+showTime(d.m)+' NY':'Нет закрытых свечей';
  $('explain').disabled=!d||!!request;
  if(!d){ids.forEach(id=>$(id).textContent='—');$('facts').textContent='Дождись полной закрытой свечи. Формирующаяся свеча не участвует в разборе.';return}
  const nums=[d.c,Math.abs(d.c-d.o),d.h-Math.max(d.o,d.c),Math.min(d.o,d.c)-d.l];
  ids.forEach((id,i)=>$(id).textContent=pretty(nums[i]));
  const box=session(history),recent=history.slice(-5);
  const count=recent.filter(t=>t.c>t.o).length;
  $('facts').textContent='Рост у '+count+' из '+recent.length+' последних закрытых свечей. '+
    (box?.n===30?'Закрытие '+(d.c>box.h?'выше':d.c<box.l?'ниже':'внутри')+' диапазона 09:30–10:00.':'Для полного диапазона 09:30–10:00 нужны все 30 свечей.')+
    (window.inStream?' Последняя свеча на графике ещё формируется.':'');
};
function clearChart(){
  ready=false;view=null;hover=null;chart.innerHTML='';chart.style.display='none';$('bar').textContent='';$('notice').textContent='';
  $('analysis').hidden=true;clearReview();
}
async function poll(id){
  if(waiting||paused||!window.inStream||id!==seq)return;
  waiting=true;
  try{
    const result=await api('/api/bars?source='+source.value);
    if(id!==seq)return;
    const bars=result.bars;
    const old=result.age!=null&&result.age>=30;
    stamp.textContent='Проверка '+new Date().toLocaleTimeString('ru-RU')+' · каждые 5 с';
    state.style.color=old?'#ffca7d':'';
    state.textContent=[result.day,result.state,result.age!=null?(source.value==='spx'?'Последние данные ':'')+result.age+' с назад':'',old?'Данные могут быть устаревшими':''].filter(Boolean).join(' · ');
    if(!bars.length){clearChart();$('bar').textContent='Ожидание свечей от источника. Вне сессии новых данных может не быть.';return}
    if(ready&&all.at(-1).m>bars.at(-1).m)clearReview();
    ready=true;all=bars;seek.max=bars.length;seek.value=bars.length;hover=null;
    chart.style.display='';$('analysis').hidden=false;draw();
    if(bars.some(d=>d.partial))$('notice').textContent+=' Неполные свечи после подключения исключены из разбора.';
  }catch(err){
    if(id===seq){
      state.style.color='#ffca7d';state.textContent=err.message+' '+(ready?'Сохраняю последний снимок.':'');
      stamp.textContent='Нет обновления · повтор через 5 с';
    }
  }finally{if(id===seq)waiting=false}
}
function schedule(){
  const id=++seq;waiting=false;clearInterval(timer);
  $('pause').textContent=paused?'Продолжить':'Пауза';
  if(paused){stamp.textContent='На паузе · снимок';state.textContent='Обновление приостановлено';return}
  poll(id);timer=setInterval(()=>poll(id),5000);
}
function open(mode){
  const prev=window.inStream;
  if(prev){clearInterval(timer);seq++;waiting=false}
  else if(mode==='stream')saved={all,pos:seek.value,kind:$('kind').textContent};
  window.inStream=mode==='stream';
  if(prev&&!window.inStream){
    all=saved.all;seek.max=all.length;seek.value=saved.pos;hover=null;
    $('kind').textContent=saved.kind;$('jump').disabled=!all.some(b=>b.m===615);
    chart.style.display='';$('analysis').hidden=false;clearReview();
  }
  switchMode(mode==='tv');
  $('live').setAttribute('aria-pressed',String(window.inStream));
  $('local').setAttribute('aria-pressed',String(mode==='replay'));
  for(const id of ['feedTools','pulse'])$(id).hidden=!window.inStream;
  for(const id of ['oldTools','controls'])$(id).hidden=window.inStream;
  if(window.inStream){
    clearChart();paused=false;state.textContent='Подключение…';stamp.textContent='';
    $('kind').textContent=labels[source.value];schedule();
  }else if(mode==='replay')draw();
}
$('pause').onclick=()=>{paused=!paused;schedule()};
source.onchange=()=>open('stream');
$('live').onclick=()=>open('stream');$('tv').onclick=()=>open('tv');$('local').onclick=()=>open('replay');
$('models').onclick=async()=>{
  $('modelStatus').textContent='Проверка локальной Ollama…';
  try{
    const {models}=await api('/api/models');
    $('model').replaceChildren(...models.map(m=>new Option(m,m)));
    $('modelStatus').textContent=models.length?'Выбери модель. По кнопке она получит до 20 закрытых свечей и сводку диапазона.':'Нет установленных локальных моделей.';
  }catch(err){$('modelStatus').textContent=err.message}
};
$('explain').onclick=async()=>{
  if(!history.length||request)return;
  if(!$('model').value){await $('models').onclick();return}
  request=1;const thisVersion=version;
  const where=$('kind').textContent+' · до '+showTime(history.at(-1).m)+' NY · '+$('model').value;
  $('explain').disabled=true;$('answer').textContent='Разбираю снимок…';
  try{
    const result=await api('/api/explain',{bars:history,model:$('model').value,focus:$('focus').value});
    if(thisVersion===version)$('answer').textContent=where+'\n'+result.message+'\nСверь вывод с числами. Модель может ошибаться.';
  }catch(err){if(thisVersion===version)$('answer').textContent=err.message}
  finally{request=0;$('explain').disabled=!history.length}
};
if(!started){
  source.value='demo';
  source.hidden=true;
  $('aiControls').hidden=true;
  $('modelStatus').textContent='Демо в браузере. Показатели рассчитаны по свечам. Для Ollama и потока SPX нужна локальная версия с сервером.';
}
open('stream');
})();
