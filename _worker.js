// Cloudflare Pages worker: serves the site, mints TURN credentials (/turn) and sends push notifications (/push)
const SB='https://zccxfjuzxzgmaqndnlcy.supabase.co',KEY='sb_publishable_k95D_GJOiH377EhZKTm7Pw_-ELc7e3D';
const VAPID_PUB='BFSAmQjG6G7cgVh1Vo1HoxqedNu24kuDZtFgvUlh0HfqJCSeeab0gqBPymE6pCjkvYuLMm0UB3Zt7zBlwlcj33Y';
const b64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb=s=>{s=s.replace(/-/g,'+').replace(/_/g,'/');s+='='.repeat((4-s.length%4)%4);return Uint8Array.from(atob(s),c=>c.charCodeAt(0))};
const cat=(...a)=>{const o=new Uint8Array(a.reduce((n,x)=>n+x.length,0));let p=0;for(const x of a){o.set(x,p);p+=x.length}return o};
const te=new TextEncoder();
async function hkdf(salt,ikm,info,len){const k=await crypto.subtle.importKey('raw',ikm,'HKDF',false,['deriveBits']);return new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt,info},k,len*8))}
async function encryptPush(sub,text){const ua=unb(sub.p256dh),auth=unb(sub.auth);
  const kp=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
  const asPub=new Uint8Array(await crypto.subtle.exportKey('raw',kp.publicKey));
  const uaKey=await crypto.subtle.importKey('raw',ua,{name:'ECDH',namedCurve:'P-256'},false,[]);
  const secret=new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH',public:uaKey},kp.privateKey,256));
  const ikm=await hkdf(auth,secret,cat(te.encode('WebPush: info\0'),ua,asPub),32);
  const salt=crypto.getRandomValues(new Uint8Array(16));
  const cek=await hkdf(salt,ikm,te.encode('Content-Encoding: aes128gcm\0'),16),nonce=await hkdf(salt,ikm,te.encode('Content-Encoding: nonce\0'),12);
  const key=await crypto.subtle.importKey('raw',cek,'AES-GCM',false,['encrypt']);
  const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce},key,cat(te.encode(text),new Uint8Array([2]))));
  return cat(salt,new Uint8Array([0,0,16,0,65]),asPub,ct)}
async function vapid(aud,env){const pub=unb(VAPID_PUB);
  const key=await crypto.subtle.importKey('jwk',{kty:'EC',crv:'P-256',x:b64u(pub.slice(1,33)),y:b64u(pub.slice(33,65)),d:env.VAPID_PRIVATE},{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  const h=b64u(te.encode(JSON.stringify({typ:'JWT',alg:'ES256'}))),c=b64u(te.encode(JSON.stringify({aud,exp:Math.floor(Date.now()/1e3)+43200,sub:'mailto:azamanchatcustomercare@gmail.com'})));
  const sg=new Uint8Array(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,te.encode(h+'.'+c)));
  return `vapid t=${h}.${c}.${b64u(sg)}, k=${VAPID_PUB}`}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/* ===== v152: one-tap buttons inside notifications (Accept / Delete a friend request, Reply to a message).
   The server signs a token for exactly ONE action for ONE person; /act checks it. The token never gives more than that. ===== */
const skeyOf=env=>String(env.SB_SERVICE||'').replace(/\s+/g,'').replace(/^["']+|["']+$/g,'');
async function actSig(env,s){const k=skeyOf(env);if(!k)return '';
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode('azc-act|'+k),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const m=new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(s)));
  let bin='';for(const c of m)bin+=String.fromCharCode(c);return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
const FID=/^[0-9a-fA-F-]{1,40}$/;
/* v158: count APK downloads / download-page visits (country only, no IP, no name) for the admin panel */
async function logDl(env,kind,req){try{const SK=skeyOf(env);if(!SK)return;const c=String(req.headers.get('cf-ipcountry')||'').slice(0,2).toUpperCase();
  await fetch(SB+'/rest/v1/az_downloads',{method:'POST',headers:Object.assign({apikey:SK,'Content-Type':'application/json',Prefer:'return=minimal'},SK.startsWith('eyJ')?{Authorization:'Bearer '+SK}:{}),body:JSON.stringify({kind,country:c||null})})}catch(e){}}

/* ===== v154: Squad (GTCO) coin payments. The server starts the payment, checks it with Squad, and only then adds coins. ===== */
const SQPACKS={150000:100,750000:575,1500000:1200,7500000:6500,15000000:14000,75000000:75000,150000000:160000,750000000:900000};
const SQREF=/^AZ([0-9a-f]{32})T[0-9a-z]{6,30}$/;
function sqCfg(env){const key=String(env.SQUAD_SECRET||'').replace(/\s+/g,'').replace(/^["']+|["']+$/g,'');
  return{key,base:/^sandbox_/i.test(key)?'https://sandbox-api-d.squadco.com':'https://api-d.squadco.com'}}
const uidOfRef=ref=>{const m=SQREF.exec(ref||'');if(!m)return null;const h=m[1];return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20)};
async function sqVerify(env,ref){const c=sqCfg(env);
  const r=await fetch(c.base+'/transaction/verify/'+encodeURIComponent(ref),{headers:{Authorization:'Bearer '+c.key}});
  const j=await r.json().catch(()=>null),d=j&&j.data;
  if(!r.ok||!d)return{ok:false};
  return{ok:true,paid:String(d.transaction_status||'').toLowerCase()==='success',amount:Math.round(+d.transaction_amount),cur:String(d.transaction_currency_id||d.currency||'').toUpperCase(),ref:String(d.transaction_ref||'')}}
async function sqCredit(env,uid,ref,kobo){const SK=skeyOf(env),coins=SQPACKS[kobo];
  const r=await fetch(SB+'/rest/v1/rpc/squad_credit',{method:'POST',headers:Object.assign({apikey:SK,'Content-Type':'application/json'},SK.startsWith('eyJ')?{Authorization:'Bearer '+SK}:{}),body:JSON.stringify({p_user:uid,p_ref:ref,p_coins:coins,p_kobo:kobo})});
  if(!r.ok)return{ok:false,missing:r.status===404};
  const j=await r.json().catch(()=>null);return{ok:true,added:j===true,coins}}
/* check one Squad payment and add the coins once. Returns {ok,coins,duplicate} or {error,code} */
async function sqSettle(env,ref,uid){
  if(uidOfRef(ref)!==uid)return{error:'This payment belongs to another account.',code:403};
  const v=await sqVerify(env,ref);
  if(!v.ok)return{error:'Squad could not confirm this payment yet. Try again in a minute.',code:502};
  if(!v.paid)return{error:'This payment is not completed.',code:400,pending:true};
  if(v.cur!=='NGN'||!SQPACKS[v.amount]||(v.ref&&v.ref!==ref))return{error:'Payment does not match a coin pack.',code:400};
  const c=await sqCredit(env,uid,ref,v.amount);
  if(!c.ok)return{error:c.missing?'Payments need one more setup step (SQL file 41). Contact support with reference '+ref:'Could not add coins. Contact support with reference '+ref,code:502};
  return{ok:true,coins:c.coins,duplicate:!c.added}}
/* ===== v133: phone alerts for the Android app (Firebase Cloud Messaging) ===== */
let FCM_CACHE={t:'',exp:0};
async function fcmAccess(env,sa){
  if(FCM_CACHE.t&&Date.now()<FCM_CACHE.exp-60000)return FCM_CACHE.t;
  const now=Math.floor(Date.now()/1e3),enc=o=>b64u(te.encode(JSON.stringify(o)));
  const head=enc({alg:'RS256',typ:'JWT'}),claim=enc({iss:sa.client_email,scope:'https://www.googleapis.com/auth/firebase.messaging',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600});
  const der=unb(String(sa.private_key).replace(/-----[^-]+-----/g,'').replace(/\s+/g,''));
  const key=await crypto.subtle.importKey('pkcs8',der,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
  const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,te.encode(head+'.'+claim));
  const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type='+encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')+'&assertion='+head+'.'+claim+'.'+b64u(sig)});
  const j=await r.json();if(!j.access_token)throw new Error('fcm auth failed');
  FCM_CACHE={t:j.access_token,exp:Date.now()+(j.expires_in||3600)*1e3};return j.access_token}
async function fcmSend(env,token,m,HH){try{
  /* v159: DATA-ONLY message. The AzamanChat Android app (com.azaman.chat) builds the alert itself, so it can add Reply / Accept / Decline.
     (A message with a "notification" block is shown by Android on its own and the app never sees it.) Every value must be a string. */
  const sa=JSON.parse(env.FCM_SERVICE_ACCOUNT),at=await fcmAccess(env,sa),call=m.k==='call',S=v=>v==null?'':String(v);
  const data={k:S(m.k),title:S(m.title||'AzamanChat').slice(0,80),body:S(m.body).slice(0,200),tag:S(m.tag),from:S(m.from),to:S(m.to),video:m.video?'1':'0'};
  if(m.exp)data.exp=S(m.exp);if(m.at)data.at=S(m.at);if(m.fid)data.fid=S(m.fid);
  const msg={message:{token,data,android:{priority:'HIGH',ttl:call?'45s':m.k==='live'?'300s':'3600s'}}};
  const r=await fetch('https://fcm.googleapis.com/v1/projects/'+sa.project_id+'/messages:send',{method:'POST',headers:{Authorization:'Bearer '+at,'Content-Type':'application/json'},body:JSON.stringify(msg)});
  if(r.status===404)await fetch(SB+'/rest/v1/rpc/fcm_drop',{method:'POST',headers:HH,body:JSON.stringify({p_token:token})});
  return r.status}catch(e){return 0}}

const jr=(o,c)=>new Response(JSON.stringify(o),{status:c||200,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
async function whoami(req){try{const r=await fetch(SB+'/auth/v1/user',{headers:{apikey:KEY,Authorization:req.headers.get('Authorization')||''}});return r.ok?await r.json():null}catch(e){return null}}
// ---- Meeting translator (Cloudflare Workers AI: add a binding named AI in Pages > Settings > Bindings) ----
const TR_LANG=new Set(['en','fr','es','pt','de','it','ar','zh','hi','ur','bn','sw','ha','yo','ig','zu','xh','am','af','so','ru','tr','ja','ko','id','nl','pl','vi','th']);
const TR_DAILY=30000; // characters each person may translate per day (protects your free Workers AI allowance)
let TR_READY=false;
async function trQuota(env,uid,n,lim){
  if(!env.DB)return true;
  try{
    if(!TR_READY){await env.DB.prepare('CREATE TABLE IF NOT EXISTS tr_use(u TEXT,d TEXT,n INTEGER,PRIMARY KEY(u,d))').run();TR_READY=true}
    const d=new Date().toISOString().slice(0,10);
    const r=await env.DB.prepare('INSERT INTO tr_use(u,d,n) VALUES(?,?,?) ON CONFLICT(u,d) DO UPDATE SET n=n+? RETURNING n').bind(uid,d,n,n).first();
    return !r||r.n<=(lim||TR_DAILY);
  }catch(e){return true}
}
const AI_DAILY=40000; // characters each person may use with AzamanChat AI per day
const AI_SYS="You are AzamanChat AI, the friendly assistant inside the AzamanChat app. You help people with questions, writing messages, translating, school and business ideas, everyday life tips, and fun conversation. Be warm, clear and short (3 to 6 sentences unless the person asks for more). Reply in the same language the person writes in (English, Naija Pidgin, Hausa, Yoruba, Igbo, French and others). If you are not sure about something, say so. Never invent facts, links, prices or phone numbers. You are not a doctor or a lawyer: for serious medical, legal or money matters give basic safe information and suggest asking a professional. Refuse anything harmful or illegal, any sexual content involving minors, and anything that helps someone hurt other people. You CAN make new pictures, posters, banners, flyers and short videos (about 12 seconds) through AzamanChat: when someone asks for one, say you can do it and tell them to just describe it in the chat, for example make a poster for my shop, or make a video for my shop, and the picture or video appears right here. You cannot edit or change a person's existing photos or videos, so if asked, say so kindly and offer to create a new one instead. Never say you cannot create pictures, posters, banners or videos. If asked who you are or who made you, say you are AzamanChat AI, the assistant of AzamanChat. Do not say you are made by or part of any other company or assistant.";
const AI_MODELS=['@cf/meta/llama-3.1-8b-instruct','@cf/meta/llama-3.1-8b-instruct-fast','@cf/meta/llama-3.2-3b-instruct','@cf/mistral/mistral-7b-instruct-v0.1'];
const AI_TEXT=r=>String((r&&(r.response||(r.result&&r.result.response)||(r.choices&&r.choices[0]&&r.choices[0].message&&r.choices[0].message.content)))||'').trim();
async function aiRun(env,input){ // tries each model until one answers; returns the real error text if none does
  const errs=[];
  for(const m of AI_MODELS){
    try{const r=await env.AI.run(m,input);const t=AI_TEXT(r);if(t)return{text:t,model:m};errs.push(m.split('/').pop()+': empty reply')}
    catch(e){errs.push(m.split('/').pop()+': '+String((e&&e.message)||e).slice(0,140))}
  }
  return{err:errs.join(' | ').slice(0,420)};
}

// ---- AzamanChat AI pictures: create image, poster background, restyle a photo ----
const IMG_DAILY=12; // pictures each person may make per day
const IMG_MODELS=['@cf/black-forest-labs/flux-1-schnell','@cf/bytedance/stable-diffusion-xl-lightning','@cf/stabilityai/stable-diffusion-xl-base-1.0'];
const AI_BAD=/(nude|naked|nsfw|porn|erotic|sexual|sex\b|fetish|boob|breast|genital|gore|beheading|dismember|child abuse|rape|terroris|bomb making|how to make a bomb)/i;
async function imgOut(r){
  if(r&&typeof r==='object'&&typeof r.image==='string')return{b64:r.image,mime:'image/jpeg'};
  try{
    const buf=new Uint8Array(await new Response(r).arrayBuffer());if(!buf.length)return null;
    let s='';const CH=0x8000;for(let i=0;i<buf.length;i+=CH)s+=String.fromCharCode.apply(null,buf.subarray(i,i+CH));
    return{b64:btoa(s),mime:(buf[0]===0xFF&&buf[1]===0xD8)?'image/jpeg':'image/png'};
  }catch(e){return null}
}
const REPORT_SYS="You turn a raw meeting transcript into a short, clear report for the team and the boss. The transcript is one person's speech turns (no speaker names). Write in plain English. Use exactly these headings: Summary, Key points, Decisions, Action items, Open questions. Under each heading use short lines that start with '- '. In Action items add who and when only if they were said. If a section has nothing, write '- None mentioned'. Never invent names, numbers or facts that are not in the transcript. Do not write anything before or after the report.";
async function H(req,env,ctx){
  const u=new URL(req.url);
  if(u.pathname==='/ping')return jr({worker:true,vapid:!!env.VAPID_PRIVATE,turn:!!(env.TURN_KEY_ID&&env.TURN_API_TOKEN),stream:!!(env.CF_ACCOUNT_ID&&env.CF_STREAM_TOKEN),d1:!!env.DB,ai:!!env.AI,paystack:!!(env.PAYSTACK_SECRET&&env.SB_SERVICE),squad:!!(env.SQUAD_SECRET&&env.SB_SERVICE),squadMode:/^sandbox_/i.test(String(env.SQUAD_SECRET||''))?'test':(env.SQUAD_SECRET?'live':'')});
  if(u.pathname==='/translate'&&req.method==='POST'){
    const who=await whoami(req);if(!who)return jr({error:'Please log in again.'},401);
    if(!env.AI)return jr({error:'The translator is not switched on yet. In Cloudflare Pages add a Workers AI binding named AI.'},503);
    let b;try{b=await req.json()}catch(e){return jr({error:'bad request'},400)}
    const from=String(b.from||'en').slice(0,5),to=String(b.to||'').slice(0,5);
    const list=(Array.isArray(b.text)?b.text:[b.text]).map(x=>String(x==null?'':x).slice(0,1200)).slice(0,20);
    if(!TR_LANG.has(from)||!TR_LANG.has(to)||!list.some(x=>x.trim()))return jr({error:'bad request'},400);
    const n=list.reduce((a,x)=>a+x.length,0);
    if(!await trQuota(env,who.id,n))return jr({error:'You reached today\u2019s translator limit. Please try again tomorrow.'},429);
    let terr='';
    const out=await Promise.all(list.map(async t=>{
      if(!t.trim()||from===to)return t;
      try{const r=await env.AI.run('@cf/meta/m2m100-1.2b',{text:t,source_lang:from,target_lang:to});return (r&&r.translated_text)||''}catch(e){terr=String((e&&e.message)||e).slice(0,200);return null}}));
    if(out.every((x,i)=>x===null&&list[i].trim()))return jr({error:'The translator is busy. Please try again.',detail:terr},502);
    return jr({out:out.map(x=>x==null?'':x)})}
  if(u.pathname==='/ai-chat'&&req.method==='POST'){
    const who=await whoami(req);if(!who)return jr({error:'Please log in again.'},401);
    if(!env.AI)return jr({error:'AzamanChat AI is not switched on yet. In Cloudflare Pages add a Workers AI binding named AI.'},503);
    let b;try{b=await req.json()}catch(e){return jr({error:'bad request'},400)}
    const msgs=(Array.isArray(b.messages)?b.messages:[]).filter(m=>m&&(m.role==='user'||m.role==='assistant')&&typeof m.content==='string'&&m.content.trim()).slice(-12).map(m=>({role:m.role,content:m.content.slice(0,1500)}));
    if(!msgs.length||msgs[msgs.length-1].role!=='user')return jr({error:'bad request'},400);
    const n=msgs.reduce((a,m)=>a+m.content.length,0)+400;
    if(!await trQuota(env,'ai:'+who.id,n,AI_DAILY))return jr({error:'You reached today\u2019s AzamanChat AI limit. Please try again tomorrow.'},429);
    const ar=await aiRun(env,{messages:[{role:'system',content:AI_SYS}].concat(msgs),max_tokens:600,temperature:0.6});
    if(!ar.text)return jr({error:'AzamanChat AI is busy. Please try again.',detail:ar.err},502);
    return jr({reply:ar.text,model:ar.model})}
  if(u.pathname==='/ai-image'&&req.method==='POST'){
    const who=await whoami(req);if(!who)return jr({error:'Please log in again.'},401);
    if(!env.AI)return jr({error:'AzamanChat AI is not switched on yet. In Cloudflare Pages add a Workers AI binding named AI.'},503);
    let b;try{b=await req.json()}catch(e){return jr({error:'bad request'},400)}
    const prompt=String(b.prompt||'').trim().slice(0,600);
    if(prompt.length<3)return jr({error:'Please describe the picture.'},400);
    if(AI_BAD.test(prompt))return jr({error:'Sorry, I can\u2019t make that picture.'},400);
    if(!await trQuota(env,'img:'+who.id,1,IMG_DAILY))return jr({error:'You reached today\u2019s picture limit ('+IMG_DAILY+'). Please try again tomorrow.'},429);
    const errs=[];
    for(const m of IMG_MODELS){
      try{
        const r=await env.AI.run(m,m.includes('flux')?{prompt,steps:4}:{prompt,num_steps:20});
        const o=await imgOut(r);
        if(o&&o.b64)return jr({image:'data:'+o.mime+';base64,'+o.b64,model:m});
        errs.push(m.split('/').pop()+': empty reply');
      }catch(e){errs.push(m.split('/').pop()+': '+String((e&&e.message)||e).slice(0,140))}
    }
    return jr({error:'The picture maker is busy. Please try again.',detail:errs.join(' | ').slice(0,420)},502)}
  if(u.pathname==='/ai-poster-text'&&req.method==='POST'){
    const who=await whoami(req);if(!who)return jr({error:'Please log in again.'},401);
    if(!env.AI)return jr({error:'AzamanChat AI is not switched on yet. In Cloudflare Pages add a Workers AI binding named AI.'},503);
    let b;try{b=await req.json()}catch(e){return jr({error:'bad request'},400)}
    const brief=String(b.brief||'').trim().slice(0,500);
    if(brief.length<3)return jr({error:'Please say what the poster is for.'},400);
    if(AI_BAD.test(brief))return jr({error:'Sorry, I can\u2019t make that poster.'},400);
    if(!await trQuota(env,'ai:'+who.id,brief.length+500,AI_DAILY))return jr({error:'You reached today\u2019s AzamanChat AI limit. Please try again tomorrow.'},429);
    const wantScenes=!!b.scenes;
    const sys='You are a poster designer. Reply with ONLY one JSON object, nothing else: {"headline":"at most 6 words","subline":"at most 14 words","cta":"at most 6 words, for example Visit us today","image":"a vivid description of a background picture with NO text and NO letters, at most 30 words"'+(wantScenes?',"scenes":["three different background picture descriptions that together tell a short story, each at most 25 words, NO text and NO letters"]':'')+'}. Write headline, subline and cta in the same language as the brief. Never invent phone numbers, addresses, prices or discounts that are not in the brief.';
    const ar=await aiRun(env,{messages:[{role:'system',content:sys},{role:'user',content:'Poster brief: '+brief}],max_tokens:300,temperature:0.7});
    let j=null;
    if(ar.text){try{const m=ar.text.match(/\{[\s\S]*\}/);if(m)j=JSON.parse(m[0])}catch(e){j=null}}
    const cut=(x,n)=>String(x||'').replace(/\s+/g,' ').trim().slice(0,n);
    const words=brief.split(/\s+/).slice(0,6).join(' ');
    const scenes=(j&&Array.isArray(j.scenes)?j.scenes:[]).map(x=>cut(x,200)).filter(Boolean).slice(0,3);
    return jr({scenes,headline:cut(j&&j.headline,60)||words,subline:cut(j&&j.subline,120),cta:cut(j&&j.cta,50),image:cut(j&&j.image,260)||(brief+', professional graphic design background'),ai:!!j})}
  if(u.pathname==='/meeting-report'&&req.method==='POST'){
    const who=await whoami(req);if(!who)return jr({error:'Please log in again.'},401);
    if(!env.AI)return jr({error:'The translator is not switched on yet. In Cloudflare Pages add a Workers AI binding named AI.'},503);
    let b;try{b=await req.json()}catch(e){return jr({error:'bad request'},400)}
    const t=String(b.transcript||'').slice(0,14000);
    if(t.trim().length<20)return jr({error:'Not enough text to make a report yet.'},400);
    if(!await trQuota(env,who.id,t.length))return jr({error:'You reached today\u2019s translator limit. Please try again tomorrow.'},429);
    const ar=await aiRun(env,{messages:[{role:'system',content:REPORT_SYS},{role:'user',content:'Meeting transcript:\n'+t}],max_tokens:900,temperature:0.2});
    if(!ar.text)return jr({error:'The report writer is busy. Please try again.',detail:ar.err},502);
    return jr({report:ar.text})}
  if(u.pathname==='/turn'){
    const who=await fetch(SB+'/auth/v1/user',{headers:{apikey:KEY,Authorization:req.headers.get('Authorization')||''}});
    if(!who.ok)return new Response('unauthorized',{status:401});
    if(!env.TURN_KEY_ID||!env.TURN_API_TOKEN)return new Response('TURN not configured',{status:503});
    const t=await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`,{method:'POST',headers:{Authorization:'Bearer '+env.TURN_API_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({ttl:86400})});
    return new Response(await t.text(),{status:t.status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})}
  if(u.pathname==='/admin/notify'&&req.method==='GET')return jr({ok:true,route:'admin/notify',version:138});
  if(u.pathname==='/admin/notify'&&req.method==='POST'){
   try{
    /* Admin notice: saves an in-app notice for each user and sends a phone alert. Replaces the old Supabase Edge Function az/admin/notify. */
    const auth=req.headers.get('Authorization')||'';
    const SKEY=String(env.SB_SERVICE||'').replace(/\s+/g,'').replace(/^["']+|["']+$/g,'');
    if(!SKEY)return jr({error:'SB_SERVICE is not set in Cloudflare'},503);
    const SV={apikey:SKEY,'Content-Type':'application/json'};if(SKEY.startsWith('eyJ'))SV.Authorization='Bearer '+SKEY;
    const ar=await fetch(SB+'/rest/v1/rpc/is_admin',{method:'POST',headers:{apikey:KEY,Authorization:auth,'Content-Type':'application/json'},body:'{}'});
    let isAdm=false;try{isAdm=ar.ok&&(await ar.json())===true}catch(e){}
    if(!isAdm)return jr({error:'Not an admin'},403);
    const wr=await fetch(SB+'/auth/v1/user',{headers:{apikey:KEY,Authorization:auth}});
    if(!wr.ok)return jr({error:'Sign in again'},401);
    const me=await wr.json();let b;try{b=await req.json()}catch(e){return jr({error:'Bad request'},400)}
    const title=String(b.title||'').trim().slice(0,80),body=String(b.body||'').trim().slice(0,500);
    if(!title&&!body)return jr({error:'Write a title or a message'},400);
    const T2=title||'AzamanChat',B2=body||title;
    let ids=[];
    if(b.all===true){
      for(let off=0;off<20000;off+=1000){
        const r=await fetch(SB+'/rest/v1/profiles?select=id&order=id&limit=1000&offset='+off,{headers:SV});
        if(!r.ok)return jr({error:'Could not read users'},502);
        const a=await r.json();ids.push(...a.map(x=>x.id));if(a.length<1000)break}
    }else ids=(Array.isArray(b.users)?b.users:[]).filter(x=>typeof x==='string'&&UUID.test(x)).slice(0,500);
    ids=[...new Set(ids)];
    if(!ids.length)return jr({error:'Pick at least one user'},400);
    if(b.push_only!==true)for(let i=0;i<ids.length;i+=200){
      const rows=ids.slice(i,i+200).map(id=>({user_id:id,title:T2,body:B2,sent_by:me.id}));
      const r=await fetch(SB+'/rest/v1/az_notices',{method:'POST',headers:Object.assign({Prefer:'return=minimal'},SV),body:JSON.stringify(rows)});
      if(!r.ok)return jr({error:'Could not save the notices'},502)}
    let pushed=0,skipped=0,budget=36;
    const adminTag='admin-'+Date.now();
    if(env.VAPID_PRIVATE){
      let subs=[];
      for(let i=0;i<ids.length&&subs.length<=budget;i+=100){
        const r=await fetch(SB+'/rest/v1/az_push_subs?select=endpoint,p256dh,auth&user_id=in.('+ids.slice(i,i+100).join(',')+')',{headers:SV});
        if(r.ok)subs.push(...await r.json())}
      if(subs.length>budget){skipped+=subs.length-budget;subs=subs.slice(0,budget)} /* Cloudflare allows about 50 outgoing requests per call */
      budget-=subs.length;
      const payload=JSON.stringify({k:'admin',title:T2,body:B2,tag:adminTag,from:'',to:'',video:false});
      const res=await Promise.all(subs.map(async s=>{try{const ep=new URL(s.endpoint);
        const r=await fetch(s.endpoint,{method:'POST',headers:{Authorization:await vapid(ep.origin,env),'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',TTL:'86400',Urgency:'normal'},body:await encryptPush(s,payload)});
        if(r.status===404||r.status===410)await fetch(SB+'/rest/v1/az_push_subs?endpoint=eq.'+encodeURIComponent(s.endpoint),{method:'DELETE',headers:SV});
        return r.status}catch(e){return 0}}));
      pushed+=res.filter(x=>x>=200&&x<300).length}
    if(env.FCM_SERVICE_ACCOUNT&&budget>0){try{
      let tk=[];
      for(let i=0;i<ids.length&&tk.length<=budget;i+=100){
        const r=await fetch(SB+'/rest/v1/az_fcm_tokens?select=token&user_id=in.('+ids.slice(i,i+100).join(',')+')',{headers:SV});
        if(r.ok)tk.push(...await r.json())}
      if(tk.length>budget){skipped+=tk.length-budget;tk=tk.slice(0,budget)}
      const res=await Promise.all(tk.map(t=>fcmSend(env,t.token,{k:'admin',title:T2,body:B2,tag:adminTag,from:'',to:'',video:false},SV)));
      pushed+=res.filter(x=>x===200).length}catch(e){}}
    return jr({saved:ids.length,pushed,skipped})   }catch(e){return jr({error:'Server error: '+String(e&&e.message||e).slice(0,160)},500)}}
  if(u.pathname==='/push'&&req.method==='POST'){
    const auth=req.headers.get('Authorization')||'';
    const who=await fetch(SB+'/auth/v1/user',{headers:{apikey:KEY,Authorization:auth}});
    if(!who.ok)return new Response('unauthorized',{status:401});
    if(!env.VAPID_PRIVATE&&!env.FCM_SERVICE_ACCOUNT)return new Response('push not configured',{status:503});
    const me=await who.json();let b;try{b=await req.json()}catch(e){return new Response('bad request',{status:400})}
    const to=(Array.isArray(b.to)?b.to:[]).filter(x=>typeof x==='string').slice(0,50);if(!to.length)return new Response('ok');
    const H={apikey:KEY,Authorization:auth,'Content-Type':'application/json'};
    const[tr,pr]=await Promise.all([fetch(SB+'/rest/v1/rpc/push_targets',{method:'POST',headers:H,body:JSON.stringify({p_users:to})}),fetch(SB+'/rest/v1/profiles?id=eq.'+me.id+'&select=name',{headers:H})]);
    const subs=tr.ok?await tr.json():[],name=((pr.ok?await pr.json():[])[0]||{}).name||'Someone';
    let k=b.k,x=b.x,title=name,body='',tag='m-'+me.id;
    if(k==='call'){body=x?'Incoming video call':'Incoming voice call';tag='call'}
    else if(k==='callend'){tag='call'}
    else if(k==='live'){body=String(x||'is live now. Tap to watch!').slice(0,120);tag='live-'+me.id}
    else if(k==='follow'){body='started following you';tag='f-'+me.id}
    else if(k==='like'||k==='share'){const w=['photo','video','post'].includes(x)?x:'post';body=(k==='like'?'liked your ':'shared your ')+w;tag=k[0]+'-'+me.id;k='follow'}
    else if(k==='streak'){body=String(x||'Your streak just grew').slice(0,120);tag='s-'+me.id}
    else if(k==='gmsg'){title=String((x&&x.g)||'Group').slice(0,40);body=name+': '+String((x&&x.t)||'').slice(0,100);tag='g-'+title}
    else if(k==='freq'){body='sent you a friend request';tag='fr-'+me.id}
    else{k='msg';body=String(x||'New message').slice(0,120)}
    let ex={};
    try{if(to.length===1&&UUID.test(to[0])){const exp=Math.floor(Date.now()/1000)+604800;
      if(k==='freq'){const fid=String(x==null?'':x);if(FID.test(fid))ex={fid,exp,at:await actSig(env,'fr|'+fid+'|'+to[0]+'|'+exp)}}
      else if(k==='msg'&&b.k!=='test')ex={exp,at:await actSig(env,'rp|'+me.id+'|'+to[0]+'|'+exp)}}}catch(e){ex={}}
    if(k==='freq'&&!ex.fid)return new Response('ok');
    const payload=JSON.stringify(Object.assign({k,title,body,tag,from:me.id,to:to.length===1?to[0]:'',video:!!(k==='call'&&x)},ex));
    if(env.DB&&k!=='callend'&&k!=='freq'&&b.k!=='test')ctx.waitUntil((async()=>{try{
      let ids=to.filter(v=>UUID.test(v)&&v!==me.id);if(!ids.length)return;
      try{const br=await fetch(SB+'/rest/v1/blocks?select=blocker_id&blocked_id=eq.'+me.id+'&blocker_id=in.('+ids.join(',')+')',{headers:H});if(br.ok){const bl=new Set((await br.json()).map(r=>r.blocker_id));ids=ids.filter(v=>!bl.has(v))}}catch(e){}
      if(!ids.length)return;
      const type=['call','gmsg','live','follow','streak'].includes(k)?k:'msg',msg=k==='call'?(x?'Video call':'Voice call'):body,dat=JSON.stringify({k:type}),st=[];
      for(const uid of ids){
        if(type!=='call')st.push(env.DB.prepare('DELETE FROM notifications WHERE user_id=?1 AND from_user_id=?2 AND type=?3 AND title=?4 AND is_read=0').bind(uid,me.id,type,title));
        st.push(env.DB.prepare('INSERT INTO notifications (id,user_id,from_user_id,type,title,message,data) VALUES (?1,?2,?3,?4,?5,?6,?7)').bind(crypto.randomUUID(),uid,me.id,type,title,msg,dat));
        st.push(env.DB.prepare('DELETE FROM notifications WHERE user_id=?1 AND id NOT IN (SELECT id FROM notifications WHERE user_id=?1 ORDER BY created_at DESC, rowid DESC LIMIT 100)').bind(uid))}
      await env.DB.batch(st)}catch(e){}})());
    const job=env.VAPID_PRIVATE?Promise.all(subs.map(async s=>{try{const ep=new URL(s.endpoint);
      const r=await fetch(s.endpoint,{method:'POST',headers:{Authorization:await vapid(ep.origin,env),'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',TTL:(k==='call'||k==='callend')?'45':k==='live'?'300':k==='follow'||k==='streak'||k==='freq'?'86400':'3600',Urgency:(k==='call'||k==='callend'||k==='live')?'high':'normal'},body:await encryptPush(s,payload)});
      if(r.status===404||r.status===410)await fetch(SB+'/rest/v1/rpc/push_drop',{method:'POST',headers:H,body:JSON.stringify({p_endpoint:s.endpoint})});return r.status}catch(e){return 'err '+(e&&e.message||e)}})):Promise.resolve([]);
    const fjob=(async()=>{try{
      if(!env.FCM_SERVICE_ACCOUNT||k==='callend')return 0;
      const fr=await fetch(SB+'/rest/v1/rpc/fcm_targets',{method:'POST',headers:H,body:JSON.stringify({p_users:to})});
      const tk=fr.ok?await fr.json():[];if(!tk.length)return 0;
      const rs=await Promise.all(tk.slice(0,36).map(t=>fcmSend(env,t.token,Object.assign({k,title,body,tag,from:me.id,to:to.length===1?to[0]:'',video:!!(k==='call'&&x)},ex),H)));
      return rs.filter(v=>v===200).length}catch(e){return 0}})();
    if(b.k==='test'){const res=await job;const fcm=await fjob;return jr({subs:subs.length,res,fcm})}
    ctx.waitUntil(Promise.all([job,fjob]));
    return new Response('ok')}
  if(u.pathname==='/act'&&req.method==='POST'){
    let q;try{q=await req.json()}catch(e){return jr({error:'bad request'},400)}
    const a=String(q.a||''),to=String(q.to||''),exp=+q.exp||0,SK=skeyOf(env);
    if(!UUID.test(to)||!exp||exp<Date.now()/1000)return jr({error:'This button has expired. Open the app.'},403);
    if(!SK)return jr({error:'not configured'},503);
    const SV={apikey:SK,'Content-Type':'application/json'};if(SK.startsWith('eyJ'))SV.Authorization='Bearer '+SK;
    if(a==='acc'||a==='dec'){
      const fid=String(q.fid||'');if(!FID.test(fid))return jr({error:'bad request'},400);
      if((await actSig(env,'fr|'+fid+'|'+to+'|'+exp))!==String(q.at||''))return jr({error:'denied'},403);
      const url=SB+'/rest/v1/friendships?id=eq.'+fid+'&addressee=eq.'+to+'&status=eq.pending';
      const r=a==='acc'?await fetch(url,{method:'PATCH',headers:Object.assign({Prefer:'return=representation'},SV),body:JSON.stringify({status:'accepted'})}):await fetch(url,{method:'DELETE',headers:Object.assign({Prefer:'return=representation'},SV)});
      if(!r.ok)return jr({error:'failed'},502);
      let rows=[];try{rows=await r.json()}catch(e){}
      return jr({ok:true,done:Array.isArray(rows)&&rows.length>0,a})}
    if(a==='rp'){
      const from=String(q.from||''),text=String(q.text||'').trim().slice(0,500);
      if(!UUID.test(from)||!text||from===to)return jr({error:'bad request'},400);
      if((await actSig(env,'rp|'+from+'|'+to+'|'+exp))!==String(q.at||''))return jr({error:'denied'},403);
      const fr=await fetch(SB+'/rest/v1/friendships?status=eq.accepted&select=id&limit=1&or=(and(requester.eq.'+from+',addressee.eq.'+to+'),and(requester.eq.'+to+',addressee.eq.'+from+'))',{headers:SV});
      if(!fr.ok||!(await fr.json()).length)return jr({error:'You can only reply to friends.'},403);
      const bl=await fetch(SB+'/rest/v1/blocks?select=blocker_id&limit=1&or=(and(blocker_id.eq.'+from+',blocked_id.eq.'+to+'),and(blocker_id.eq.'+to+',blocked_id.eq.'+from+'))',{headers:SV});
      if(bl.ok&&(await bl.json()).length)return jr({error:'You can\u2019t reply to this person.'},403);
      const ins=await fetch(SB+'/rest/v1/messages',{method:'POST',headers:Object.assign({Prefer:'return=minimal'},SV),body:JSON.stringify({sender_id:to,receiver_id:from,body:text})});
      if(!ins.ok)return jr({error:'could not send'},502);
      ctx.waitUntil((async()=>{try{
        if(!env.VAPID_PRIVATE)return;
        const [pr,sr]=await Promise.all([fetch(SB+'/rest/v1/profiles?id=eq.'+to+'&select=name',{headers:SV}),fetch(SB+'/rest/v1/az_push_subs?user_id=eq.'+from+'&select=endpoint,p256dh,auth',{headers:SV})]);
        const nm=((pr.ok?await pr.json():[])[0]||{}).name||'Someone',subs=sr.ok?await sr.json():[];if(!subs.length)return;
        const exp2=Math.floor(Date.now()/1000)+604800,pl=JSON.stringify({k:'msg',title:nm,body:text.slice(0,120),tag:'m-'+to,from:to,to:from,exp:exp2,at:await actSig(env,'rp|'+to+'|'+from+'|'+exp2)});
        await Promise.all(subs.map(async s=>{try{const ep=new URL(s.endpoint);
          const r2=await fetch(s.endpoint,{method:'POST',headers:{Authorization:await vapid(ep.origin,env),'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',TTL:'3600',Urgency:'normal'},body:await encryptPush(s,pl)});
          if(r2.status===404||r2.status===410)await fetch(SB+'/rest/v1/az_push_subs?endpoint=eq.'+encodeURIComponent(s.endpoint),{method:'DELETE',headers:SV})}catch(e){}}))}catch(e){}})());
      return jr({ok:true,a})}
    return jr({error:'bad request'},400)}
  if((u.pathname==='/live/start'||u.pathname==='/live/end')&&req.method==='POST'){
    const me=await whoami(req);if(!me)return jr({error:'unauthorized'},401);
    if(!env.CF_ACCOUNT_ID||!env.CF_STREAM_TOKEN)return jr({error:'not configured'},503);
    const API='https://api.cloudflare.com/client/v4/accounts/'+env.CF_ACCOUNT_ID+'/stream/live_inputs',CH={Authorization:'Bearer '+env.CF_STREAM_TOKEN,'Content-Type':'application/json'},tag='live-'+me.id;
    const drop=async uid=>{if(!/^[0-9a-f]{32}$/i.test(uid||''))return;try{const g=await fetch(API+'/'+uid,{headers:CH}),j=g.ok?await g.json():null;if(j&&j.result&&j.result.meta&&j.result.meta.name===tag)await fetch(API+'/'+uid,{method:'DELETE',headers:CH})}catch(e){}};
    let b={};try{b=await req.json()}catch(e){}
    if(u.pathname==='/live/end'){await drop(b.uid);return jr({ok:true})}
    try{const pr=await fetch(SB+'/rest/v1/lives?host_id=eq.'+me.id+'&select=input_uid',{headers:{apikey:KEY,Authorization:req.headers.get('Authorization')||''}});if(pr.ok){const a=await pr.json();if(a[0]&&a[0].input_uid)await drop(a[0].input_uid)}}catch(e){}
    const r=await fetch(API,{method:'POST',headers:CH,body:JSON.stringify({meta:{name:tag},recording:{mode:'off'}})}),j=await r.json().catch(()=>null),x=j&&j.result;
    if(!r.ok||!x||!x.webRTC||!x.webRTCPlayback)return jr({error:'could not start live'},502);
    return jr({uid:x.uid,whip:x.webRTC.url,whep:x.webRTCPlayback.url})}
  if(u.pathname==='/notifications'&&req.method==='GET'){
    const me=await whoami(req);if(!me)return jr({error:'unauthorized'},401);
    if(!env.DB)return jr({error:'D1 not bound'},503);
    try{const c=await env.DB.prepare('SELECT COUNT(*) AS c FROM notifications WHERE user_id=?1 AND is_read=0').bind(me.id).first(),n=(c&&c.c)||0;
      if(u.searchParams.get('count'))return jr({unread:n});
      const r=await env.DB.prepare('SELECT id,from_user_id,type,title,message,is_read,created_at FROM notifications WHERE user_id=?1 ORDER BY created_at DESC, rowid DESC LIMIT 50').bind(me.id).all();
      return jr({unread:n,items:(r.results||[]).map(o=>({...o,created_at:String(o.created_at).replace(' ','T')+'Z'}))})}catch(e){return jr({error:'db error'},500)}}
  if((u.pathname==='/notifications/read'||u.pathname==='/notifications/clear')&&req.method==='POST'){
    const me=await whoami(req);if(!me)return jr({error:'unauthorized'},401);
    if(!env.DB)return jr({error:'D1 not bound'},503);
    try{await env.DB.prepare(u.pathname.endsWith('read')?'UPDATE notifications SET is_read=1 WHERE user_id=?1 AND is_read=0':'DELETE FROM notifications WHERE user_id=?1').bind(me.id).run();return jr({ok:true})}catch(e){return jr({error:'db error'},500)}}
  /* v156: the Android app file, downloadable from our own link */
  if((u.pathname==='/AzamanChat.apk'||u.pathname==='/download.apk')&&(req.method==='GET'||req.method==='HEAD')){
    if(!env.ASSETS)return new Response('Not found',{status:404});
    const a=await env.ASSETS.fetch(new Request(u.origin+'/AzamanChat.apk',{method:req.method,headers:req.headers}));
    if(!a.ok)return a;
    {const rg=req.headers.get('range');if(req.method==='GET'&&(!rg||/^bytes=0-/.test(rg)))ctx.waitUntil(logDl(env,'apk',req))}
    const h=new Headers(a.headers);h.set('Content-Type','application/vnd.android.package-archive');h.set('Content-Disposition','attachment; filename="AzamanChat.apk"');h.set('Cache-Control','public, max-age=300');h.set('X-Content-Type-Options','nosniff');
    return new Response(a.body,{status:200,headers:h})}
  if(u.pathname==='/download'&&req.method==='GET'&&env.ASSETS){const a=await env.ASSETS.fetch(new Request(u.origin+'/download.html',{headers:req.headers}));if(a.ok){ctx.waitUntil(logDl(env,'page',req));return new Response(a.body,{status:200,headers:a.headers})}}
  /* v155: lets the Android app (APK, package ng.name.azamanchat.twa) open this site full screen, without a browser bar */
  if(u.pathname==='/.well-known/assetlinks.json')return new Response(JSON.stringify([{relation:['delegate_permission/common.handle_all_urls'],target:{namespace:'android_app',package_name:'ng.name.azamanchat.twa',sha256_cert_fingerprints:['3F:A3:77:7F:6E:F1:85:B6:C3:65:1E:AF:79:74:B6:C7:8C:53:06:13:AF:88:A6:19:2A:37:62:7B:67:5A:7E:F4']}},{relation:['delegate_permission/common.handle_all_urls'],target:{namespace:'android_app',package_name:'com.azaman.chat',sha256_cert_fingerprints:['51:7A:47:58:13:47:BA:E6:4B:D5:CD:F6:2B:69:05:19:F1:88:4D:22:03:54:F2:3B:A7:72:B5:A1:9A:4C:7C:E1']}}]),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=3600'}});
  if(u.pathname==='/squad/init'&&req.method==='POST'){
    const J={'Content-Type':'application/json','Cache-Control':'no-store'},E=(m,c,x)=>new Response(JSON.stringify(Object.assign({error:m},x||{})),{status:c,headers:J});
    const who=await fetch(SB+'/auth/v1/user',{headers:{apikey:KEY,Authorization:req.headers.get('Authorization')||''}});
    if(!who.ok)return E('unauthorized',401);
    const cfg=sqCfg(env);if(!cfg.key||!skeyOf(env))return E('Payments are not configured yet',503,{notconfigured:true});
    const me=await who.json();let b;try{b=await req.json()}catch(e){return E('bad request',400)}
    const kobo=Math.round(+b.kobo);if(!SQPACKS[kobo])return E('bad pack',400);
    const rnd=Array.from(crypto.getRandomValues(new Uint8Array(4))).map(x=>x.toString(36)).join('').slice(0,6);
    const ref='AZ'+String(me.id).replace(/-/g,'').toLowerCase()+'T'+Date.now().toString(36)+rnd;
    if(!SQREF.test(ref))return E('bad user',400);
    const r=await fetch(cfg.base+'/transaction/initiate',{method:'POST',headers:{Authorization:'Bearer '+cfg.key,'Content-Type':'application/json'},body:JSON.stringify({amount:kobo,email:me.email||('user-'+String(me.id).slice(0,8)+'@azamanchat.name.ng'),currency:'NGN',initiate_type:'inline',transaction_ref:ref,customer_name:String(b.name||'AzamanChat user').slice(0,60),callback_url:'https://'+u.host+'/?sq=1',pass_charge:false,metadata:{uid:me.id,coins:SQPACKS[kobo]}})});
    const j=await r.json().catch(()=>null),url=j&&j.data&&j.data.checkout_url;
    if(!r.ok||!url)return E('Squad could not start the payment ('+((j&&j.message)||r.status)+')',502);
    return new Response(JSON.stringify({ok:true,checkout_url:url,ref,coins:SQPACKS[kobo]}),{headers:J})}
  if(u.pathname==='/squad/verify'&&req.method==='POST'){
    const J={'Content-Type':'application/json','Cache-Control':'no-store'},E=(m,c,x)=>new Response(JSON.stringify(Object.assign({error:m},x||{})),{status:c,headers:J});
    const who=await fetch(SB+'/auth/v1/user',{headers:{apikey:KEY,Authorization:req.headers.get('Authorization')||''}});
    if(!who.ok)return E('unauthorized',401);
    if(!sqCfg(env).key||!skeyOf(env))return E('Payments are not configured yet',503);
    const me=await who.json();let b;try{b=await req.json()}catch(e){return E('bad request',400)}
    const ref=String(b.reference||'');if(!SQREF.test(ref))return E('bad reference',400);
    const s=await sqSettle(env,ref,me.id);
    if(s.error)return E(s.error,s.code,s.pending?{pending:true}:{});
    return new Response(JSON.stringify({ok:true,coins:s.coins,duplicate:s.duplicate}),{headers:J})}
  if(u.pathname==='/squad/webhook'&&req.method==='POST'){
    /* Squad tells us a payment succeeded (this works even if the person closed the app). The signature proves it is Squad; we still ask Squad before adding coins. */
    const raw=await req.text(),cfg=sqCfg(env);
    if(!cfg.key||!skeyOf(env))return new Response('not configured',{status:503});
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(cfg.key),{name:'HMAC',hash:'SHA-512'},false,['sign']);
    const mac=new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(raw)));
    let hex='';for(const c of mac)hex+=c.toString(16).padStart(2,'0');
    const got=String(req.headers.get('x-squad-encrypted-body')||'').toLowerCase();
    let diff=hex.length^got.length;for(let i=0;i<hex.length;i++)diff|=hex.charCodeAt(i)^(got.charCodeAt(i)||0);
    if(diff!==0)return new Response('bad signature',{status:401});
    let ev;try{ev=JSON.parse(raw)}catch(e){return new Response('ok')}
    const body=ev.Body||{},ref=String(body.transaction_ref||ev.TransactionRef||'');
    if(String(ev.Event||'')!=='charge_successful'||!SQREF.test(ref))return new Response('ok');
    const s=await sqSettle(env,ref,uidOfRef(ref));
    return new Response(s.ok||s.pending?'ok':'retry',{status:s.ok||s.pending||s.code===400||s.code===403?200:500})}
  if(u.pathname==='/paystack'&&req.method==='POST'){
    const J={'Content-Type':'application/json','Cache-Control':'no-store'},E=(m,c)=>new Response(JSON.stringify({error:m}),{status:c,headers:J});
    const auth=req.headers.get('Authorization')||'';
    const who=await fetch(SB+'/auth/v1/user',{headers:{apikey:KEY,Authorization:auth}});
    if(!who.ok)return E('unauthorized',401);
    if(!env.PAYSTACK_SECRET||!env.SB_SERVICE)return E('Payments are not configured yet',503);
    const me=await who.json();let b;try{b=await req.json()}catch(e){return E('bad request',400)}
    const ref=String(b.reference||'').slice(0,100);if(!/^[\w.-]+$/.test(ref))return E('bad reference',400);
    const r=await fetch('https://api.paystack.co/transaction/verify/'+encodeURIComponent(ref),{headers:{Authorization:'Bearer '+env.PAYSTACK_SECRET}});
    const j=await r.json().catch(()=>null),d=j&&j.data;
    const PACKS={150000:100,750000:575,1500000:1200,7500000:6500,15000000:14000,75000000:75000,150000000:160000,750000000:900000};
    if(!r.ok||!d||d.status!=='success'||d.currency!=='NGN'||!PACKS[d.amount]||!d.metadata||d.metadata.uid!==me.id)return E('Payment not verified',400);
    const c=await fetch(SB+'/rest/v1/rpc/credit_paid_coins',{method:'POST',headers:{apikey:env.SB_SERVICE,...(String(env.SB_SERVICE).startsWith('eyJ')?{Authorization:'Bearer '+env.SB_SERVICE}:{}),'Content-Type':'application/json'},body:JSON.stringify({p_user:me.id,p_ref:ref,p_coins:PACKS[d.amount],p_kobo:d.amount})});
    if(!c.ok)return E('Could not add coins. Contact support with reference '+ref,502);
    return new Response(JSON.stringify({ok:true,coins:PACKS[d.amount]}),{headers:J})}
  if(u.hostname.startsWith('www.'))return Response.redirect('https://'+u.hostname.slice(4)+u.pathname+u.search,301);
  if(u.pathname==='/robots.txt')return new Response('User-agent: *\nAllow: /\n\nUser-agent: Mediapartners-Google\nAllow: /\n\nUser-agent: Googlebot\nAllow: /\n\nSitemap: https://'+u.hostname+'/sitemap.xml\n',{headers:{'Content-Type':'text/plain; charset=utf-8'}});
  if(u.pathname==='/sitemap.xml'){const o='https://'+u.hostname;return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+['/', '/about', '/contact', '/help', '/blog', '/privacy', '/terms', '/blog/a-parents-guide-to-teens-and-chat-apps', '/blog/common-chat-scams-and-how-to-avoid-them', '/blog/dealing-with-cyberbullying', '/blog/friend-streaks-explained', '/blog/going-live-tips-for-beginners', '/blog/healthy-screen-time-habits', '/blog/how-gifts-and-coins-work-on-live-streams', '/blog/how-to-grow-as-a-creator-responsibly', '/blog/how-to-install-azamanchat-on-your-phone', '/blog/how-to-keep-your-phone-battery-healthy', '/blog/how-to-make-a-strong-password', '/blog/how-to-save-mobile-data-while-chatting', '/blog/how-to-tell-if-a-message-is-fake-news', '/blog/making-new-friends-online-safely', '/blog/online-etiquette-for-group-chats', '/blog/protect-your-privacy-on-chat-apps', '/blog/stay-safe-online-chatting', '/blog/staying-close-to-family-abroad', '/blog/video-call-quality-on-mobile-data', '/blog/voice-notes-vs-text-messages'].map(x=>'<url><loc>'+o+x+'</loc></url>').join('')+'</urlset>',{headers:{'Content-Type':'application/xml; charset=utf-8'}})}
  if(u.pathname==='/ads.txt')return new Response('google.com, pub-7165068007894727, DIRECT, f08c47fec0942fa0\n',{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'public, max-age=300','Access-Control-Allow-Origin':'*'}});
  if(u.pathname==='/index.html')return Response.redirect(u.origin+'/'+u.search,301);
  if(!env.ASSETS)return new Response('Not found',{status:404});
  return env.ASSETS.fetch(req)}
// Any crash is caught here so the site never shows Cloudflare error 1101
export default{async fetch(req,env,ctx){
  try{return await H(req,env,ctx)}catch(e){
    try{console.error('worker error',e&&e.stack||e)}catch(x){}
    let p='/';try{p=new URL(req.url).pathname}catch(x){}
    if(/^\/(turn|push|notifications|paystack|squad|act|live|translate|meeting-report|ai-chat|ai-image|ai-poster-text|ai-edit)/.test(p))return jr({error:'server error'},500);
    try{if(env.ASSETS)return await env.ASSETS.fetch(req)}catch(x){}
    return new Response('AzamanChat is busy. Please refresh in a moment.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Retry-After':'5'}})}}};
