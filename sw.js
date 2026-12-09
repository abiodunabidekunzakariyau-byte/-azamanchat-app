const SB='https://zccxfjuzxzgmaqndnlcy.supabase.co',KEY='sb_publishable_k95D_GJOiH377EhZKTm7Pw_-ELc7e3D';
self.addEventListener('install',()=>self.skipWaiting());
/* app icon number: kept in the cache so it survives while the app is closed */
const bget=async()=>{try{const r=await(await caches.open('azc43')).match('/__badge');return r?(+await r.text()||0):0}catch(e){return 0}};
const bput=async n=>{try{await(await caches.open('azc43')).put('/__badge',new Response(String(n)))}catch(e){}};
const bshow=async n=>{try{if(n>0&&self.navigator.setAppBadge)await self.navigator.setAppBadge(n);else if(self.navigator.clearAppBadge)await self.navigator.clearAppBadge()}catch(e){}};
self.addEventListener('message',e=>{const d=e.data||{};if(typeof d.badge==='number')e.waitUntil((async()=>{await bput(d.badge);await bshow(d.badge)})())});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!=='azc43').map(x=>caches.delete(x)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.location.origin)||/\/(turn|push|notifications|paystack|ping|live)/.test(e.request.url)||/\.apk(\?|$)/.test(e.request.url))return;
  const u=new URL(e.request.url);
  if(u.pathname.endsWith('/index.html'))return; // the server sends this to "/": let the browser follow it itself
  const st=u.pathname==='/'||/\.(html|png|json)$/.test(u.pathname);
  const clean=r=>r&&r.redirected?new Response(r.body,{status:r.status,statusText:r.statusText,headers:r.headers}):r; // a redirected answer to a page open makes Chrome show ERR_FAILED
  const off=()=>new Response('You are offline. Reconnect and try again.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
  if(st){ // v115: a saved copy younger than 12 hours is used with NO network request (saves Cloudflare); older = fetch a fresh one
    const key=u.pathname==='/'?new Request(self.location.origin+'/'):e.request, ak=new Request(self.location.origin+'/__age'+u.pathname);
    e.respondWith(caches.open('azc43').then(async c=>{
      const hit=await c.match(key);let age=Infinity;
      if(hit){try{const a=await c.match(ak);age=a?Date.now()-(+await a.text()||0):Infinity}catch(x){}}
      if(hit&&age<43200000)return clean(hit);
      return fetch(e.request).then(r=>{if(r&&r.ok&&!r.redirected&&r.type!=='opaqueredirect'){c.put(key,r.clone());c.put(ak,new Response(String(Date.now())))}return clean(r)})
        .catch(async()=>hit||(e.request.mode==='navigate'&&await c.match(new Request(self.location.origin+'/')))||off())}));return}
  e.respondWith(fetch(e.request).then(r=>{if(r&&r.ok&&!r.redirected){const c=r.clone();caches.open('azc43').then(x=>x.put(e.request,c))}return r})
    .catch(async()=>(await caches.match(e.request))||new Response('',{status:504})));
});

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const callNs=async from=>(await self.registration.getNotifications({tag:'call'})).filter(n=>n.data&&n.data.from===from);
/* missed call: shows in the list and adds 1 to the app icon number */
const showMissed=async(from,title,video)=>{const n=(await bget())+1;await bput(n);await bshow(n);
  await self.registration.showNotification('📵 '+(title||'Someone'),{body:'Missed '+(video?'video':'voice')+' call',tag:'missed-'+from,renotify:true,silent:false,timestamp:Date.now(),icon:'icon-192.png',badge:'icon-192.png',vibrate:[200,100,200],data:{from,k:'missed',url:'./?chat='+from}})};
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(_){}
  e.waitUntil((async()=>{
    if(d.k==='callend'){ // caller hung up before you answered = missed call
      const mine=await callNs(d.from);
      if(mine.length){const v=!!(mine[0].data&&mine[0].data.video);mine.forEach(n=>n.close());await showMissed(d.from,d.title,v)}
      return}
    const cl=await clients.matchAll({type:'window',includeUncontrolled:true});
    if(cl.some(c=>c.visibilityState==='visible'&&c.focused!==false)){cl.forEach(c=>{try{c.postMessage({nc:1,k:d.k,from:d.from})}catch(e){}});return} // app is open: it already shows this live
    if(d.k==='msg'||d.k==='gmsg'||d.k==='follow'||d.k==='freq'||d.k==='live'){const n=(await bget())+1;await bput(n);await bshow(n)} // number on the app icon
    const call=d.k==='call',o={body:d.body||'New message',tag:d.tag||'m',renotify:true,silent:false,timestamp:Date.now(),icon:'icon-192.png',badge:'icon-192.png',
      data:{from:d.from,to:d.to||'',k:d.k,video:!!d.video,fid:d.fid||'',at:d.at||'',exp:d.exp||0,url:call?'./?call='+d.from:d.k==='live'?'./#live='+d.from:(d.k==='follow'||d.k==='freq')?'./?user='+d.from:d.k==='admin'?'./':'./?chat='+d.from}};
    if(call){o.requireInteraction=true;o.vibrate=[600,300,600,300,600,300,600];o.actions=[{action:'answer',title:'Answer'},{action:'decline',title:'Decline'}]}
    else o.vibrate=[200,100,200];
    /* v152: buttons inside the alert. Friend request: Accept / Delete. Message: Reply (typed right there) / Ignore. */
    if(d.k==='freq'&&d.fid&&d.at)o.actions=[{action:'accept',title:'\u2705 Accept'},{action:'delete',title:'\uD83D\uDDD1 Delete'}];
    else if(d.k==='msg'&&d.at&&d.to)o.actions=[{action:'reply',type:'text',title:'\u21A9 Reply',placeholder:'Type a reply\u2026'},{action:'ignore',title:'Ignore'}];
    if(d.k==='msg'||d.k==='gmsg'){try{const old=await self.registration.getNotifications({tag:o.tag});if(old.length){const n=old.reduce((a,x)=>Math.max(a,(x.data&&x.data.n)||1),1)+1;o.data.n=n;o.body=n+' new messages'}else o.data.n=1}catch(_){}} // one alert per chat, shows how many new messages (like WhatsApp)
    const ttl=d.title||'AzamanChat';
    await self.registration.showNotification(call?'📞 '+ttl:ttl,o);
    if(call){ // ring again every 6s for ~42s (a web app cannot ring like a phone call); stops when answered/declined/hung up
      for(let i=0;i<7;i++){await sleep(6000);if(!(await callNs(d.from)).length)return;await self.registration.showNotification('📞 '+ttl,o)}
      const left=await callNs(d.from);if(left.length){left.forEach(n=>n.close());await showMissed(d.from,ttl,!!d.video)}}
  })())});
/* v152: run a button on the server (signed one-tap token). Shows a short confirmation, or opens the app if it could not be done. */
const actRun=async(body)=>{try{const r=await fetch('/act',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});let j={};try{j=await r.json()}catch(_){}return{ok:r.ok,done:!!j.done,err:j.error||''}}catch(_){return{ok:false,done:false,err:'offline'}}};
const actNote=async(title,body,tag)=>{try{await self.registration.showNotification(title,{body,tag:'act-'+tag,silent:true,icon:'icon-192.png',badge:'icon-192.png',timestamp:Date.now()});await sleep(3500);(await self.registration.getNotifications({tag:'act-'+tag})).forEach(x=>x.close())}catch(_){}};
const openApp=(d)=>clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{if(l.length){l[0].postMessage({go:d.url});return l[0].focus()}return clients.openWindow(d.url||'./')});
self.addEventListener('notificationclick',e=>{const n=e.notification,d=n.data||{};n.close();
  if((e.action==='accept'||e.action==='delete')&&d.fid&&d.at&&d.to){
    e.waitUntil((async()=>{const who=(n.title||'').replace(/^\W+/,'')||'They',r=await actRun({a:e.action==='accept'?'acc':'dec',fid:d.fid,to:d.to,exp:d.exp,at:d.at});
      if(r.ok&&r.done)await actNote(e.action==='accept'?'\u2705 '+who+' is now your friend':'Request deleted','',d.from);
      else if(r.ok)await actNote('This request was already answered','',d.from);
      else await openApp(d)})());return}
  if(e.action==='reply'){
    const txt=String(e.reply||'').trim();
    if(txt&&d.at&&d.to&&d.from){e.waitUntil((async()=>{const r=await actRun({a:'rp',from:d.from,to:d.to,exp:d.exp,at:d.at,text:txt});
      if(r.ok)await actNote('\u2713 Reply sent','',d.from);else{await actNote('Could not send the reply',r.err||'Open the app to reply','e'+d.from);await openApp(d)}})());return}
    e.waitUntil(openApp(d));return} /* this phone has no reply box in alerts: open the chat instead */
  if(e.action==='ignore')return;
  if(e.action==='decline'&&d.from){ // tell the caller "no" without opening the app
    e.waitUntil((async()=>{
      try{await fetch(SB+'/realtime/v1/api/broadcast',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({messages:[{topic:'call:'+d.from,event:'sig',payload:{from:d.to||'',t:'end'},private:false}]})})}catch(_){}})());return}
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{
    if(l.length){l[0].postMessage({go:d.url});return l[0].focus()}
    return clients.openWindow(d.url||'./')}))});

const VAPID_PUB='BFSAmQjG6G7cgVh1Vo1HoxqedNu24kuDZtFgvUlh0HfqJCSeeab0gqBPymE6pCjkvYuLMm0UB3Zt7zBlwlcj33Y';
const u8=b=>{const r=atob((b+'='.repeat((4-b.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(r,c=>c.charCodeAt(0))};
self.addEventListener('pushsubscriptionchange',e=>{e.waitUntil((async()=>{
  try{await self.registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:(e.oldSubscription&&e.oldSubscription.options&&e.oldSubscription.options.applicationServerKey)||u8(VAPID_PUB)})}catch(_){}
  (await clients.matchAll({includeUncontrolled:true})).forEach(c=>c.postMessage({resub:1}))})())});
