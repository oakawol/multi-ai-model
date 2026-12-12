try{for(const line of require("fs").readFileSync(require("path").join(__dirname,".env"),"utf8").split(/\n/)){const m=line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].replace(/^["']|["']$/g,"")}}catch{}
const express = require("express");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const COOKIE = "oakawol_ai_session";
const isPlaceholder = v => !v || /^(your_|not-configured|placeholder|changeme)/i.test(String(v).trim());
const KEYS = {
  groq: isPlaceholder(process.env.GROQ_KEY) ? "" : process.env.GROQ_KEY,
  gemini: isPlaceholder(process.env.GEMINI_KEY) ? "" : process.env.GEMINI_KEY,
  openrouter: isPlaceholder(process.env.OPENROUTER_KEY) ? "" : process.env.OPENROUTER_KEY,
  pollinations: isPlaceholder(process.env.POLLINATION_KEY || process.env.POLLINATIONS_API_KEY) ? "" : (process.env.POLLINATION_KEY || process.env.POLLINATIONS_API_KEY),
};
const MOCK = process.env.MOCK_AI === "1";
const FREE_CATALOG = process.env.DISABLE_FREE_CATALOG !== "1" && !MOCK;

const KEYED_MODELS = [
  { id:"llama-3.3-70b-versatile", name:"Llama 3.3 70B", provider:"groq", desc:"Strong all round chat and reasoning", badge:"Needs key" },
  { id:"llama-3.1-8b-instant", name:"Llama 3.1 8B", provider:"groq", desc:"Fastest replies for everyday questions", badge:"Needs key" },
  { id:"qwen/qwen3-32b", name:"Qwen3 32B", provider:"groq", desc:"Coding and technical problem solving", badge:"Needs key" },
  { id:"moonshotai/kimi-k2-instruct", name:"Kimi K2", provider:"groq", desc:"Long tasks and agentic workflows", badge:"Needs key" },
  { id:"meta-llama/llama-4-scout-17b-16e-instruct", name:"Llama 4 Scout", provider:"groq", desc:"Image understanding and fast chat", badge:"Needs key", vision:true },
  { id:"gemini-2.5-flash", name:"Gemini 2.5 Flash", provider:"gemini", desc:"Balanced speed reasoning and vision", badge:"Needs key", vision:true },
  { id:"gemini-2.5-flash-lite", name:"Gemini 2.5 Flash Lite", provider:"gemini", desc:"Very fast everyday assistant", badge:"Needs key", vision:true },
  { id:"qwen/qwen3-coder:free", name:"Qwen3 Coder", provider:"openrouter", desc:"Repo scale coding help", badge:"Needs key" },
  { id:"deepseek/deepseek-r1:free", name:"DeepSeek R1", provider:"openrouter", desc:"Deep step by step reasoning", badge:"Needs key" },
  { id:"meta-llama/llama-3.3-70b-instruct:free", name:"Llama 3.3 70B Free", provider:"openrouter", desc:"General chat through OpenRouter", badge:"Needs key" },
  { id:"mistralai/mistral-small-3.1-24b-instruct:free", name:"Mistral Small", provider:"openrouter", desc:"Fast structured answers", badge:"Needs key", vision:true },
  { id:"pollinations/openai", name:"GPT via Pollinations", provider:"pollinations", upstream:"openai", desc:"General chat and reasoning", badge:"Needs key", vision:true },
  { id:"pollinations/openai-fast", name:"GPT Fast via Pollinations", provider:"pollinations", upstream:"openai-fast", desc:"Quick answers with a Pollinations key", badge:"Needs key" },
  { id:"pollinations/claude-fast", name:"Claude Fast", provider:"pollinations", upstream:"claude-fast", desc:"Writing and careful reasoning", badge:"Needs key" },
  { id:"pollinations/gemini", name:"Gemini via Pollinations", provider:"pollinations", upstream:"gemini", desc:"Long context and vision", badge:"Needs key", vision:true },
  { id:"pollinations/deepseek", name:"DeepSeek via Pollinations", provider:"pollinations", upstream:"deepseek", desc:"Reasoning and coding", badge:"Needs key" },
  { id:"pollinations/qwen-coder", name:"Qwen Coder via Pollinations", provider:"pollinations", upstream:"qwen-coder", desc:"Coding specialist", badge:"Needs key" },
  { id:"pollinations/mistral", name:"Mistral via Pollinations", provider:"pollinations", upstream:"mistral", desc:"Fast European model", badge:"Needs key" },
  { id:"pollinations/grok", name:"Grok via Pollinations", provider:"pollinations", upstream:"grok", desc:"Direct conversational style", badge:"Needs key" },
  { id:"pollinations/perplexity-fast", name:"Perplexity Sonar", provider:"pollinations", upstream:"perplexity-fast", desc:"Web aware answers", badge:"Needs key" },
];

const FREE_PROVIDERS = {
  kilo:{label:"Kilo Gateway",limit:"200 requests per hour per server IP",privacy:"Prompts may be logged and used to improve upstream services. Do not send secrets."},
  llm7:{label:"LLM7",limit:"10 requests per minute and 60 per hour per server IP",privacy:"Requests go to a third party gateway. Do not send secrets."},
  ovh:{label:"OVHcloud",limit:"2 requests per minute per model per server IP",privacy:"European hosted open models. Do not send secrets."},
  "pollinations-free":{label:"Pollinations Classic",limit:"1 request every 45 seconds and 100 replies per day per server IP",privacy:"Anonymous classic route. Do not send secrets."},
};
function freeModel(provider,upstream,name,desc,vision=false){
  const info=FREE_PROVIDERS[provider];
  return {id:`${provider}/${upstream}`,upstream,name,provider,desc:`${desc} · ${info.label} · ${info.limit}`,badge:"Free · No key",free:true,noKey:true,vision:Boolean(vision),privacy:info.privacy,limit:info.limit};
}
const SEED_FREE_MODELS = [
  freeModel("kilo","kilo-auto/free","Kilo Auto Free","Rotates through current free Kilo models"),
  freeModel("kilo","meta/muse-ember-1.1:free","Muse Ember 1.1","Multimodal chat and coding",true),
  freeModel("kilo","recursive/flint-v1.1:free","Flint 1.1","Reasoning and coding"),
  freeModel("kilo","scaledown/toolcall:free","ScaleDown Toolcall","Tool focused chat"),
  freeModel("kilo","nvidia/nemotron-3.5-super-vl:free","Nemotron 3.5 Super VL","Vision reasoning and coding",true),
  freeModel("kilo","nvidia/nemotron-3.5-lightning:free","Nemotron 3.5 Lightning","Fast reasoning and coding"),
  freeModel("kilo","nvidia/nemotron-3-ultra-550b-a55b:free","Nemotron 3 Ultra 550B","Large reasoning model"),
  freeModel("kilo","nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free","Nemotron 3 Nano Omni","Vision and reasoning",true),
  freeModel("kilo","openrouter/free","OpenRouter Free Router","Routes to a current free OpenRouter model",true),
  freeModel("kilo","reflection/beam-contributor","Beam 1.0 Contributor","Coding and reasoning"),
  freeModel("kilo","stealth/glyph-cluster","Glyph Cluster","General chat"),
  freeModel("llm7","gemma4:31b","Gemma 4 31B","Vision and everyday chat",true),
  freeModel("llm7","gpt-oss:20b","GPT OSS 20B","Fast general chat"),
  freeModel("llm7","minimax-m2.7","MiniMax M2.7","Reasoning and coding"),
  freeModel("llm7","mistral-Nemo-Instruct-2407","Mistral Nemo","Fast general chat"),
  freeModel("ovh","gpt-oss-120b","GPT OSS 120B","Large open reasoning model"),
  freeModel("ovh","gpt-oss-20b","GPT OSS 20B","Fast open reasoning model"),
  freeModel("ovh","Meta-Llama-3_3-70B-Instruct","Llama 3.3 70B","Strong general chat"),
  freeModel("ovh","Mistral-Small-3.2-24B-Instruct-2506","Mistral Small 3.2","Fast structured answers",true),
  freeModel("ovh","Qwen3.5-397B-A17B","Qwen3.5 397B","Large vision and reasoning model",true),
  freeModel("ovh","Qwen3.8-27B","Qwen3.8 27B","Vision coding and reasoning",true),
  freeModel("ovh","Qwen3.6-27B","Qwen3.6 27B","Vision coding and reasoning",true),
  freeModel("ovh","qwen3.6-35b-a3b","Qwen3.6 35B","Coding and reasoning"),
  freeModel("ovh","Qwen3.5-9B","Qwen3.5 9B","Fast vision chat",true),
  freeModel("ovh","Qwen2.5-VL-72B-Instruct","Qwen2.5 VL 72B","Image understanding",true),
  freeModel("ovh","qwen3-vl-30b-a3b","Qwen3 VL 30B","Image understanding",true),
  freeModel("ovh","DeepSeek-V4.1-Flash-1017","DeepSeek V4.1 Flash","Fast reasoning and coding",true),
  freeModel("ovh","nemotron3-nano-30b","Nemotron 3 Nano 30B","Reasoning and coding"),
  freeModel("ovh","nemotron3-omni-30b","Nemotron 3 Omni 30B","Vision and reasoning",true),
  freeModel("ovh","gemma-4-26b-a4b","Gemma 4 26B","General chat"),
  freeModel("ovh","laguna-xs-2.1","Laguna XS 2.1","Compact coding model"),
  freeModel("ovh","Olala-v1.0-mini-7A1B","Olala Mini","Small general chat model"),
  freeModel("ovh","clef-flash","Clef Flash","Fast general chat"),
  freeModel("pollinations-free","openai-fast","GPT 6 Luna","Anonymous Pollinations classic chat"),
];
let freeModels=[...SEED_FREE_MODELS];
const catalogState={updatedAt:null,providers:{}};
const modelHealth=new Map();
const providerGate=new Map();
function allModels(){
  const auto={id:"auto",name:"Auto",provider:"auto",desc:"Free no key models first with automatic fallback",badge:"Free · No key",free:true,noKey:true};
  return [auto,...freeModels,...KEYED_MODELS,...(MOCK?[{id:"mock",name:"Demo Model",provider:"mock",desc:"Local test model",badge:"Test",vision:true}]:[])];
}
const available=m=>m.provider==="auto"?allModels().some(x=>x.provider!=="auto"&&available(x)):m.free?true:m.provider==="mock"?MOCK:Boolean(KEYS[m.provider]);
function publicModels(){
  return allModels().map(m=>{
    const health=modelHealth.get(m.id);
    return {...m,available:available(m),health:health?.status||"unknown",lastChecked:health?.at||null};
  });
}
function cleanModelName(value,fallback){
  return String(value||fallback||"Model").replace(/\s*\(free\)\s*$/i,"").replace(/^[^:]{1,30}:\s*/,"").trim().slice(0,80)||fallback;
}
function parseKiloCatalog(data){
  return (data?.data||[]).filter(m=>m?.isFree&&m.id&&m.architecture?.output_modalities?.includes("text"))
    .map(m=>freeModel("kilo",m.id,cleanModelName(m.name,m.id),"Current free Kilo model",m.architecture?.input_modalities?.includes("image")));
}
function parseLlm7Catalog(data){
  return (data?.data||[]).filter(m=>m?.tier==="turbo"&&m.model_type==="chat"&&!m.usage_based_only)
    .map(m=>freeModel("llm7",m.id,cleanModelName(m.id,m.id),"Anonymous LLM7 turbo model",m.modalities?.input?.includes("image")||m.capabilities?.vision));
}
const OVH_VISION=new Set(["Mistral-Small-3.2-24B-Instruct-2506","Qwen3.5-397B-A17B","Qwen3.8-27B","Qwen3.6-27B","Qwen3.5-9B","Qwen2.5-VL-72B-Instruct","qwen3-vl-30b-a3b","DeepSeek-V4.1-Flash-1017","nemotron3-omni-30b"]);
function parseOvhCatalog(data){
  const skip=/embedding|bge-|whisper|tts|stable-diffusion|qwen3guard|summarise|translate|solaria/i;
  return (data?.data||[]).filter(m=>m?.id&&Number(m.context_length)>0&&!skip.test(m.id))
    .map(m=>freeModel("ovh",m.id,cleanModelName(m.id.replaceAll("_"," "),m.id),"Anonymous OVHcloud open model",OVH_VISION.has(m.id)));
}
function parsePollinationsCatalog(data){
  return (Array.isArray(data)?data:[]).filter(m=>m?.name&&m.tier==="anonymous"&&m.output_modalities?.includes("text"))
    .map(m=>freeModel("pollinations-free",m.name,cleanModelName(m.description,m.name),"Anonymous Pollinations classic chat",m.vision));
}
const CATALOGS=[
  ["kilo","https://api.kilo.ai/api/gateway/models",parseKiloCatalog],
  ["llm7","https://api.llm7.io/v1/models",parseLlm7Catalog],
  ["ovh","https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/models",parseOvhCatalog],
  ["pollinations-free","https://text.pollinations.ai/models",parsePollinationsCatalog],
];
async function refreshFreeCatalog(){
  if(!FREE_CATALOG)return;
  const found=[];
  await Promise.all(CATALOGS.map(async([provider,url,parse])=>{
    try{
      const r=await fetch(url,{headers:{"User-Agent":"OakawolAI/1.0"},signal:AbortSignal.timeout(15000)});
      if(!r.ok)throw new Error(String(r.status));
      const models=parse(await r.json());
      if(!models.length)throw new Error("empty catalog");
      found.push(...models);
      catalogState.providers[provider]={ok:true,count:models.length,checkedAt:nowIso()};
    }catch(e){
      found.push(...SEED_FREE_MODELS.filter(m=>m.provider===provider));
      catalogState.providers[provider]={ok:false,count:SEED_FREE_MODELS.filter(m=>m.provider===provider).length,checkedAt:nowIso(),error:String(e.message||e).slice(0,80)};
    }
  }));
  const order={kilo:0,llm7:1,ovh:2,"pollinations-free":3};
  freeModels=found.sort((a,b)=>order[a.provider]-order[b.provider]);
  catalogState.updatedAt=nowIso();
}
function nowIso(){return new Date().toISOString()}
if(FREE_CATALOG){
  refreshFreeCatalog().catch(()=>{});
  const timer=setInterval(()=>refreshFreeCatalog().catch(()=>{}),6*60*60*1000);
  timer.unref?.();
}

let db = { users:[], sessions:[], conversations:[], memories:[] };
function loadDb(){
  try { db = { ...db, ...JSON.parse(fs.readFileSync(DB_FILE,"utf8")) }; } catch {}
  db.sessions = db.sessions.filter(s => s.expires > Date.now());
}
function saveDb(){
  fs.mkdirSync(DATA_DIR,{recursive:true});
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db), {mode:0o600});
  fs.renameSync(tmp, DB_FILE);
}
loadDb();
const id = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const hash = v => crypto.createHash("sha256").update(v).digest("hex");
function passwordHash(password,salt=crypto.randomBytes(16).toString("hex")){
  return { salt, hash:crypto.scryptSync(password,salt,64).toString("hex") };
}
function cleanText(v,max=12000){ return typeof v==="string" ? v.trim().slice(0,max) : ""; }

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use((req,res,next)=>{
  res.set({
    "X-Content-Type-Options":"nosniff",
    "X-Frame-Options":"SAMEORIGIN",
    "Referrer-Policy":"same-origin",
    "Permissions-Policy":"camera=(), microphone=(self), geolocation=()",
    "Content-Security-Policy":"default-src 'self'; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self' 'unsafe-inline'; connect-src 'self'; media-src 'self' blob: data:",
  });
  next();
});
app.use(express.json({limit:"8mb"}));
app.use(express.static(__dirname,{index:"index.html",extensions:["html"],setHeaders:(res,file)=>{ if(file.endsWith(".html")) res.set("Cache-Control","no-cache"); }}));

const buckets = new Map();
function rateLimit(key,limit,windowMs){
  const t=Date.now(), arr=(buckets.get(key)||[]).filter(x=>t-x<windowMs);
  arr.push(t); buckets.set(key,arr);
  if (buckets.size>5000) buckets.clear();
  return arr.length<=limit;
}
function parseCookies(req){
  return Object.fromEntries(String(req.headers.cookie||"").split(";").map(x=>x.trim().split(/=(.*)/s).slice(0,2)).filter(x=>x[0]));
}
function setSession(req,res,user){
  const token=crypto.randomBytes(32).toString("base64url");
  db.sessions=db.sessions.filter(s=>s.userId!==user.id || s.expires>Date.now());
  db.sessions.push({hash:hash(token),userId:user.id,expires:Date.now()+1000*60*60*24*90});
  saveDb();
  const secure=req.secure || req.headers["x-forwarded-proto"]==="https";
  res.set("Set-Cookie",`${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60*60*24*90}${secure?"; Secure":""}`);
}
function currentUser(req,res,create=true){
  const token=parseCookies(req)[COOKIE];
  const session=token && db.sessions.find(s=>s.hash===hash(token)&&s.expires>Date.now());
  let user=session && db.users.find(u=>u.id===session.userId);
  if(!user && create){
    user={id:id(),username:null,memoryEnabled:true,created:now()};
    db.users.push(user); setSession(req,res,user);
  }
  return user;
}
const publicUser=u=>({id:u.id,username:u.username,guest:!u.username,memoryEnabled:u.memoryEnabled!==false});
const ownConversation=(req,res)=>{
  const user=currentUser(req,res);
  const conv=db.conversations.find(c=>c.id===req.params.id&&c.userId===user.id);
  if(!conv) res.status(404).json({error:"Conversation not found"});
  return {user,conv};
};
const convSummary=c=>({id:c.id,title:c.title,model:c.model,pinned:!!c.pinned,archived:!!c.archived,created:c.created,updated:c.updated,messageCount:c.messages.length,preview:c.messages.at(-1)?.content?.slice(0,120)||""});

app.get("/api/health",(req,res)=>res.json({ok:true,freeProviders:Object.keys(FREE_PROVIDERS),keyProviders:Object.fromEntries(Object.entries(KEYS).map(([k,v])=>[k,Boolean(v)])),catalog:catalogState,mock:MOCK}));
app.get("/api/models",(req,res)=>res.json({models:publicModels(),configured:allModels().some(m=>m.provider!=="auto"&&available(m)),freeCount:freeModels.length,catalog:catalogState}));
app.get("/api/me",(req,res)=>res.json({user:publicUser(currentUser(req,res))}));
app.patch("/api/me",(req,res)=>{
  const user=currentUser(req,res);
  if(typeof req.body?.memoryEnabled==="boolean") user.memoryEnabled=req.body.memoryEnabled;
  saveDb(); res.json({user:publicUser(user)});
});
app.post("/api/auth/register",(req,res)=>{
  if(!rateLimit("auth:"+req.ip,20,60000)) return res.status(429).json({error:"Too many attempts. Try again in a minute."});
  const username=cleanText(req.body?.username,40).toLowerCase(), password=String(req.body?.password||"");
  if(!/^[a-z0-9_.-]{3,40}$/.test(username)) return res.status(400).json({error:"Username must be 3 to 40 letters, numbers, dot, dash or underscore."});
  if(password.length<8) return res.status(400).json({error:"Password must be at least 8 characters."});
  if(db.users.some(u=>u.username===username)) return res.status(409).json({error:"That username is already taken."});
  const guest=currentUser(req,res);
  const p=passwordHash(password);
  guest.username=username; guest.salt=p.salt; guest.passwordHash=p.hash;
  saveDb(); setSession(req,res,guest);
  res.json({user:publicUser(guest)});
});
app.post("/api/auth/login",(req,res)=>{
  if(!rateLimit("auth:"+req.ip,20,60000)) return res.status(429).json({error:"Too many attempts. Try again in a minute."});
  const username=cleanText(req.body?.username,40).toLowerCase(), password=String(req.body?.password||"");
  const user=db.users.find(u=>u.username===username);
  if(!user || passwordHash(password,user.salt).hash!==user.passwordHash) return res.status(401).json({error:"Wrong username or password."});
  const guest=currentUser(req,res,false);
  if(guest && guest.id!==user.id && !guest.username){
    for(const c of db.conversations) if(c.userId===guest.id) c.userId=user.id;
    for(const m of db.memories) if(m.userId===guest.id) m.userId=user.id;
    db.users=db.users.filter(u=>u.id!==guest.id);
  }
  setSession(req,res,user); res.json({user:publicUser(user)});
});
app.post("/api/auth/logout",(req,res)=>{
  const token=parseCookies(req)[COOKIE];
  if(token) db.sessions=db.sessions.filter(s=>s.hash!==hash(token));
  saveDb(); res.set("Set-Cookie",`${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  res.json({ok:true});
});

app.get("/api/conversations",(req,res)=>{
  const user=currentUser(req,res), q=cleanText(req.query.q,100).toLowerCase();
  let list=db.conversations.filter(c=>c.userId===user.id);
  if(q) list=list.filter(c=>c.title.toLowerCase().includes(q)||c.messages.some(m=>m.content.toLowerCase().includes(q)));
  list.sort((a,b)=>(b.pinned-a.pinned)||new Date(b.updated)-new Date(a.updated));
  res.json({conversations:list.map(convSummary)});
});
app.post("/api/conversations",(req,res)=>{
  const user=currentUser(req,res);
  const conv={id:id(),userId:user.id,title:"New chat",model:cleanText(req.body?.model,100)||"auto",pinned:false,archived:false,messages:[],summary:"",created:now(),updated:now()};
  db.conversations.unshift(conv); saveDb(); res.status(201).json({conversation:conv});
});
app.get("/api/conversations/:id",(req,res)=>{ const {conv}=ownConversation(req,res); if(conv) res.json({conversation:conv}); });
app.patch("/api/conversations/:id",(req,res)=>{
  const {conv}=ownConversation(req,res); if(!conv)return;
  if(req.body?.title!==undefined) conv.title=cleanText(req.body.title,100)||"Untitled";
  if(req.body?.model!==undefined) conv.model=cleanText(req.body.model,100)||"auto";
  if(typeof req.body?.pinned==="boolean") conv.pinned=req.body.pinned;
  if(typeof req.body?.archived==="boolean") conv.archived=req.body.archived;
  conv.updated=now(); saveDb(); res.json({conversation:convSummary(conv)});
});
app.delete("/api/conversations/:id",(req,res)=>{
  const {user,conv}=ownConversation(req,res); if(!conv)return;
  db.conversations=db.conversations.filter(c=>c.id!==conv.id); saveDb(); res.json({ok:true});
});

app.get("/api/memories",(req,res)=>{
  const user=currentUser(req,res);
  res.json({memories:db.memories.filter(m=>m.userId===user.id).sort((a,b)=>new Date(b.updated)-new Date(a.updated))});
});
app.post("/api/memories",(req,res)=>{
  const user=currentUser(req,res), text=cleanText(req.body?.text,500);
  if(!text) return res.status(400).json({error:"Memory text is required."});
  const memory={id:id(),userId:user.id,text,source:"manual",enabled:true,created:now(),updated:now()};
  db.memories.unshift(memory); saveDb(); res.status(201).json({memory});
});
app.patch("/api/memories/:id",(req,res)=>{
  const user=currentUser(req,res), memory=db.memories.find(m=>m.id===req.params.id&&m.userId===user.id);
  if(!memory) return res.status(404).json({error:"Memory not found"});
  if(req.body?.text!==undefined) memory.text=cleanText(req.body.text,500)||memory.text;
  if(typeof req.body?.enabled==="boolean") memory.enabled=req.body.enabled;
  memory.updated=now(); saveDb(); res.json({memory});
});
app.delete("/api/memories/:id",(req,res)=>{
  const user=currentUser(req,res);
  db.memories=db.memories.filter(m=>!(m.id===req.params.id&&m.userId===user.id)); saveDb(); res.json({ok:true});
});

function extractMemories(user,text){
  if(user.memoryEnabled===false) return [];
  const patterns=[
    /(?:please\s+)?remember(?:\s+that)?\s+(.{3,220})/i,
    /\bmy name is\s+([A-Za-z][A-Za-z .'-]{1,60})/i,
    /\bmera naam\s+([A-Za-z][A-Za-z .'-]{1,60})/i,
    /\bi (?:live|am from)\s+(?:in\s+)?(.{2,100})/i,
    /\bi (?:like|love|prefer)\s+(.{2,140})/i,
    /\bmujhe\s+(.{2,120}?)\s+pasand hai/i,
  ];
  const found=[];
  for(const p of patterns){ if(found.length) break;
    const m=text.match(p); if(!m) continue;
    let value=m[1].replace(/[.!?]+$/,"").trim();
    if(/my name is/i.test(m[0])) value=`User's name is ${value}`;
    else if(/mera naam/i.test(m[0])) value=`User's name is ${value}`;
    else if(/\bi (?:live|am from)/i.test(m[0])) value=`User lives in or is from ${value}`;
    else if(/\bi (?:like|love|prefer)/i.test(m[0])) value=`User likes or prefers ${value}`;
    else if(/mujhe/i.test(m[0])) value=`User likes ${value}`;
    if(value.length>=3 && !db.memories.some(x=>x.userId===user.id&&x.text.toLowerCase()===value.toLowerCase())){
      const memory={id:id(),userId:user.id,text:value.slice(0,500),source:"chat",enabled:true,created:now(),updated:now()};
      db.memories.unshift(memory); found.push(memory);
    }
  }
  db.memories=db.memories.filter((m,i,all)=>m.userId!==user.id || all.filter(x=>x.userId===user.id).indexOf(m)<200);
  return found;
}
function preferredFreeIds(text,hasImage){
  if(hasImage)return ["llm7/gemma4:31b","kilo/meta/muse-ember-1.1:free","kilo/nvidia/nemotron-3.5-super-vl:free","kilo/openrouter/free","ovh/Qwen2.5-VL-72B-Instruct","ovh/qwen3-vl-30b-a3b","kilo/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free"];
  if(/code|debug|function|bug|program|javascript|python|repo|error/i.test(text))return ["kilo/reflection/beam-contributor","kilo/kilo-auto/free","kilo/nvidia/nemotron-3.5-lightning:free","llm7/minimax-m2.7","ovh/laguna-xs-2.1","ovh/DeepSeek-V4.1-Flash-1017","kilo/recursive/flint-v1.1:free"];
  return ["kilo/kilo-auto/free","llm7/gemma4:31b","kilo/nvidia/nemotron-3-ultra-550b-a55b:free","ovh/Meta-Llama-3_3-70B-Instruct","llm7/gpt-oss:20b","kilo/nvidia/nemotron-3.5-lightning:free","ovh/gpt-oss-120b","llm7/mistral-Nemo-Instruct-2407"];
}
function gateWaitMs(model){
  const t=Date.now();
  const health=modelHealth.get(model.id);
  if(health?.cooldownUntil>t)return health.cooldownUntil-t;
  const last=providerGate.get(model.provider+":"+(model.provider==="ovh"?model.upstream:""))||0;
  const gap=model.provider==="pollinations-free"?45000:model.provider==="ovh"?30000:model.provider==="llm7"?6000:model.provider==="kilo"?18000:0;
  return Math.max(0,last+gap-t);
}
function markGate(model){
  if(model.free)providerGate.set(model.provider+":"+(model.provider==="ovh"?model.upstream:""),Date.now());
}
function chooseAuto(text,hasImage){
  const models=allModels();
  return preferredFreeIds(text,hasImage).map(id=>models.find(m=>m.id===id)).find(m=>m&&available(m)&&(!hasImage||m.vision)&&gateWaitMs(m)===0)
    || models.find(m=>m.free&&available(m)&&(!hasImage||m.vision)&&gateWaitMs(m)===0)
    || models.find(m=>m.provider!=="auto"&&available(m)&&(!hasImage||m.vision));
}
function fallbackChain(model,text,hasImage){
  const models=allModels();
  const first=model.id==="auto"?chooseAuto(text,hasImage):model;
  const preferred=preferredFreeIds(text,hasImage).map(id=>models.find(m=>m.id===id)).filter(Boolean);
  const rest=[...preferred,...models.filter(m=>m.free),...models.filter(m=>!m.free&&m.provider!=="auto")];
  const chain=[];
  for(const candidate of [first,...rest]){
    if(!candidate||candidate.provider==="auto"||!available(candidate))continue;
    if(hasImage&&!candidate.vision)continue;
    if(chain.some(m=>m.id===candidate.id))continue;
    if(candidate.free&&gateWaitMs(candidate)>0&&candidate.id!==first?.id)continue;
    chain.push(candidate);
    if(chain.length>=6)break;
  }
  return chain;
}
function providerMessages(conv,user){
  const memories=user.memoryEnabled===false?[]:db.memories.filter(m=>m.userId===user.id&&m.enabled).slice(0,40);
  const older=conv.messages.slice(0,-30).filter(m=>m.role==="user").map(m=>m.content.slice(0,180)).slice(-8);
  const system=[
    "You are Oakawol AI, a premium helpful assistant. Answer in the user's language, including Hinglish when they use it. Be clear, warm and useful. Use Markdown when it helps. Never claim a tool or web search was used unless the selected model actually provides it.",
    memories.length?`Persistent memory about this user:\n${memories.map(m=>"- "+m.text).join("\n")}`:"",
    older.length?`Earlier in this conversation the user discussed: ${older.join(" | ")}`:"",
  ].filter(Boolean).join("\n\n");
  const messages=conv.messages.slice(-30).map(m=>{
    const atts=m.attachments||[];
    const textParts=[m.content,...atts.filter(a=>a.text).map(a=>`\n\n[Attached file: ${a.name}]\n${a.text.slice(0,12000)}`)].join("");
    const images=atts.filter(a=>a.dataUrl?.startsWith("data:image/"));
    if(m.role==="user"&&images.length) return {role:m.role,content:[{type:"text",text:textParts},...images.map(a=>({type:"image_url",image_url:{url:a.dataUrl}}))]};
    return {role:m.role,content:textParts};
  });
  return {system,messages};
}
async function* streamOpenAI(url,key,model,system,messages,signal,extraHeaders={},options={}){
  const headers={"Content-Type":"application/json",...extraHeaders};
  if(key)headers.Authorization=`Bearer ${key}`;
  const body={model,messages:[{role:"system",content:system},...messages],temperature:0.7,max_tokens:options.maxTokens||4096,stream:true,...(options.extraBody||{})};
  if(options.includeUsage)body.stream_options={include_usage:true};
  const r=await fetch(url,{method:"POST",signal,headers,body:JSON.stringify(body)});
  if(!r.ok)throw new Error(`${r.status} ${(await r.text()).slice(0,300)}`);
  if((r.headers.get("content-type")||"").includes("application/json")){
    const json=await r.json();
    const message=json.choices?.[0]?.message||{};
    const text=typeof message.content==="string"?message.content:Array.isArray(message.content)?message.content.map(x=>x.text||"").join(""):"";
    if(text)yield{text};
    if(json.usage)yield{usage:json.usage};
    return;
  }
  yield* parseSse(r,json=>{
    const delta=json.choices?.[0]?.delta||{};
    const message=json.choices?.[0]?.message||{};
    return {text:delta.content||message.content||"",usage:json.usage};
  });
}
async function* streamGemini(model,system,messages,signal){
  const contents=messages.map(m=>{
    const parts=[];
    if(Array.isArray(m.content)) for(const p of m.content){
      if(p.type==="text") parts.push({text:p.text});
      if(p.type==="image_url"){ const match=p.image_url.url.match(/^data:([^;]+);base64,(.+)$/); if(match) parts.push({inlineData:{mimeType:match[1],data:match[2]}}); }
    } else parts.push({text:m.content});
    return {role:m.role==="assistant"?"model":"user",parts};
  });
  const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,{
    method:"POST",signal,headers:{"Content-Type":"application/json","x-goog-api-key":KEYS.gemini},
    body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents,generationConfig:{temperature:0.7,maxOutputTokens:4096}})
  });
  if(!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0,300)}`);
  yield* parseSse(r,json=>({text:(json.candidates?.[0]?.content?.parts||[]).map(p=>p.text||"").join(""),
    usage:json.usageMetadata?{prompt_tokens:json.usageMetadata.promptTokenCount||0,completion_tokens:json.usageMetadata.candidatesTokenCount||0,total_tokens:json.usageMetadata.totalTokenCount||0}:undefined}));
}
async function* parseSse(response,map){
  const reader=response.body.getReader(), decoder=new TextDecoder(); let buffer="";
  while(true){
    const {done,value}=await reader.read(); if(done)break;
    buffer+=decoder.decode(value,{stream:true});
    const lines=buffer.split("\n"); buffer=lines.pop();
    for(const line of lines){
      const data=line.trim().replace(/^data:\s*/,"");
      if(!data||data==="[DONE]") continue;
      try{ const out=map(JSON.parse(data)); if(out.text||out.usage) yield out; }catch{}
    }
  }
}
function trimForPollinations(system,messages){
  let sys=system.slice(0,5000);
  const picked=[];
  let total=sys.length;
  for(const message of [...messages].reverse()){
    const text=typeof message.content==="string"?message.content:message.content.filter(x=>x.type==="text").map(x=>x.text).join("\n");
    const clean={role:message.role,content:text.slice(0,6000)};
    if(total+clean.content.length>14500&&picked.length)continue;
    picked.unshift(clean);total+=clean.content.length;
  }
  return {system:sys,messages:picked};
}
async function* streamModel(model,system,messages,signal){
  if(model.provider==="mock"){
    const last=messages.at(-1), text=Array.isArray(last?.content)?last.content.find(x=>x.type==="text")?.text:last?.content;
    const reply=`Demo reply. I received: **${String(text||"").slice(0,180)}**\n\nStreaming, memory and history are working in this local test.`;
    for(const part of reply.match(/.{1,24}/gs)||[]){ await new Promise(r=>setTimeout(r,15)); yield {text:part}; }
    yield {usage:{prompt_tokens:20,completion_tokens:30,total_tokens:50}};
  } else if(model.provider==="kilo") yield* streamOpenAI("https://api.kilo.ai/api/gateway/chat/completions","",model.upstream,system,messages,signal,{"HTTP-Referer":"https://oakawol.online/multi-ai-model/","X-Title":"Oakawol AI"},{extraBody:{reasoning:{enabled:false}}});
  else if(model.provider==="llm7") yield* streamOpenAI("https://api.llm7.io/v1/chat/completions","unused",model.upstream,system,messages,signal);
  else if(model.provider==="ovh") yield* streamOpenAI("https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions","",model.upstream,system,messages,signal);
  else if(model.provider==="pollinations-free"){
    const trimmed=trimForPollinations(system,messages);
    yield* streamOpenAI("https://text.pollinations.ai/openai","",model.upstream,trimmed.system,trimmed.messages,signal,{},{maxTokens:1500});
  }
  else if(model.provider==="groq") yield* streamOpenAI("https://api.groq.com/openai/v1/chat/completions",KEYS.groq,model.id,system,messages,signal,{},{includeUsage:true});
  else if(model.provider==="openrouter") yield* streamOpenAI("https://openrouter.ai/api/v1/chat/completions",KEYS.openrouter,model.id,system,messages,signal,{"HTTP-Referer":"https://oakawol.online/multi-ai-model/","X-Title":"Oakawol AI"},{includeUsage:true});
  else if(model.provider==="pollinations") yield* streamOpenAI("https://gen.pollinations.ai/v1/chat/completions",KEYS.pollinations,model.upstream||model.id,system,messages,signal,{},{includeUsage:true});
  else if(model.provider==="gemini") yield* streamGemini(model.id,system,messages,signal);
}

app.post("/api/chat/stream",async(req,res)=>{
  const user=currentUser(req,res);
  if(!rateLimit("chat:"+user.id,40,60000)) return res.status(429).json({error:"Too many messages. Wait a minute and try again."});
  let conv=db.conversations.find(c=>c.id===req.body?.conversationId&&c.userId===user.id);
  if(!conv){
    conv={id:id(),userId:user.id,title:"New chat",model:"auto",pinned:false,archived:false,messages:[],summary:"",created:now(),updated:now()};
    db.conversations.unshift(conv);
  }
  const mode=req.body?.mode;
  if(mode==="regenerate"){
    while(conv.messages.length&&conv.messages.at(-1).role==="assistant") conv.messages.pop();
  } else if(mode==="edit"){
    const idx=conv.messages.findIndex(m=>m.id===req.body?.messageId&&m.role==="user");
    if(idx<0) return res.status(404).json({error:"Message not found"});
    conv.messages=conv.messages.slice(0,idx);
    conv.messages.push({id:id(),role:"user",content:cleanText(req.body?.content),attachments:sanitizeAttachments(req.body?.attachments),created:now()});
  } else {
    const content=cleanText(req.body?.content), attachments=sanitizeAttachments(req.body?.attachments);
    if(!content&&!attachments.length) return res.status(400).json({error:"Write a message or attach a file."});
    conv.messages.push({id:id(),role:"user",content,attachments,created:now()});
  }
  const lastUser=[...conv.messages].reverse().find(m=>m.role==="user");
  if(!lastUser) return res.status(400).json({error:"Nothing to answer yet."});
  if(conv.title==="New chat") conv.title=(lastUser.content||lastUser.attachments?.[0]?.name||"New chat").replace(/\s+/g," ").slice(0,64);
  const requested=allModels().find(m=>m.id===req.body?.model)||allModels()[0];
  conv.model=requested.id; conv.updated=now();
  const learned=extractMemories(user,lastUser.content||"");
  saveDb();

  const hasImage=Boolean(lastUser.attachments?.some(a=>a.dataUrl));
  const chain=fallbackChain(requested,lastUser.content||"",hasImage);
  res.set({"Content-Type":"text/event-stream","Cache-Control":"no-cache, no-transform","Connection":"keep-alive","X-Accel-Buffering":"no"});
  const send=(event,data)=>res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  send("meta",{conversation:convSummary(conv),learned});
  if(!chain.length){
    send("error",{error:hasImage?"No free vision model is available right now. Try again shortly or choose a vision model.":"Free models are cooling down right now. Try again shortly."});
    return res.end();
  }
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),120000);
  req.on("close",()=>controller.abort());
  let full="", usage=null, used=null, lastError=null;
  for(const model of chain){
    try{
      if(model.free&&gateWaitMs(model)>0)throw new Error(`Free provider cooling down. Retry in ${Math.ceil(gateWaitMs(model)/1000)} seconds.`);
      markGate(model);
      full=""; usage=null;
      const {system,messages}=providerMessages(conv,user);
      for await(const chunk of streamModel(model,system,messages,controller.signal)){
        if(chunk.usage) usage=chunk.usage;
        if(chunk.text){ if(!full) send("model",{model:model.id,name:model.name}); full+=chunk.text; send("token",{text:chunk.text}); }
      }
      if(full.trim()){ used=model; modelHealth.set(model.id,{status:"healthy",at:nowIso()}); break; }
      throw new Error("Empty response");
    }catch(e){
      lastError=e;
      if(controller.signal.aborted) break;
      if(full) break;
      modelHealth.set(model.id,{status:"degraded",at:nowIso(),cooldownUntil:Date.now()+120000});
      console.warn("Provider failed",model.provider,model.id,String(e.message||e).slice(0,180));
    }
  }
  clearTimeout(timeout);
  if(full.trim()){
    const message={id:id(),role:"assistant",content:full,model:used?.id||requested.id,usage,created:now()};
    conv.messages.push(message); conv.updated=now(); saveDb();
    send("done",{message,conversation:convSummary(conv),usage});
  } else if(!controller.signal.aborted){
    send("error",{error:"All available models are busy or unavailable right now. Free limits reset with time. Try Auto again shortly.",detail:String(lastError?.message||"").slice(0,180)});
  }
  res.end();
});
function sanitizeAttachments(value){
  if(!Array.isArray(value)) return [];
  return value.slice(0,4).map(a=>({
    name:cleanText(a?.name,120)||"attachment",
    type:cleanText(a?.type,80),
    size:Math.min(Number(a?.size)||0,10*1024*1024),
    text:cleanText(a?.text,30000),
    dataUrl:typeof a?.dataUrl==="string"&&a.dataUrl.startsWith("data:image/")&&a.dataUrl.length<3_000_000?a.dataUrl:"",
  })).filter(a=>a.text||a.dataUrl);
}
app.use("/api",(req,res)=>res.status(404).json({error:"API route not found"}));
app.get("*",(req,res)=>res.sendFile(path.join(__dirname,"index.html")));
app.use((err,req,res,next)=>res.status(err.status||500).json({error:err.type==="entity.too.large"?"Attachment is too large.":"Something went wrong."}));

if(require.main===module){
  app.listen(PORT,()=>console.log(`Oakawol AI listening on ${PORT}; free no key models: ${freeModels.length}; optional key providers: ${Object.entries(KEYS).filter(([,v])=>v).map(([k])=>k).join(", ")||"none"}`));
}
module.exports={app,allModels,extractMemories,parseKiloCatalog,parseLlm7Catalog,parseOvhCatalog,parsePollinationsCatalog,fallbackChain};
