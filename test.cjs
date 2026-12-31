const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {sample,parseCSV,session,showTime}=require('./core.js');
const server=require('./server.cjs');
const csv='time,open,high,low,close\n';
test('deterministic synthetic candles',()=>{
  assert.deepEqual(sample(),sample());
  for(const {o,h,l,c} of sample())assert.ok(l<=Math.min(o,c)&&h>=Math.max(o,c));
});
test('exclude 10:00 and later, including extreme prices',()=>{
 const d=sample();assert.equal(session(d.slice(0,15)),null);
 assert.equal(session(d.slice(0,16)).n,1);
 const first=session(d.slice(0,45));
 assert.equal(first.n,30);assert.equal(showTime(d[45].m),'10:00');
 d[45].h=100000;d[60].l=0;
 assert.deepEqual(session(d),first);
});
test('CSV import and minute boundaries',()=>{
 const rows=parseCSV(csv+'09:59,1,2,1,2\r\n10:00,2,3,2,3');
 assert.deepEqual(session(rows),{h:2,l:1,n:1});
});
test('invalid files rejected',()=>{
 for(const row of ['','99:99,1,2,1,2','09:30,5,1,4,5','09:30,0,0,0,0','09:30,1,2,1,2\n09:32,1,2,1,2','09:30,1,<img>,1,2'])assert.throws(()=>parseCSV(csv+row));
});
test('simulate mobile and desktop controls without network',()=>{
 const html=fs.readFileSync(__dirname+'/index.html','utf8');
 for(const width of [320,1280]){
  const els={};
  for(const [,id] of html.matchAll(/ id="(\w+)"/g))els[id]={clientWidth:width,clientHeight:400,setAttribute(){},replaceChildren(node){this.firstChild=node}};
  els.ticker.value='SP:SPX';els.tf.value='5';
  const context=vm.createContext({document:{getElementById:id=>els[id],createElement:()=>({setAttribute(){}})},window:{addEventListener(){}},setInterval(){},clearInterval(){},setTimeout(){},clearTimeout(){}});
  for(const name of ['core','app'])vm.runInContext(fs.readFileSync(__dirname+'/'+name+'.js','utf8'),context);
  assert.equal(els.widget.firstChild,undefined);
  els.jump.onclick();assert.match(els.position.textContent,/10:15/);
  els.step.onclick();assert.match(els.position.textContent,/10:16/);
  els.seek.value=1;els.seek.oninput();assert.equal(els.plot.innerHTML.match(/<rect/g).length,1);
  els.seek.value=121;els.seek.oninput();assert.doesNotMatch(els.plot.innerHTML,/NaN|Infinity/);
  els.tv.onclick();assert.match(els.widget.firstChild.srcdoc,/"symbol":"SP:SPX","interval":"5".*"style":"1"/);
  els.ticker.value='AMEX:SPY';els.tf.value='15';els.tf.onchange();
  assert.match(els.widget.firstChild.srcdoc,/"symbol":"AMEX:SPY","interval":"15"/);
  assert.match(els.external.href,/\/AMEX-SPY\//);
  els.local.onclick();assert.equal(els.widget.firstChild,undefined);
 }
});
test('local server only exposes app files',async t=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 t.after(()=>server.close());
 const origin='http://127.0.0.1:'+server.address().port;
 for(const path of ['/','/app.js','/core.js'])assert.equal((await fetch(origin+path)).status,200);
 for(const path of ['/server.cjs','/README.md','/orders','/.env','/api/trade'])assert.equal((await fetch(origin+path)).status,404);
 assert.equal((await fetch(origin+'/',{method:'POST'})).status,404);
});
