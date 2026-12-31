'use strict';
const showTime = m => [Math.floor(m/60),m%60].map(i=>String(i).padStart(2,'0')).join(':');
function sample(){
  let seed=71, c=100;
  function r(){seed=seed*16807%2147483647;return seed/2147483647}
  return Array.from({length:121},(_,i)=>{
    const o=c;
    c=o+(r()-.5)*.68 + (i<12?-.05:i<31?.09:i<46?-.08:i<56?.13:i<68?-.21:i<77?.36:i<95?.03:i<110?-.14:.11);
    return {m:555+i,o,h:Math.max(o,c)+.05+.28*r(),l:Math.min(o,c)-.05-.28*r(),c};
  });
}
function parseCSV(text){
  const [header,...lines]=text.trim().split(/\r?\n/);
  if(header.toLowerCase().replaceAll(' ','')!=='time,open,high,low,close'||!lines.length||lines.length>1440)
    throw Error('Проверь заголовок и число строк файла. Нужен один день с минутными свечами.');
  let last=-1;
  return lines.map((line,i)=>{
    const [t,...cells]=line.split(',').map(v=>v.trim());
    const [hh,mm]=t.split(':').map(Number),m=60*hh+mm;
    const [o,h,l,c]=cells.map(Number);
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(t) || (last>=0 && m!==last+1) ||
      cells.length!==4||cells.some(v=>!/^\d+(\.\d+)?$/.test(v)||!(+v>0 && +v<=1e9))||
      h<Math.max(o,c)||l>Math.min(o,c))
      throw Error('Проверь строку '+(i+2)+': время, шаг в минуту и цены.');
    last=m;
    return {m,o,h,l,c};
  });
}
function session(visible){
  const s=visible.filter(d=>d.m>=570&&d.m<600);
  return s.length?{h:Math.max(...s.map(d=>d.h)),l:Math.min(...s.map(d=>d.l)),n:s.length}:null;
}
function demo(elapsed){
  // A session clock with twelve five-second steps per candle, shared by viewers.
  const step=Math.floor(elapsed/5000)%600;
  const history=sample().slice(0,65);
  for(let i=0;i<=step;i++){
    const last=history.at(-1);
    const shift=Math.sin(i*2.14+.1)*.076+Math.cos(i/7)*.041;
    const c=last.c+shift;
    if(i%12===0)history.push({m:last.m+1,o:last.c,h:Math.max(c,last.c),l:Math.min(c,last.c),c});
    else {last.c=c;last.h=Math.max(c,last.h);last.l=Math.min(c,last.l)}
  }
  return history;
}
if(typeof module!=='undefined')module.exports={sample,parseCSV,session,showTime,demo};
