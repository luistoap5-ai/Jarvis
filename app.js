const $=s=>document.querySelector(s);
const URLS={openai:'https://api.openai.com/v1',anthropic:'https://api.anthropic.com/v1',groq:'https://api.groq.com/openai/v1',gemini:'https://generativelanguage.googleapis.com/v1beta/openai'};
let db,data={projects:[],tasks:[],memory:[],expenses:[],activity:[],chat:[]};
let cfg={provider:'groq',key:'',model:'',speak:true};

const open=()=>new Promise((ok,no)=>{const r=indexedDB.open('jarvis',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const get=k=>new Promise((ok,no)=>{const r=db.transaction('kv').objectStore('kv').get(k);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const put=(k,v)=>new Promise((ok,no)=>{const t=db.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=ok;t.onerror=()=>no(t.error)});
async function save(){try{await put('data',data);await put('cfg',cfg)}catch(e){alert('No se ha podido guardar: '+e.message)}render()}

const S={idle:'En espera',listening:'Escuchando',thinking:'Procesando',speaking:'Respondiendo'};
function state(s){document.body.dataset.s=s;$('#state').textContent=S[s]}
function el(tag,text,fn){const e=document.createElement(tag);e.textContent=text;if(fn)e.onclick=fn;return e}
function note(t){data.activity.unshift(new Date().toLocaleString('es')+' · '+t);data.activity.length=Math.min(data.activity.length,50)}
function bubble(text,me){const p=el('p',text);if(me)p.className='me';$('#log').append(p);p.scrollIntoView();return p}
let talk=0;
function chunks(t){const out=[];for(const p of t.replace(/https?:\S+/g,'').replace(/[*_#▸«»]/g,'').match(/[^.!?;\n]+[.!?;]*/g)||[]){const last=out[out.length-1];if(last&&(last+p).length<170)out[out.length-1]=last+p;else if(p.trim())out.push(...(p.match(/.{1,170}(?:\s|$)|.{1,170}/g)||[]))}return out}
function voice(text){const y=window.speechSynthesis;if(!cfg.speak||!y)return state('idle');
 const id=++talk,parts=chunks(text),busy=y.speaking||y.pending;if(busy)y.cancel();
 const next=i=>{if(id!==talk)return;if(i>=parts.length){state('idle');if(convo&&!wake)listen();return}const u=new SpeechSynthesisUtterance(parts[i].trim()),v=pickVoice();if(v){u.voice=v;u.lang=v.lang}else u.lang='es-ES';u.rate=cfg.rate||1;u.pitch=1;u.onend=()=>next(i+1);u.onerror=()=>{if(id===talk)state('idle')};window.utter=u;state('speaking');y.speak(u)};
 setTimeout(()=>next(0),busy?250:0)}
function say(text){const p=bubble(text);data.chat.push({role:'assistant',content:text});
 voice(text);return p}

const esVoices=()=>window.speechSynthesis?speechSynthesis.getVoices().filter(v=>v.lang.startsWith('es')):[];
const pickVoice=()=>{const v=esVoices(),score=x=>(/natural|neural|premium|enhanced|mejorad/i.test(x.name)?8:0)+(/[áa]lvaro|jorge|diego|pablo|enrique/i.test(x.name)?4:0)+(x.lang==='es-ES'?2:0)+(x.localService?1:0);return v.find(x=>x.name===cfg.voice)||[...v].sort((a,b)=>score(b)-score(a))[0]||null};
function voiceList(){$('#voice').replaceChildren(new Option('Automática',''),...esVoices().map(v=>new Option(v.name,v.name)));$('#voice').value=cfg.voice||''}
function add(type,item){data[type].unshift({id:Date.now()+Math.random(),...item});note('Añadido en '+{tasks:'tareas',memory:'memoria',expenses:'gastos'}[type]+': '+item.text)}
function list(type,label){const ul=$('#'+type);ul.replaceChildren();const q=type==='tasks'?$('#filter').value.toLowerCase():'';
 data[type].filter(x=>(x.text+' '+(x.project||'')).toLowerCase().includes(q)).forEach(x=>{const li=el('li','');if(x.done)li.className='done';
  li.append(el('span',label(x)));const box=el('div','');
  if(type==='tasks')box.append(el('button',x.done?'Reabrir':'Hecha',()=>{x.done=!x.done;save()}));
  if(type==='tasks'&&x.date)box.append(el('button','Avisar',()=>calendar(x)));
  box.append(el('button','Editar',()=>{const t=prompt('Texto',x.text);if(!t||!t.trim())return;x.text=t.trim();
   if(type==='tasks'){const p=prompt('Proyecto (vacío si no tiene)',x.project||'');if(p!==null)x.project=p.trim();const d=prompt('Fecha AAAA-MM-DD (vacío si no tiene)',x.date||'');if(d!==null&&/^(\d{4}-\d\d-\d\d)?$/.test(d))x.date=d}
   if(type==='expenses'){const a=parseFloat((prompt('Importe en €',x.amount)||'').replace(',','.'));if(a>=0)x.amount=a}
   save()}),
   el('button','Borrar',()=>{if(confirm('¿Borrar «'+x.text+'»?')){data[type]=data[type].filter(y=>y!==x);note('Borrado: '+x.text);save()}}));
  li.append(box);ul.append(li)})}
const today=()=>new Date().toLocaleDateString('sv');
const month=()=>data.expenses.filter(x=>x.date.slice(0,7)===today().slice(0,7)).reduce((a,x)=>a+x.amount,0);
function render(){
 list('tasks',x=>x.text+(x.project?' ['+x.project+']':'')+(x.date?' · '+x.date:''));
 list('memory',x=>x.text);list('expenses',x=>x.amount.toFixed(2)+' € · '+x.text+' · '+x.date);
 const p=data.tasks.filter(t=>!t.done),late=p.filter(t=>t.date&&t.date<=today()).length;
 $('#summary').textContent=p.length+' tareas pendientes'+(late?', '+late+' para hoy o atrasadas':'')+'.';
 $('#hPend').textContent=p.length;$('#hMem').textContent=data.memory.length;panels();
 $('#next').replaceChildren(...[...p].sort((a,b)=>(a.date||'9').localeCompare(b.date||'9')).slice(0,4).map(t=>{const li=el('li','');li.append(el('span',t.text),el('small',t.date||'sin fecha'));return li}));
 $('#total').textContent='Total de este mes: '+month().toFixed(2)+' €';
 $('#activity').replaceChildren(...data.activity.map(a=>el('li',a)))}

function when(t){
 const days=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
 const re=/(^|\s)(?<!\b(?:la|esta|una|cada) )(pasado mañana|mañana|hoy|el (?:lunes|martes|miércoles|jueves|viernes|sábado|domingo))(?=$|[\s,.])/i,m=t.match(re);
 if(!m)return{text:t,date:''};
 const w=m[2].toLowerCase(),d=new Date();
 let n=w==='hoy'?0:w==='mañana'?1:w==='pasado mañana'?2:(days.indexOf(w.slice(3))-d.getDay()+7)%7||7;
 d.setDate(d.getDate()+n);
 return{text:t.replace(re,' ').replace(/\s+/g,' ').replace(/^[\s,]*(que )?/i,'').trim()||t,date:d.toLocaleDateString('sv')}}
function calendar(x){
 const esc=v=>v.replace(/[\\;,]/g,'\\$&').replace(/\r?\n/g,' ');
 const ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//jarvis//ES','BEGIN:VEVENT','UID:'+x.id+'@jarvis','DTSTAMP:'+new Date().toISOString().replace(/[-:]|\.\d+/g,''),'DTSTART;VALUE=DATE:'+x.date.replace(/-/g,''),'SUMMARY:'+esc(x.text),'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+esc(x.text),'TRIGGER:PT9H','END:VALARM','END:VEVENT','END:VCALENDAR'].join('\r\n');
 const a=el('a','');a.href=URL.createObjectURL(new Blob([ics],{type:'text/calendar'}));a.download='tarea.ics';a.click()}
const key=n=>n.trim().toLowerCase();
function project(name,extra={}){let p=data.projects.find(x=>key(x.name)===key(name));if(!p){p={name:name.trim(),goal:'',date:'',...extra};data.projects.push(p);note('Proyecto creado: '+p.name)}return p}
function panels(){
 data.tasks.forEach(t=>{if(t.project&&t.project.trim())project(t.project)});
 const stat=p=>{const all=data.tasks.filter(t=>t.project&&key(t.project)===key(p.name)),done=all.filter(t=>t.done).length;return{open:all.filter(t=>!t.done),n:all.length,pct:all.length?Math.round(done/all.length*100):0}};
 const bar=v=>{const b=el('progress','');b.max=100;b.value=v;return b};
 $('#cards').replaceChildren(...data.projects.map(p=>{const x=stat(p),c=el('div','');c.className='pn';
  c.append(el('h3',p.name+' / '+x.pct+'%'),el('p',(p.goal||'Sin objetivo definido')+(p.date?' · límite '+p.date:'')),bar(x.pct));
  const ul=el('ul','');x.open.forEach(t=>{const li=el('li','');li.append(el('span',t.text),el('button','Hecha',()=>{t.done=true;note('Completada: '+t.text);save()}));ul.append(li)});
  const f=el('form',''),inp=el('input','');inp.placeholder='Siguiente paso';inp.required=true;f.append(inp,el('button','Añadir paso'));
  f.onsubmit=e=>{e.preventDefault();add('tasks',{text:inp.value,project:p.name});save()};
  const notes=el('textarea','');notes.value=p.notes||'';notes.placeholder='Notas del proyecto';notes.onchange=()=>{p.notes=notes.value;save()};
  c.append(ul,f,notes,el('button','Planificar con IA',()=>{document.querySelector('[data-v=mando]').click();handle('Planifica el proyecto «'+p.name+'»: crea en ese proyecto entre 4 y 6 pasos concretos que no estén ya, en orden.')}),el('button','Enfocar 25 min',()=>{document.querySelector('[data-v=mando]').click();timer(25,p.name)}),el('button','Eliminar proyecto',()=>{if(confirm('¿Eliminar «'+p.name+'»? Sus tareas se conservan sin proyecto.')){data.tasks.forEach(t=>{if(t.project&&key(t.project)===key(p.name))t.project=''});data.projects=data.projects.filter(y=>y!==p);save()}}));return c}));
 if(!data.projects.length)$('#cards').append(el('p','Cree su primer proyecto y añada el siguiente paso.'));
 $('#proj').replaceChildren(...data.projects.slice(0,6).map(p=>{const li=el('li',''),x=stat(p);li.append(el('span',p.name),bar(x.pct));return li}));
 const d=data.tasks.filter(t=>t.done).length,pct=data.tasks.length?Math.round(d/data.tasks.length*100):0;
 $('#gauge').style.setProperty('--p',pct);$('#gauge').textContent=pct+'%';$('#hProj').textContent=data.projects.length;
 $('#ops').replaceChildren(...data.activity.slice(0,4).map(a=>el('li',a.split(' · ').slice(1).join(' · '))))}
function local(t){let m;
 if(m=t.match(/^(?:(?:crea|nuevo)\s+)?(?:un\s+)?proyecto[:,]?\s+(.+?)[.\s]*$/i)){project(m[1]);return 'Proyecto «'+m[1]+'» abierto. ¿Cuál es el primer paso?'}
 if(m=t.match(/^tarea\s+(.+?)\s+en (?:el )?proyecto\s+(.+?)[.\s]*$/i)){const p=project(m[2]);add('tasks',{...when(m[1]),project:p.name});return 'Añadido a «'+p.name+'».'}t=t.replace(/^[¿¡\s]+|[?!.\s]+$/g,'').replace(/^(?:oye\s+)?jarvis[,:]?\s*/i,'').replace(/^(?:apunta|añade|anota)\s+(?:un\s+)?gasto(?:\s+de)?/i,'gasto').replace(/^(?:apunta|anota|añade)\s+(?:una\s+)?tarea/i,'tarea');
 if(/^(hola|buenas|buenos días|buenas tardes|buenas noches)/i.test(t))return 'A su servicio, señor. Diga «ayuda» para ver lo que puedo hacer sin conexión a una IA.';
 if(/^(qué )?hora( es)?$/i.test(t))return 'Son las '+new Date().toLocaleTimeString('es',{hour:'2-digit',minute:'2-digit'})+'.';
 if(/^(qué )?(día|fecha)( es)?( hoy)?$/i.test(t))return 'Hoy es '+new Date().toLocaleDateString('es',{weekday:'long',day:'numeric',month:'long'})+'.';
 if(/^(cuánto )?(he gastado|llevo gastado)( este mes)?$/i.test(t))return 'Este mes lleva '+month().toFixed(2)+' €.';
 if(/^(ayuda|qué puedes hacer)/i.test(t))return 'Sin clave: tarea…, recuerda que…, gasto 5 en…, busca…, qué tengo pendiente, cuánto he gastado, qué hora es. Para conversar libremente, conecte una IA en Ajustes.';
 if(m=t.match(/^(?:tarea|añade (?:la )?tarea|recuérdame(?: que)?)[:,]?\s+(.+)/i)){const k=when(m[1]);add('tasks',k);return 'Anotado, señor: '+k.text+(k.date?' para el '+k.date:'')+'. No envío avisos.'}
 if(m=t.match(/^recuerda(?: que)?[:,]?\s+(.+)/i)){add('memory',{text:m[1]});return 'Guardado en mi memoria.'}
 if(m=t.match(/^(?:gasto|he gastado)\s+(\d+(?:[.,]\d+)?)\s*(?:€|euros?)?\s*(?:en\s+)?(.*)/i)){add('expenses',{amount:+m[1].replace(',','.'),text:m[2]||'Varios',date:today()});return 'Gasto registrado. Este mes van '+month().toFixed(2)+' €.'}
 if(/pendiente/i.test(t)&&t.length<50){const p=data.tasks.filter(x=>!x.done);return p.length?'Tiene pendiente: '+p.map(x=>x.text).join('; ')+'.':'No hay nada pendiente. Sospechosamente eficiente.'}}

async function api(path,body){const c=new AbortController();setTimeout(()=>c.abort(),30000);let r;
 try{r=await fetch(URLS[cfg.provider]+path,{signal:c.signal,method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(cfg.provider==='anthropic'?{'x-api-key':cfg.key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'}:{Authorization:'Bearer '+cfg.key})},body:body&&JSON.stringify(body)})}catch{throw Error('No hay conexión con el servicio o ha tardado demasiado.')}
 if(!r.ok){let d='';try{const j=await r.json();d=(j.error||j[0]?.error)?.message||''}catch{}
  const why={400:'Petición rechazada (revise la clave, el modelo o el saldo).',401:'La clave no es válida o es de otro servicio.',403:'Su cuenta no tiene permiso.',404:'Ese modelo no está disponible: elija otro.',429:'Sin saldo o límite de uso alcanzado.'}[r.status]||'El servicio ha fallado.';
  throw Error(why+' (error '+r.status+(d?': '+d.slice(0,200):'')+')')}
 return r.json()}

let convo=false;
function timer(min,label){const end=Date.now()+min*60000,id=setInterval(()=>{const r=Math.max(0,end-Date.now());$('#focus').textContent=label+' · '+Math.floor(r/60000)+':'+String(Math.floor(r/1000)%60).padStart(2,'0');if(!r){clearInterval(id);$('#focus').textContent='';say('Señor, ha terminado: '+label+'.')}},1000)}
function run(kind,[a='',b='',c='']){
 if(kind==='TAREA'&&a){const p=b?project(b).name:'';add('tasks',{text:a,project:p,date:/^\d{4}-\d\d-\d\d$/.test(c)?c:''});return 'Tarea: '+a}
 if(kind==='PROYECTO'&&a){const p=project(a);if(b)p.goal=b;return 'Proyecto: '+p.name}
 if(kind==='HECHA'){const t=data.tasks.find(x=>!x.done&&key(x.text)===key(a));if(t){t.done=true;note('Completada: '+t.text);return 'Completada: '+t.text}return 'No encontré la tarea «'+a+'»'}
 if(kind==='RECORDAR'&&a){add('memory',{text:a});return 'Recordado: '+a}
 if(kind==='TEMPORIZADOR'&&+a>0){timer(+a,b||'Temporizador');return 'Temporizador de '+a+' min'}
 if(kind==='ABRIR'&&SITES[a.toLowerCase()]){web(SITES[a.toLowerCase()][0],a);return 'Web: '+a}}
async function think(){
 const system='Eres JARVIS, el asistente personal del usuario, centrado en sacar adelante sus proyectos: elegante, preciso, proactivo, con humor seco. Trátale de señor. Responde en español, breve, en frases naturales para leer en voz alta, sin markdown. Termina con el siguiente paso útil cuando tenga sentido. Para actuar, escribe al final una línea por acción, y solo si el usuario lo ha pedido: [[TAREA|texto|proyecto|AAAA-MM-DD]] [[PROYECTO|nombre|objetivo]] [[HECHA|texto exacto de la tarea]] [[RECORDAR|dato]] [[TEMPORIZADOR|minutos|motivo]] [[ABRIR|youtube o gmail o calendario o spotify]]. No puedes borrar nada ni hacer otras acciones. Fecha: '+today()+'\nMemoria: '+JSON.stringify(data.memory.map(x=>x.text))+'\nProyectos: '+JSON.stringify(data.projects)+'\nTareas pendientes: '+JSON.stringify(data.tasks.filter(x=>!x.done).map(x=>[x.text,x.project,x.date]));
 const hist=data.chat.slice(-16);while(hist[0]?.role==='assistant')hist.shift();
 const ant=cfg.provider==='anthropic';
 const r=await api(ant?'/messages':'/chat/completions',ant?{model:cfg.model,max_tokens:1500,system,messages:hist}:{model:cfg.model,messages:[{role:'system',content:system},...hist]});
 const raw=(ant?r.content.map(c=>c.text||'').join(''):r.choices[0].message.content||'').replace(/<think>[\s\S]*?<\/think>/g,'');
 const before=JSON.stringify({t:data.tasks,p:data.projects,m:data.memory});
 const p=say(raw.replace(/\[\[[\s\S]*?\]\]/g,'').trim()||'Hecho, señor.');
 const done=[...raw.matchAll(/\[\[(\w+)\|([^\]]*)\]\]/g)].map(m=>run(m[1],m[2].split('|').map(x=>x.trim()))).filter(Boolean);
 if(done.length){const box=el('div','▸ '+done.join(' · '));box.className='op';
  if(before!==JSON.stringify({t:data.tasks,p:data.projects,m:data.memory}))box.append(el('button','Deshacer',()=>{const o=JSON.parse(before);data.tasks=o.t;data.projects=o.p;data.memory=o.m;box.textContent='Cambios deshechos';save()}));p.append(box)}}

const SITES={youtube:['https://www.youtube.com','https://www.youtube.com/results?search_query='],google:['https://www.google.com','https://www.google.com/search?q='],spotify:['https://open.spotify.com','https://open.spotify.com/search/'],gmail:['https://mail.google.com'],correo:['https://outlook.live.com/mail/'],outlook:['https://outlook.live.com/mail/'],whatsapp:['https://web.whatsapp.com'],calendario:['https://calendar.google.com'],github:['https://github.com'],twitch:['https://www.twitch.tv'],soundcloud:['https://soundcloud.com','https://soundcloud.com/search?q=']};
function web(url,name){const w=window.open(url,'_blank');if(w){w.opener=null;say('Abriendo '+name+', señor.')}else{const a=el('a','Abrir '+name);a.href=url;a.target='_blank';a.rel='noopener';say('Edge ha bloqueado la pestaña. Permita las ventanas emergentes para esta página o pulse el enlace.').append(document.createElement('br'),a)}}
function command(t){t=t.toLowerCase().replace(/^[¿¡\s]+|[?!.\s]+$/g,'').replace(/^(?:oye\s+)?jarvis[,:.]?\s*/,'');let m;
 if(m=t.match(/^(?:busca|pon|reproduce)\s+(.+?)\s+en\s+(youtube|google|spotify|soundcloud)$/)){web(SITES[m[2]][1]+encodeURIComponent(m[1]),m[2]);return true}
 if(m=t.match(/^(?:abre|abrir|ve a|muestra|enséñame)\s+(?:el |la |los |las |mi |mis )?(.+)$/)){const n=m[1],view=document.querySelector('nav button[data-v="'+({inicio:'mando','centro de mando':'mando',recuerdos:'memoria',proyecto:'proyectos'}[n]||n)+'"]');
  if(view){view.click();say('Mostrando '+n+'.');return true}
  if(SITES[n]){web(SITES[n][0],n);return true}
  if(/^[\w-]+(\.[\w-]+)+$/.test(n)){web('https://'+n,n);return true}}
 if(m=t.match(/^(?:pon |crea |inicia )?(?:un )?temporizador (?:de )?(\d+) minutos?$/)){timer(+m[1],'Temporizador');say('Temporizador en marcha. Deje la pestaña abierta.');return true}
 return false}
let wake=false,rec=null;
function watch(){const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!wake||rec||!R)return;
 rec=new R();rec.lang='es-ES';rec.continuous=true;
 rec.onresult=e=>{const t=e.results[e.results.length-1][0].transcript,i=t.toLowerCase().indexOf('jarvis');if(i<0||window.speechSynthesis?.speaking)return;const order=t.slice(i+6).replace(/^[,.\s]+/,'');if(order)handle(order);else say('¿Señor?')};
 rec.onerror=e=>{if(['not-allowed','audio-capture','service-not-allowed'].includes(e.error)){wake=false;bubble('No tengo acceso al micrófono.');$('#wake').textContent='Activar «Jarvis»'}};
 rec.onend=()=>{rec=null;if(wake)setTimeout(watch,500)};
 try{rec.start()}catch{rec=null}}
async function handle(t){t=t.trim();if(!t)return;bubble(t,true);data.chat.push({role:'user',content:t});
 if(command(t)){}
 else{const m=t.replace(/^(?:oye\s+)?jarvis[,:]?\s*/i,'').replace(/[.\s]+$/,'').match(/^busca(?:r|me)?\s+(.+)/i);
 if(m){const a=el('a','Abrir búsqueda de «'+m[1]+'»');a.href='https://duckduckgo.com/?q='+encodeURIComponent(m[1]);a.target='_blank';a.rel='noopener';say('He preparado la búsqueda.').append(document.createElement('br'),a)}
 else{const r=local(t);if(r)say(r);
  else if(!cfg.key||!cfg.model)say('Esa orden necesita una IA conectada (Ajustes). Diga «ayuda» para ver lo que hago sin ella.');
  else{state('thinking');try{await think()}catch(e){say('No he podido responder. '+e.message)}}}
 }
 data.chat=data.chat.slice(-30);await save()}

function listen(){if(wake)return bubble('Ya le escucho: empiece con «Jarvis».');const R=window.SpeechRecognition||window.webkitSpeechRecognition;
 const fallback=()=>{state('idle');bubble('La voz no está disponible aquí. Use el micrófono del teclado.');$('#text').focus()};
 if(!R)return fallback();talk++;window.speechSynthesis?.cancel();const r=new R();r.lang='es-ES';state('listening');
 r.onresult=e=>handle(e.results[0][0].transcript);r.onerror=e=>{convo=false;$('#convo').textContent='Conversación';if(e.error==='no-speech'||e.error==='aborted')state('idle');else fallback()};r.onend=()=>{if(document.body.dataset.s==='listening')state('idle')};try{r.start()}catch{fallback()}}
function prime(){const y=window.speechSynthesis;if(cfg.speak&&y&&!y.speaking)y.speak(new SpeechSynthesisUtterance(' '))}

async function test(){const m=[{role:'user',content:'Responde solo: OK'}];
 try{await api(cfg.provider==='anthropic'?'/messages':'/chat/completions',{model:cfg.model,messages:m,...(cfg.provider==='anthropic'?{max_tokens:20}:{})});alert('Conexión correcta con '+cfg.model)}catch(e){alert('El modelo '+cfg.model+' no responde. '+e.message)}}
function models(ids){$('#model').replaceChildren(...ids.map(i=>new Option(i,i)));$('#model').value=cfg.model}
(async()=>{
 try{db=await open();data={...data,...await get('data')};cfg={...cfg,...await get('cfg')};cfg.keys=cfg.keys||{[cfg.provider]:cfg.key}}catch(e){bubble('No puedo abrir el almacenamiento. No use modo privado.');return}
 navigator.storage?.persist?.();
 data.chat.forEach(c=>bubble(c.content,c.role==='user'));$('main').scrollTop=0;
 $('#provider').value=cfg.provider;$('#key').value=cfg.key;$('#speak').checked=cfg.speak;models(cfg.model?[cfg.model]:[]);
 $('#clear').onclick=()=>{if(confirm('¿Borrar la conversación? Tus tareas y memoria se conservan.')){data.chat=[];$('#log').replaceChildren();save()}};
 $('#core').onclick=()=>{prime();listen()};$('#filter').oninput=render;
 $('#cmd').onsubmit=e=>{e.preventDefault();prime();const t=$('#text').value;$('#text').value='';handle(t)};
 document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{document.querySelectorAll('nav button,section').forEach(x=>x.classList.remove('on'));b.classList.add('on');$('#v-'+b.dataset.v).classList.add('on')});
 document.querySelectorAll('[data-add]').forEach(f=>f.onsubmit=e=>{e.preventDefault();const v=Object.fromEntries(new FormData(f));if(f.dataset.add==='expenses'){v.amount=+v.amount;v.date=today()}add(f.dataset.add,v);f.reset();save()});
 $('#provider').onchange=e=>{cfg={...cfg,provider:e.target.value,key:cfg.keys[e.target.value]||'',model:''};$('#key').value=cfg.key;models([]);save()};
 $('#model').onchange=e=>{cfg.model=e.target.value;save();test()};$('#speak').onchange=e=>{cfg.speak=e.target.checked;save()};
 $('#connect').onclick=async()=>{cfg.key=$('#key').value.trim();cfg.keys[cfg.provider]=cfg.key;try{const ids=(await api('/models')).data.map(x=>x.id.replace('models/','')).filter(i=>!/aqa|allam|orpheus|compound|whisper|tts|guard|embed|image|audio|veo|imagen|dall|moderation|realtime|transcribe|sora|search|davinci|babbage|instruct|codex/i.test(i));const good={anthropic:/sonnet/,openai:/^gpt-[\d.]+$/,groq:/llama.*(versatile|instant)|gpt-oss/,gemini:/^gemini-[\d.]+-flash$|flash-latest/}[cfg.provider];if(!ids.length)throw Error('El servicio no ofrece modelos de conversación.');
  const best=ids.filter(i=>good.test(i));cfg.model=ids.includes(cfg.model)?cfg.model:(cfg.provider==='anthropic'?best[0]:best.at(-1))||ids[0];if(cfg.provider!=='anthropic'){ids.sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));const b2=ids.filter(i=>good.test(i));cfg.model=b2.at(-1)||cfg.model}models(ids);await save();await test()}catch(e){alert(e.message)}};
 $('#export').onclick=()=>{const a=el('a','');a.href=URL.createObjectURL(new Blob([JSON.stringify({app:'jarvis',version:1,data})],{type:'application/json'}));a.download='jarvis-copia-'+today()+'.json';a.click()};
 $('#import').onchange=async e=>{try{const j=JSON.parse(await e.target.files[0].text());if(j.app!=='jarvis'||!['tasks','memory','expenses','activity','chat'].every(k=>Array.isArray(j.data?.[k]))||!['tasks','memory','expenses'].every(k=>j.data[k].every(x=>x&&typeof x.text==='string'))||!j.data.expenses.every(x=>Number.isFinite(x.amount)&&typeof x.date==='string'))throw 0;
  if(confirm('Se sustituirán los datos actuales. ¿Continuar?')){data={...j.data,projects:(Array.isArray(j.data.projects)?j.data.projects:[]).filter(p=>p&&typeof p.name==='string')};await save();location.reload()}}catch{alert('Ese archivo no es una copia válida.')}e.target.value=''};
 const tick=()=>{const d=new Date();$('#clock').textContent=d.toLocaleTimeString('es',{hour:'2-digit',minute:'2-digit'});$('#day').textContent=d.toLocaleDateString('es',{weekday:'short',day:'numeric',month:'short'})};tick();setInterval(tick,10000);
 document.querySelectorAll('#quick button').forEach(q=>q.onclick=()=>{if(q.dataset.q){prime();handle(q.dataset.q)}else{$('#text').value=q.dataset.f;$('#text').focus()}});
 addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='k'){e.preventDefault();$('#text').focus()}if(e.key==='Escape'){talk++;window.speechSynthesis?.cancel();state('idle')}});
 $('#text').placeholder='Escribe una orden o pregunta  (Ctrl + K)';
 voiceList();if(window.speechSynthesis)speechSynthesis.onvoiceschanged=voiceList;
 $('#voice').onchange=e=>{cfg.voice=e.target.value;save();voice('A su servicio, señor. Todos los sistemas en línea.')};
 $('#newp').onsubmit=e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.target));Object.assign(project(v.name),v);e.target.reset();save()};
 $('#rate').value=cfg.rate||1;$('#rate').onchange=e=>{cfg.rate=+e.target.value;save()};$('#test').onclick=()=>voice('A su servicio, señor. He revisado sus proyectos. ¿Por cuál empezamos?');
 $('#wake').onclick=()=>{if(!(window.SpeechRecognition||window.webkitSpeechRecognition))return bubble('Este navegador no permite escuchar. Use Edge.');wake=!wake;$('#wake').textContent=wake?'Desactivar «Jarvis»':'Activar «Jarvis»';if(wake){prime();watch()}else rec?.stop()};
 $('#convo').onclick=()=>{if(!cfg.speak)return bubble('Active «Responder en voz alta» en Ajustes.');convo=!convo;$('#convo').textContent=convo?'Terminar conversación':'Conversación';prime();if(convo)listen();else{talk++;window.speechSynthesis?.cancel();state('idle')}};
 state('idle');render();
 if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
})();
