const test=require('node:test'),assert=require('node:assert');
process.env.MOCK_AI='1';process.env.DATA_DIR='/tmp/oakawol-ai-test-'+Date.now();
const {app}=require('../server');
let server,base,cookie='';
test.before(async()=>{await new Promise(r=>server=app.listen(0,r));base='http://127.0.0.1:'+server.address().port});
test.after(()=>server.close());
async function call(path,options={}){const r=await fetch(base+path,{...options,headers:{'Content-Type':'application/json',cookie,...options.headers}});const set=r.headers.get('set-cookie');if(set)cookie=set.split(';')[0];return r}
test('memory persists and chat streams',async()=>{
  let r=await call('/api/me');assert.equal(r.status,200);
  r=await call('/api/conversations',{method:'POST',body:'{}'});const conv=(await r.json()).conversation;
  r=await call('/api/chat/stream',{method:'POST',body:JSON.stringify({conversationId:conv.id,model:'mock',content:'Remember that I prefer simple English'})});
  const text=await r.text();assert.match(text,/event: token/);assert.match(text,/Memory saved|learned/);
  r=await call('/api/memories');const memories=(await r.json()).memories;assert.equal(memories.length,1);assert.match(memories[0].text,/simple English/i);
  r=await call('/api/conversations/'+conv.id);const saved=(await r.json()).conversation;assert.equal(saved.messages.length,2);
});
test('account protects conversations',async()=>{
  let r=await call('/api/auth/register',{method:'POST',body:JSON.stringify({username:'tester'+Date.now(),password:'password123'})});assert.equal(r.status,200);
  r=await call('/api/conversations');assert.ok((await r.json()).conversations.length>=1);
});
test('free no key catalogs parse and Auto falls back across providers',()=>{
  const {allModels,parseKiloCatalog,parseLlm7Catalog,parseOvhCatalog,parsePollinationsCatalog,fallbackChain}=require('../server');
  assert.equal(parseKiloCatalog({data:[{id:'kilo-auto/free',name:'Auto Free',isFree:true,architecture:{input_modalities:['text'],output_modalities:['text']}},{id:'paid',isFree:false,architecture:{output_modalities:['text']}}]}).length,1);
  assert.equal(parseLlm7Catalog({data:[{id:'gemma4:31b',tier:'turbo',model_type:'chat',modalities:{input:['text','image']}}]}).length,1);
  assert.equal(parseOvhCatalog({data:[{id:'Meta-Llama-3_3-70B-Instruct',context_length:131072},{id:'bge-m3',context_length:8192}]}).length,1);
  assert.equal(parsePollinationsCatalog([{name:'openai-fast',tier:'anonymous',output_modalities:['text']}]).length,1);
  const free=allModels().filter(m=>m.free&&m.provider!=='auto');
  assert.ok(free.length>=30);
  assert.ok(free.some(m=>m.id==='kilo/kilo-auto/free'));
  const chain=fallbackChain(allModels()[0],'hello',false);
  assert.ok(chain.length>=3);
  assert.ok(chain.every(m=>m.free));
  const vision=fallbackChain(allModels()[0],'describe this',true);
  assert.ok(vision.length>=3);
  assert.ok(vision.every(m=>m.vision));
});
