const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {demo,makeStream,IndexBars}=require('./feed.cjs');
const server=require('./server.cjs');
test('5 seconds change close, next minute adds one candle',()=>{
 const a=demo(0),b=demo(5000),c=demo(60000);
 assert.equal(a.length,b.length);assert.notEqual(a.at(-1).c,b.at(-1).c);
 assert.equal(c.length,a.length+1);assert.equal(c.at(-2).c,c.at(-1).o);
 assert.deepEqual(demo(0),demo(3000000));
});
test('SPX M1 boundaries, partial and reconnect',()=>{
 const b=new IndexBars();
 const push=(t,c=11)=>b.add({ev:'A',sym:'I:SPX',s:Date.UTC(2026,6,7,13,30,t),o:10,h:13,l:9,c});
 push(30);push(35,12);
 assert.equal(b.bars.size,1);assert.equal(b.bars.get(570).c,12);assert.equal(b.bars.get(570).partial,true);
 push(60);assert.equal(b.bars.get(571).partial,false);b.gap();
 assert.equal(b.bars.get(571).partial,true);push(120);assert.equal(b.bars.get(572).partial,true);
 push(180);assert.equal(b.bars.get(573).partial,false);
});
test('subscribe only after auth, no credential in client payload',()=>{
 let sock;const events=[];
 class WS{constructor(){sock=this}send(data){events.push(JSON.parse(data))}close(){}}
 const stream=makeStream('fake-test-value',WS);
 stream.read();
 const state=status=>sock.onmessage({data:JSON.stringify([{ev:'status',status}])});
 state('connected');assert.equal(events.length,1);assert.equal(events[0].action,'auth');
 state('auth_success');assert.equal(events[1].params,'A.I:SPX');
 state('success');assert.ok(!JSON.stringify(stream.read()).includes('fake-test-value'));
 stream.end();
});
test('AI prompt contains just validated prices and time',()=>{
 assert.throws(()=>server.clean([{m:2,c:'send'}]));
 const b=server.clean(demo(0).slice(0,-1).map(x=>({...x,secret:'do not include'})));
 assert.doesNotMatch(server.prompt(b,'body'),/do not include/);
 assert.throws(()=>server.prompt(b,'x'));
});
test('live view, pause, mode switches, no forming candle sent to AI',async()=>{
 const html=fs.readFileSync(__dirname+'/index.html','utf8'),els={},requests=[];
 for(const [,id] of html.matchAll(/ id="(\w+)"/g))els[id]={style:{},clientWidth:380,clientHeight:330,setAttribute(){},replaceChildren(node){this.firstChild=node}};
 els.src.value='demo';els.ticker.value='SP:SPX';els.tf.value='5';els.model.value='local';els.focus.value='body';
 let poll,elapsed=0,clear=0,fail=false;
 const ctx=vm.createContext({document:{getElementById:id=>els[id],createElement:()=>({setAttribute(){}})},window:{addEventListener(){}},
 location:{protocol:'http:',hostname:'127.0.0.1'},setInterval(f,t){if(t===5000)poll=f;return t},clearInterval(t){if(t===5000)clear++},setTimeout(){},clearTimeout(){},AbortSignal,
 fetch:async(url,opts)=>{requests.push({url,opts});if(fail)throw Error('disconnect');return {ok:true,json:async()=>url==='/api/explain'?{message:'ok'}:{bars:demo(elapsed),state:'sim'}}}});
 for(const name of ['core','app','live'])vm.runInContext(fs.readFileSync(__dirname+'/'+name+'.js','utf8'),ctx);
 await new Promise(r=>setImmediate(r));
 assert.match(els.scope.textContent,/10:19/);assert.match(els.bar.textContent,/10:20/);
 await els.explain.onclick();assert.equal(JSON.parse(requests.at(-1).opts.body).bars.at(-1).m,619);
 fail=true;await poll();assert.match(els.state.textContent,/disconnect/);fail=false;
 elapsed=60000;await poll();assert.match(els.scope.textContent,/10:20/);
 els.pause.onclick();assert.ok(clear);const size=requests.length;await poll();assert.equal(requests.length,size);
 els.local.onclick();assert.match(els.position.textContent,/10:23/);
 els.tv.onclick();assert.equal(els.lab.hidden,true);els.live.onclick();await new Promise(r=>setImmediate(r));
 assert.match(els.scope.textContent,/10:20/);
});
test('local server demo and Ollama stub, reject third-party origin',async t=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
 const origin='http://127.0.0.1:'+server.address().port;
 const real=global.fetch;
 global.fetch=async(url,opts)=>{
  if(url.startsWith(origin))return real(url,opts);
  assert.ok(url.startsWith('http://127.0.0.1:11434/api/'));
  if(url.endsWith('tags'))return Response.json({models:[{name:'test',size:100},{name:'remote-cloud',size:100}]});
  return Response.json({response:'<think>hidden</think>Analysis'});
 };
 t.after(()=>{global.fetch=real});
 const snap=await (await fetch(origin+'/api/bars?source=demo')).json();
 const names=await (await fetch(origin+'/api/models')).json();assert.deepEqual(names.models,['test']);
 const payload={method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({bars:snap.bars.slice(0,-1),focus:'range',model:'test'})};
 assert.deepEqual(await (await fetch(origin+'/api/explain',payload)).json(),{message:'Analysis'});
 payload.headers.origin='https://example.invalid';assert.equal((await fetch(origin+'/api/explain',payload)).status,403);
});

test('phone static demo works on GitHub Pages without a backend',async()=>{
 const html=fs.readFileSync(__dirname+'/index.html','utf8'),els={};
 for(const [,id] of html.matchAll(/ id="(\w+)"/g))els[id]={style:{},clientWidth:350,clientHeight:330,setAttribute(){},replaceChildren(node){this.firstChild=node}};
 let poll,elapsed=0,requests=0;
 const ctx=vm.createContext({
   document:{getElementById:id=>els[id],createElement:()=>({})},window:{addEventListener(){}},
   location:{protocol:'https:',hostname:'example.github.io'},
   Date:class extends Date{static now(){return elapsed}},
   setInterval(f,t){if(t===5000)poll=f;return t},clearInterval(){},setTimeout(){},clearTimeout(){},
   fetch:async()=>{requests++;throw Error('unexpected API call')}
 });
 for(const name of ['core','app','live'])vm.runInContext(fs.readFileSync(__dirname+'/'+name+'.js','utf8'),ctx);
 await new Promise(r=>setImmediate(r));
 assert.equal(els.aiControls.hidden,true);assert.equal(els.src.hidden,true);
 const first=els.bar.textContent;assert.match(first,/10:20/);
 elapsed=5000;await poll();assert.notEqual(first,els.bar.textContent);
 els.local.onclick();els.jump.onclick();assert.match(els.position.textContent,/10:15/);
 assert.match(els.notice.textContent,/30\/30/);
 els.live.onclick();await new Promise(r=>setImmediate(r));assert.equal(requests,0);
});
