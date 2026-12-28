'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const { randomUUID } = require('node:crypto');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 4173);
const MODEL = process.env.OPENAI_MODEL || 'gpt-6.3-astra';

function loadEnv(){
  const p=path.join(ROOT,'.env');
  if(!fs.existsSync(p))return;
  for(const line of fs.readFileSync(p,'utf8').split(/\r?\n/)){
    const m=line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if(m&&!process.env[m[1]])process.env[m[1]]=m[2].replace(/^['"]|['"]$/g,'');
  }
}
loadEnv();
const API_KEY=process.env.OPENAI_API_KEY;
const MODE=API_KEY?'AI':'DEMO';

const agents=[
  {id:'nova',name:'NOVA',role:'مدير الشركة',short:'CEO / ORCHESTRATOR',initial:'N',color:'#c7d39a',status:'idle',task:'متاح لتوزيع المهام',progress:0,completed:0,position:[-6.2,0,1.6]},
  {id:'atlas',name:'ATLAS',role:'باحث ومحلل معلومات',short:'RESEARCH / INSIGHTS',initial:'A',color:'#8eb7c7',status:'idle',task:'في انتظار تكليف',progress:0,completed:0,position:[-2.8,0,-3.1]},
  {id:'orbit',name:'ORBIT',role:'منفّذ ومطوّر حلول',short:'BUILD / EXECUTION',initial:'O',color:'#d4a77d',status:'idle',task:'في انتظار تكليف',progress:0,completed:0,position:[3.1,0,-3.0]},
  {id:'sage',name:'SAGE',role:'مخطط ومراجع جودة',short:'STRATEGY / REVIEW',initial:'S',color:'#b6a2d2',status:'idle',task:'في انتظار تكليف',progress:0,completed:0,position:[-3.7,0,3.2]},
  {id:'muse',name:'MUSE',role:'مبدع ومتخصص حلول',short:'IDEAS / CREATIVE',initial:'M',color:'#d99d8c',status:'idle',task:'في انتظار تكليف',progress:0,completed:0,position:[4.0,0,3.0]}
];
const state={agents,tasks:[],events:[],mode:MODE};
const clients=new Set();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const now=()=>new Date().toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit'});
function log(text){state.events.unshift({text,time:now()});state.events=state.events.slice(0,60);broadcast('update');}
function snapshot(){return JSON.stringify({agents:state.agents,tasks:state.tasks,events:state.events,mode:state.mode});}
function broadcast(type='update'){const msg=`event: ${type}\ndata: ${snapshot()}\n\n`;for(const res of clients){try{res.write(msg)}catch{clients.delete(res)}}}
function send(res,status,data,headers={}){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers});res.end(JSON.stringify(data));}
function readBody(req,limit=1_000_000){return new Promise((resolve,reject)=>{let raw='';req.on('data',chunk=>{raw+=chunk;if(raw.length>limit){reject(new Error('حجم الطلب كبير جدًا'));req.destroy();}});req.on('end',()=>{try{resolve(raw?JSON.parse(raw):{})}catch{reject(new Error('بيانات JSON غير صالحة'))}});req.on('error',reject);});}
function extractText(data){if(typeof data.output_text==='string')return data.output_text;const parts=[];for(const item of data.output||[])for(const c of item.content||[])if(c.type==='output_text'&&c.text)parts.push(c.text);return parts.join('\n').trim();}
async function askModel(instructions,input){
  if(!API_KEY)throw new Error('لم يتم إعداد مفتاح API على السيرفر.');
  const controller=AbortSignal.timeout(120000);
  const response=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{'Authorization':`Bearer ${API_KEY}`,'Content-Type':'application/json'},signal:controller,body:JSON.stringify({model:MODEL,instructions,input})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error?.message||`فشل طلب الذكاء الاصطناعي (${response.status})`);
  const text=extractText(data);if(!text)throw new Error('لم يرجع النموذج نصًا يمكن قراءته.');return text;
}
function tryJSON(text){const s=text.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');try{return JSON.parse(s)}catch{const a=s.indexOf('{'),b=s.lastIndexOf('}');if(a>=0&&b>a){try{return JSON.parse(s.slice(a,b+1))}catch{}}return null}}
const rolePrompts={
  atlas:'أنت ATLAS، باحث ومحلل معلومات في شركة ذكاء اصطناعي عامة. مهمتك جمع المعرفة المتاحة في سياق المستخدم وتنظيمها بدقة. لا تدّعِ أنك بحثت على الإنترنت أو استخدمت مصادر خارجية ما لم تكن أداة البحث متاحة فعلًا. وضّح الافتراضات والحقائق التي تحتاج تحققًا.',
  orbit:'أنت ORBIT، منفّذ ومطوّر حلول في شركة ذكاء اصطناعي عامة. حوّل الجزء المسند إليك إلى نتيجة عملية واضحة: خطوات، مسودة، كود عند الحاجة، أو خطة تنفيذ. لا تدّعِ تشغيل كود أو تعديل ملفات أو نشر شيء إن لم يحدث ذلك فعليًا.',
  sage:'أنت SAGE، مخطط ومراجع جودة. راجع المطلوب، اكشف النواقص والتناقضات، واقترح خطوات قابلة للتنفيذ ومعايير قبول واضحة. لا تخترع حقائق أو نتائج اختبارات لم تنفذ.',
  muse:'أنت MUSE، مبدع ومتخصص حلول. ابتكر بدائل وأفكارًا مناسبة لهدف المستخدم، ثم حوّلها إلى تصور منظم قابل للتنفيذ. تجنب الحشو ووضح ما هو اقتراح لا حقيقة.'
};
function makeDemoPlan(prompt){
  const lower=prompt.toLowerCase();let picks=['atlas','sage','orbit'];
  if(/design|تصميم|فكرة|اسم|شعار|محتوى|كتابة|قصة/.test(lower))picks=['muse','atlas','sage'];
  if(/code|برمج|موقع|تطبيق|لعبة|كود|html|javascript/.test(lower))picks=['atlas','orbit','sage'];
  const titles=['فهم الهدف وتجميع المتطلبات','إعداد تصور وخطة عمل','مراجعة الخطة وتحديد المخرجات'];
  return {summary:'تم تقسيم الطلب إلى مراحل تجريبية لتوضيح طريقة عمل الفريق.',tasks:picks.map((id,i)=>({agentId:id,title:titles[i],instruction:'اعمل على المهمة التالية ضمن طلب المستخدم: '+prompt}))};
}
async function createPlan(prompt){
  if(!API_KEY)return makeDemoPlan(prompt);
  const instructions='أنت NOVA مدير شركة AI عامة. قسّم طلب المستخدم إلى 2 إلى 4 مهام فرعية منطقية. اختر agentId فقط من: atlas, orbit, sage, muse. ارجع JSON صالحًا فقط بالشكل: {"summary":"...","tasks":[{"agentId":"atlas","title":"...","instruction":"..."}]}. لا تخترع إمكانيات أو أدوات غير متصلة. اجعل التعليمات مفصلة بما يكفي ليستطيع الموظف إعداد مخرج نصي مفيد. لا تستخدم nova كمنفذ.';
  const raw=await askModel(instructions,prompt);const plan=tryJSON(raw);
  if(!plan||!Array.isArray(plan.tasks)||!plan.tasks.length)throw new Error('لم يستطع المدير تكوين خطة مهام صالحة. حاول بصياغة أبسط.');
  plan.tasks=plan.tasks.slice(0,4).map(t=>({agentId:['atlas','orbit','sage','muse'].includes(t.agentId)?t.agentId:'sage',title:String(t.title||'مهمة فرعية').slice(0,120),instruction:String(t.instruction||prompt).slice(0,5000)}));
  return plan;
}
function setAgent(id,patch){const a=state.agents.find(x=>x.id===id);if(a)Object.assign(a,patch);broadcast('update');}
async function runAgentTask(task, parentPrompt, isDemo){
  const a=state.agents.find(x=>x.id===task.agentId);if(!a)return '';
  task.status='running';task.progress=5;setAgent(a.id,{status:'busy',task:task.title,progress:5});log(`${a.name} بدأ العمل على: ${task.title}`);
  if(isDemo){
    for(const p of [24,48,73,92]){await sleep(600);task.progress=p;setAgent(a.id,{progress:p});}
    const result=`[محاكاة توضيحية — لم يتم استدعاء نموذج AI]\n\nالمهمة: ${task.title}\n\nفي الوضع التجريبي يعرض المكتب توزيع المهام وحالات الموظفين فقط. عند إضافة مفتاح API إلى السيرفر سيقوم هذا الموظف بإنشاء مخرج ذكي فعلي لهذه المرحلة.\n\nالطلب الأصلي: ${parentPrompt}`;
    task.status='completed';task.progress=100;task.result=result;setAgent(a.id,{status:'idle',task:'اكتملت آخر مهمة',progress:100,completed:a.completed+1});log(`${a.name} أنهى المحاكاة الخاصة بمهمته.`);return result;
  }
  try{
    const result=await askModel(rolePrompts[a.id]||'أنت موظف خبير في شركة AI عامة. قدّم نتيجة واضحة ودقيقة.',`الطلب الأصلي من مدير الشركة:\n${parentPrompt}\n\nمهمتك الفرعية:\n${task.title}\n\nالتعليمات:\n${task.instruction}\n\nاكتب مخرجًا مفيدًا ومنظمًا باللغة العربية. لا تدّعِ تنفيذ أفعال خارج المحادثة.`);
    task.status='completed';task.progress=100;task.result=result;setAgent(a.id,{status:'idle',task:'اكتملت آخر مهمة',progress:100,completed:a.completed+1});log(`${a.name} أنهى مهمته وأرسل النتيجة.`);return result;
  }catch(err){task.status='failed';task.error=err.message;setAgent(a.id,{status:'idle',task:'تعذر إكمال المهمة',progress:0});log(`${a.name} واجه خطأ: ${err.message}`);return `تعذر إكمال ${a.name} للمهمة: ${err.message}`;}
}
async function runTask(task,prompt){
  try{
    state.agents.find(a=>a.id==='nova').status='busy';state.agents.find(a=>a.id==='nova').task='يخطط ويوزع المهام';broadcast('update');log('NOVA استلم المهمة ويجهز خطة العمل.');
    const plan=await createPlan(prompt);task.summary=plan.summary||'خطة عمل من المدير.';task.assignments=plan.tasks;task.title=task.prompt.slice(0,100);task.status='running';
    log(`NOVA قسّم المهمة إلى ${plan.tasks.length} مراحل.`);broadcast('update');
    const results=[];
    for(let i=0;i<plan.tasks.length;i++){const sub=plan.tasks[i];sub.status='queued';sub.progress=0;broadcast('update');const result=await runAgentTask(sub,prompt,!API_KEY);results.push(`## ${state.agents.find(a=>a.id===sub.agentId)?.name||sub.agentId} — ${sub.title}\n\n${result}`);}
    task.result=results.join('\n\n---\n\n');task.status=task.assignments.some(a=>a.status==='failed')?'failed':'completed';task.completedAt=new Date().toISOString();
    setAgent('nova',{status:'idle',task:'متاح لإدارة المهمة التالية',progress:100,completed:state.agents.find(a=>a.id==='nova').completed+(task.status==='completed'?1:0)});
    log(task.status==='completed'?'NOVA جمع مخرجات الفريق وأنهى المهمة.':'NOVA أنهى المهمة مع وجود مرحلة لم تكتمل.');broadcast('update');
  }catch(err){task.status='failed';task.error=err.message;setAgent('nova',{status:'idle',task:'تعذر إعداد الخطة',progress:0});log('تعذر تشغيل المهمة: '+err.message);broadcast('update');}
}
function safePath(urlPath){let decoded;try{decoded=decodeURIComponent(urlPath)}catch{return null;}if(decoded==='/'||decoded==='')decoded='/index.html';const full=path.resolve(ROOT,'.'+decoded);return full.startsWith(ROOT+path.sep)?full:null;}
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon'};
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,`http://${req.headers.host||'localhost'}`);
  if(req.method==='GET'&&url.pathname==='/api/state')return send(res,200,{...state,agents:state.agents,tasks:state.tasks,events:state.events});
  if(req.method==='GET'&&url.pathname==='/api/events'){
    res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache','Connection':'keep-alive','X-Accel-Buffering':'no'});res.write(`event: snapshot\ndata: ${snapshot()}\n\n`);clients.add(res);req.on('close',()=>clients.delete(res));return;
  }
  if(req.method==='POST'&&url.pathname==='/api/tasks'){
    try{const body=await readBody(req);const prompt=String(body.prompt||'').trim();if(!prompt)return send(res,400,{error:'اكتب وصف المهمة.'});if(prompt.length>1200)return send(res,400,{error:'المهمة طويلة جدًا؛ اختصرها إلى 1200 حرف.'});if(state.tasks.filter(t=>['planning','running'].includes(t.status)).length>=2)return send(res,429,{error:'يوجد مشروعان قيد التنفيذ بالفعل. انتظر انتهاء أحدهما.'});
      const task={id:randomUUID(),prompt,title:prompt.slice(0,100),summary:'جارٍ تحليل الطلب…',status:'planning',mode:MODE,assignments:[],createdAt:new Date().toISOString(),result:''};state.tasks.push(task);state.tasks=state.tasks.slice(-40);broadcast('update');runTask(task,prompt);return send(res,202,{id:task.id,status:task.status,mode:MODE});
    }catch(e){return send(res,400,{error:e.message});}
  }
  if(req.method==='POST'&&url.pathname==='/api/chat'){
    try{const body=await readBody(req);const a=state.agents.find(x=>x.id===body.agentId);const message=String(body.message||'').trim();if(!a||!message)return send(res,400,{error:'الموظف أو الرسالة غير صحيحة.'});if(!API_KEY)return send(res,200,{reply:`أنا ${a.name}. وضع العرض التجريبي يوضح الواجهة وتوزيع المهام، لكنه لا يشغّل نموذجًا ذكيًا بعد. فعّل API على السيرفر للمحادثة الحقيقية.`});const reply=await askModel(rolePrompts[a.id]||'أنت موظف في شركة AI عامة.',message);log(`تم إرسال رسالة مباشرة إلى ${a.name}.`);return send(res,200,{reply});}catch(e){return send(res,502,{error:e.message});}
  }
  if(req.method==='GET'){
    const file=safePath(url.pathname);if(!file)return send(res,403,{error:'Forbidden'});
    fs.readFile(file,(err,data)=>{if(err){res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});return res.end('Not found');}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(data);});return;
  }
  send(res,404,{error:'Not found'});
});
server.listen(PORT,'0.0.0.0',()=>{console.log(`AI OFFICE running at http://localhost:${PORT}`);console.log(`Mode: ${MODE}${MODE==='AI'?' ('+MODEL+')':''}`);});
process.on('SIGINT',()=>{for(const c of clients)c.end();server.close(()=>process.exit(0));});
