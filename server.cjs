'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {snapshot,stream}=require('./feed.cjs');
const {session,showTime}=require('./core.js');
const root=__dirname;
const files=new Map([['/','index.html'],['/index.html','index.html'],['/app.js','app.js'],['/core.js','core.js'],['/live.js','live.js']]);
const ai='http://127.0.0.1:11434/api/';
async function ollama(endpoint,payload){
  const response=await fetch(ai+endpoint,{redirect:'error',signal:AbortSignal.timeout(payload?90000:3500),
    ...(payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{})});
  if(!response.ok)throw Error('Ollama');
  return response.json();
}
async function models(){
  const result=await ollama('tags');
  return result.models.filter(x=>x.name&&!x.remote_model&&!x.remote_host&&!/cloud/i.test(x.name)&&x.size>0).sort((a,b)=>a.size-b.size).map(x=>x.name);
}
function clean(values){
  if(!Array.isArray(values)||!values.length||values.length>1440)throw Error();
  let prev=-1;
  return values.map(({m,o,h,l,c})=>{
    if(!Number.isInteger(m)||m<=prev||m>=1440||![o,h,l,c].every(v=>Number.isFinite(v)&&v>0&&v<=1e9)||h<Math.max(o,c)||l>Math.min(o,c))throw Error();
    prev=m;
    return {m,o,h,l,c};
  });
}
function prompt(bars,focus){
  const tasks={range:'Опиши положение закрытия относительно диапазона 09:30–10:00, если есть все 30 минут. Иначе отметь, чего не хватает.',
    body:'Опиши тело и обе тени последней свечи, сравни с предыдущей, если она есть.',
    trend:'Сравни максимумы, минимумы и закрытия последних свечей. Объясни движение без прогноза.'};
  if(!Object.hasOwn(tasks,focus))throw Error();
  return 'Ты объясняешь исторические свечи ученику по-русски. Только 3 коротких предложения. Никаких рекомендаций, сделок, прогнозов и выдуманных данных. Время NY, строки [время,O,H,L,C], интервал 1 минута, возможны пробелы. '+tasks[focus]+
  ' Диапазон с числом свечей: '+JSON.stringify(session(bars))+'. Последние закрытые свечи: '+JSON.stringify(bars.slice(-20).map(b=>[showTime(b.m),...[b.o,b.h,b.l,b.c].map(v=>Number(v.toFixed(5)))]));
}
let busy=false;
const server=http.createServer(async(req,res)=>{
  const json=(value,code=200)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value))};
  if(req.headers.host!=='127.0.0.1:'+req.socket.localPort||req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)return json({error:'Только локальный доступ'},403);
  const url=new URL('http://localhost'+req.url);
  if(url.pathname==='/api/bars'&&req.method==='GET'){
    try{return json(await snapshot(url.searchParams.get('source')))}
    catch(e){return json({error:e.code?'Источник недоступен. Проверь файл.':e.message},503)}
  }
  if(url.pathname==='/api/models'&&req.method==='GET'){
    try{return json({models:await models()})}catch{return json({error:'Запусти Ollama с локальной моделью и нажми «Модели».'},503)}
  }
  if(url.pathname==='/api/explain'&&req.method==='POST'){
    if(req.headers.origin!=='http://'+req.headers.host||req.headers['content-type']!=='application/json')return json({error:'Только приложение'},403);
    if(busy)return json({error:'Подожди окончания предыдущего разбора.'},429);
    let input,question;
    try{
      let body='';req.setEncoding('utf8');
      for await(const part of req){body+=part;if(body.length>200000)throw Error()}
      input=JSON.parse(body);question=prompt(clean(input.bars),input.focus);
    }catch{return json({error:'Проверь входные данные.'},400)}
    if(busy)return json({error:'Уже идёт разбор.'},429);
    busy=true;
    try{
      if(!(await models()).includes(input.model))return json({error:'Выбери установленную модель.'},400);
      const out=await ollama('generate',{model:input.model,prompt:question,stream:false,options:{temperature:0.1,num_predict:440,num_ctx:3072}});
      const message=out.response?.replace(/<think>[\s\S]*?<\/think>/gi,'').trim();
      if(!message||/<think>/i.test(message))throw Error();
      return json({message});
    }catch{return json({error:'Нет ответа локальной модели. Проверь Ollama или выбери другую модель.'},503)}
    finally{busy=false}
  }
  const file=files.get(url.pathname);
  if(!file||!['GET','HEAD'].includes(req.method)){res.writeHead(404);return res.end()}
  fs.readFile(path.join(root,file),(error,data)=>{
    if(error){res.writeHead(500);res.end();return}
    res.writeHead(200,{'Content-Type':(file.endsWith('.js')?'text/javascript':'text/html')+'; charset=utf-8',
      'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','X-Frame-Options':'DENY'});
    res.end(data);
  });
});
server.on('close',()=>stream.end());
if(require.main===module){
  server.on('error',err=>{console.error('Cannot start server:',err.message);process.exitCode=1});
  server.listen(0,'127.0.0.1',()=>{
    const address='http://127.0.0.1:'+server.address().port+'/';
    console.log('Swingo Code | Open '+address+' | Ctrl+C to stop');
    if(process.platform==='win32')require('node:child_process').execFile('explorer.exe',[address],()=>{});
  });
}
module.exports=server;
module.exports.clean=clean;
module.exports.prompt=prompt;
