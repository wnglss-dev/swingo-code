'use strict';
const $=id=>document.getElementById(id);
const chart=$('plot'),seek=$('seek');
let all,run,hover,view,warning;
const ny=new Intl.DateTimeFormat('ru-RU',{timeZone:'America/New_York',hour:'2-digit',minute:'2-digit',second:'2-digit'});
function clock(){$('ny').textContent='NY '+ny.format(new Date())}
clock();setInterval(clock,1000);
function stop(){clearInterval(run);run=null;$('play').textContent=+seek.value===all.length?'Сначала':'Запустить'}
function load(data,source){
  if(window.sourceChanged)window.sourceChanged();
  all=data;hover=null;seek.max=all.length;seek.value=source?all.length:69;
  $('kind').textContent=source?'ЛОКАЛЬНЫЙ CSV · ВРЕМЯ НЬЮ-ЙОРКА':'ДЕМО · ИСКУССТВЕННЫЕ ДАННЫЕ';
  $('jump').disabled=!all.some(d=>d.m===615);stop();draw();
}
function measure(d){
  const fmt=v=>Number(v.toFixed(5)).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:5,useGrouping:false});
  $('bar').textContent=showTime(d.m)+'   O '+fmt(d.o)+'   H '+fmt(d.h)+'   L '+fmt(d.l)+'   C '+fmt(d.c);
}
function draw(){
  if($('lab').hidden||chart.style?.display==='none')return;
  const w=chart.clientWidth||750,h=chart.clientHeight||400,W=w-83,H=h-45;
  const n=+seek.value,shown=all.slice(0,n),last=shown[n-1];
  const windowSize=Math.min(all.length,w<600?62:120);
  const offset=Math.max(0,n-windowSize), bars=shown.slice(offset);
  const start=bars[0].m,dx=W/Math.max(1,windowSize,last.m-start+1,window.inStream?Math.min(45, Math.max(18,Math.floor(W/12))):0);
  const low=Math.min(...bars.map(d=>d.l)),high=Math.max(...bars.map(d=>d.h));
  const pad=Math.max((high-low)*.12,.01);
  const x=m=>12+(m-start+.5)*dx,y=p=>12+H*(high+pad-p)/(high-low+pad*2);
  const label=(a,b,s,c='#a3b2c4',align='start')=>`<text x="${a}" y="${b}" fill="${c}" text-anchor="${align}" font-family="monospace" font-size="11">${s}</text>`;
  const line=(a,b,c,d,color='#27343f',dash='')=>`<path d="M${a} ${b}L${c} ${d}" stroke="${color}" stroke-dasharray="${dash||'none'}"/>`;
  const pieces=[];
  for(let i=0;i<=5;i++){
    const p=high+pad-(high-low+2*pad)*i/5,Y=y(p);
    pieces.push(line(10,Y,W+13,Y),label(W+21,Y+4,p.toFixed(high-low<.1?4:2)));
  }
  const step=dx>30?2:dx>14?5:dx>6?10:Math.max(15,Math.ceil(56/dx/15)*15);
  for(let m=start;m<Math.min(1440,start+Math.round(W/dx));m++){
    if(m%step===0)pieces.push(line(x(m),12,x(m),12+H),label(Math.max(20,x(m)),h-10,showTime(m),'#9aacc0','middle'));
  }
  const box=session(shown);
  if(window.updateSummary)window.updateSummary(shown);
  if(box&&start<600){
    const a=x(Math.max(start,570))-dx/2,b=x(Math.min(599,last.m))+dx/2;
    const top=Math.max(12,y(box.h)),bottom=Math.min(H+12,y(box.l));
    if(bottom>=top)pieces.push(`<rect x="${a}" y="${top}" width="${b-a}" height="${bottom-top}" stroke="#55bd9e" fill="#59c8ad" fill-opacity=".09" stroke-dasharray="4 3"/>`);
  }
  for(const d of bars){
    const X=x(d.m),color=d.c>=d.o?'#5fdeb8':'#f37e87';
    pieces.push(line(X,y(d.h),X,y(d.l),color),`<rect x="${X-dx*.32}" y="${y(Math.max(d.o,d.c))}" width="${dx*.64}" height="${Math.max(1,Math.abs(y(d.o)-y(d.c)))}" fill="${color}"/>`);
  }
  if(start<=615&&start+Math.round(W/dx)>615)pieces.push(line(x(615),13,x(615),H+12,'#ffc977','5 4'),label(x(615),10,'10:15','#ffc977','middle'));
  if(hover!=null&&hover<bars.length)pieces.push(line(x(bars[hover].m),12,x(bars[hover].m),H+12,'#b0bcc6','3 3'));
  chart.innerHTML=pieces.join('');
  view={dx,bars};measure(bars[hover]||last);
  $('position').textContent=showTime(last.m)+' · '+n+'/'+all.length;
  $('step').disabled=n===all.length;
  $('notice').textContent=box?'Диапазон 09:30–10:00 NY · '+box.n+'/30 свечей · High '+box.h.toFixed(3)+' · Low '+box.l.toFixed(3):'В показанном фрагменте пока нет свечей 09:30–10:00 NY.';
}
function tick(){hover=null;seek.value=Number(seek.value)+1;if(+seek.value>=all.length)stop();draw()}
$('step').onclick=()=>{stop();tick()};
$('play').onclick=()=>{
  if(run)return stop();
  if(+seek.value===all.length)seek.value=1;
  hover=null;draw();run=setInterval(tick,420);$('play').textContent='Пауза';
};
seek.oninput=()=>{stop();hover=null;draw()};
$('jump').onclick=()=>{seek.value=all.findIndex(d=>d.m===615)+1;seek.oninput()};
chart.onpointermove=e=>{const i=Math.floor((e.clientX-chart.getBoundingClientRect().left-12)/view.dx);hover=view.bars.findIndex(d=>d.m===view.bars[0].m+i);if(hover<0)hover=null;draw()};
chart.onpointerleave=()=>{hover=null;draw()};
$('file').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;stop();
  try{if(f.size>1048576)throw Error('Файл больше 1 МБ.');const rows=parseCSV(await f.text());if(!window.inStream&&!$('lab').hidden)load(rows,true)}
  catch(err){$('notice').textContent=err.message+' Данные на графике не изменились.'}
  e.target.value='';
};
$('demo').onclick=()=>load(sample(),false);
const symbols={'SP:SPX':'SPX','AMEX:SPY':'AMEX-SPY'};
function widget(){
  const symbol=$('ticker').value,interval=$('tf').value;
  const url='https://www.tradingview.com/symbols/'+symbols[symbol]+'/';
  $('external').href=url;
  const config={autosize:true,symbol,interval,timezone:'America/New_York',theme:'dark',style:'1',locale:'ru',allow_symbol_change:false,withdateranges:true,hide_side_toolbar:false,calendar:false,save_image:false};
  const iframe=document.createElement('iframe');
  iframe.title='TradingView '+symbol;
  iframe.style='width:100%;height:100%;border:0;display:block';
  iframe.setAttribute('sandbox','allow-scripts allow-popups allow-popups-to-escape-sandbox');
  iframe.srcdoc=`<!doctype html><html><meta charset="utf-8"><style>html,body{margin:0;height:100%;background:#111820;color:#abbccd;font:14px system-ui}a{color:#62e1bb}.tradingview-widget-copyright{line-height:32px;text-align:center}</style><body><div class="tradingview-widget-container" style="width:100%;height:100%"><div class="tradingview-widget-container__widget" style="height:calc(100% - 32px);width:100%"></div><div class="tradingview-widget-copyright"><a href="${url}" rel="noopener nofollow" target="_blank"><span class="blue-text">${symbol} chart</span></a><span class="trademark"> by TradingView</span></div><script src="https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js" async>${JSON.stringify(config)}<\/script><script>const send=state=>parent.postMessage(state,'*');document.querySelector('script[src]').onerror=()=>send('error');const obs=new MutationObserver(()=>{if(document.querySelector('iframe')){obs.disconnect();send('frame')}});obs.observe(document.body,{childList:true,subtree:true});<\/script></body></html>`;
  $('widget').replaceChildren(iframe);
  $('status').textContent='Загрузка виджета…';
  clearTimeout(warning);
  warning=setTimeout(()=>{$('status').textContent='Не удалось подтвердить загрузку. Проверь интернет или перейди по ссылке ниже.'},11000);
}
window.addEventListener('message',e=>{
  if(e.source!==$('widget').firstChild?.contentWindow||!['error','frame'].includes(e.data))return;
  clearTimeout(warning);
  $('status').textContent=e.data==='frame'?'Источник графика — TradingView. Доступность котировок зависит от инструмента.':'Виджет не загрузился. Проверь интернет или открой ссылку ниже.';
});
function switchMode(tv){
  stop();$('lab').hidden=tv;$('market').hidden=!tv;
  $('local').setAttribute('aria-pressed',String(!tv));$('tv').setAttribute('aria-pressed',String(tv));
  if(tv)widget();else{clearTimeout(warning);$('widget').replaceChildren();draw()}
}
$('tv').onclick=()=>switchMode(true);$('local').onclick=()=>switchMode(false);
$('ticker').onchange=$('tf').onchange=$('retry').onclick=widget;
window.addEventListener('resize',draw);load(sample(),false);
