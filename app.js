const $=s=>document.querySelector(s);
const URLS={groq:'https://api.groq.com/openai/v1',gemini:'https://generativelanguage.googleapis.com/v1beta/openai'};
let db,data={tasks:[],memory:[],expenses:[],activity:[],chat:[]};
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
function say(text){const p=bubble(text);data.chat.push({role:'assistant',content:text});
 if(cfg.speak&&window.speechSynthesis){speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='es-ES';u.rate=1.05;u.onend=u.onerror=()=>state('idle');state('speaking');speechSynthesis.speak(u)}else state('idle');return p}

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
 $('#summary').textContent=p.length+' tareas pendientes'+(late?', '+late+' para hoy o atrasadas':'')+'. Gastado este mes: '+month().toFixed(2)+' €';
 $('#hPend').textContent=p.length;$('#hMem').textContent=data.memory.length;$('#hSpent').textContent=Math.round(month())+' €';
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
function local(t){let m;
 if(m=t.match(/^(?:tarea|añade (?:la )?tarea|recuérdame(?: que)?)[:,]?\s+(.+)/i)){const k=when(m[1]);add('tasks',k);return 'Anotado, señor: '+k.text+(k.date?' para el '+k.date:'')+'. No envío avisos.'}
 if(m=t.match(/^recuerda(?: que)?[:,]?\s+(.+)/i)){add('memory',{text:m[1]});return 'Guardado en mi memoria.'}
 if(m=t.match(/^(?:gasto|he gastado)\s+(\d+(?:[.,]\d+)?)\s*(?:€|euros?)?\s*(?:en\s+)?(.*)/i)){add('expenses',{amount:+m[1].replace(',','.'),text:m[2]||'Varios',date:today()});return 'Gasto registrado. Este mes van '+month().toFixed(2)+' €.'}
 if(/pendiente/i.test(t)&&t.length<50){const p=data.tasks.filter(x=>!x.done);return p.length?'Tiene pendiente: '+p.map(x=>x.text).join('; ')+'.':'No hay nada pendiente. Sospechosamente eficiente.'}}

async function api(path,body){const c=new AbortController();setTimeout(()=>c.abort(),30000);let r;
 try{r=await fetch(URLS[cfg.provider]+path,{signal:c.signal,method:body?'POST':'GET',headers:{Authorization:'Bearer '+cfg.key,'Content-Type':'application/json'},body:body&&JSON.stringify(body)})}catch{throw Error('No hay conexión con el servicio o ha tardado demasiado.')}
 if(!r.ok)throw Error(r.status===401?'La clave no es válida.':r.status===429?'Límite del servicio alcanzado. Espere un poco.':'El servicio respondió con error '+r.status+'.');return r.json()}

async function think(){
 const system='Eres JARVIS, asistente personal: elegante, preciso, con humor seco. Responde breve y en español. No tienes acceso a internet ni puedes afirmar que has hecho algo. Para proponer guardar algo, añade al final una línea por acción: [[TAREA: texto]] o [[MEMORIA: texto]]. El usuario la confirmará. Fecha: '+today()+
  '\nMemoria: '+JSON.stringify(data.memory.map(x=>x.text))+'\nTareas pendientes: '+JSON.stringify(data.tasks.filter(x=>!x.done).map(x=>[x.text,x.project,x.date]))+'\nGastos recientes: '+JSON.stringify(data.expenses.slice(0,40).map(x=>[x.amount,x.text,x.date]));
 const j=await api('/chat/completions',{model:cfg.model,messages:[{role:'system',content:system},...data.chat.slice(-12)]});
 const raw=j.choices[0].message.content||'',acts=[...raw.matchAll(/\[\[(TAREA|MEMORIA):\s*(.+?)\]\]/g)];
 const p=say(raw.replace(/\[\[.*?\]\]/g,'').trim()||'Propongo lo siguiente.');
 for(const [,kind,text] of acts){const b=el('button','Guardar '+kind.toLowerCase()+': '+text,()=>{add(kind==='TAREA'?'tasks':'memory',{text});b.disabled=true;save()});p.append(document.createElement('br'),b)}}

async function handle(t){t=t.trim();if(!t)return;bubble(t,true);data.chat.push({role:'user',content:t});
 const m=t.match(/^busca\s+(.+)/i);
 if(m){const a=el('a','Abrir búsqueda de «'+m[1]+'»');a.href='https://duckduckgo.com/?q='+encodeURIComponent(m[1]);a.target='_blank';a.rel='noopener';say('He preparado la búsqueda.').append(document.createElement('br'),a)}
 else{const r=local(t);if(r)say(r);
  else if(!cfg.key||!cfg.model)say('Para conversar necesito una clave y un modelo en Ajustes. Sin ellos entiendo: tarea…, recuerda que…, gasto 5 en…, busca… y «qué tengo pendiente».');
  else{state('thinking');try{await think()}catch(e){say('No he podido responder. '+e.message)}}}
 data.chat=data.chat.slice(-30);await save()}

function listen(){const R=window.SpeechRecognition||window.webkitSpeechRecognition;
 const fallback=()=>{state('idle');bubble('La voz no está disponible aquí. Use el micrófono del teclado.');$('#text').focus()};
 if(!R)return fallback();window.speechSynthesis?.cancel();const r=new R();r.lang='es-ES';state('listening');
 r.onresult=e=>handle(e.results[0][0].transcript);r.onerror=e=>{if(e.error==='no-speech'||e.error==='aborted')state('idle');else fallback()};r.onend=()=>{if(document.body.dataset.s==='listening')state('idle')};try{r.start()}catch{fallback()}}
function prime(){if(cfg.speak&&window.speechSynthesis)speechSynthesis.speak(new SpeechSynthesisUtterance(''))}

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
 $('#model').onchange=e=>{cfg.model=e.target.value;save()};$('#speak').onchange=e=>{cfg.speak=e.target.checked;save()};
 $('#connect').onclick=async()=>{cfg.key=$('#key').value.trim();cfg.keys[cfg.provider]=cfg.key;try{const ids=(await api('/models')).data.map(x=>x.id.replace('models/','')).filter(i=>!/whisper|tts|guard|embed|image|audio|veo|imagen/i.test(i)).sort();cfg.model=ids.includes(cfg.model)?cfg.model:ids[0];models(ids);await save();alert('Conectado. Elija un modelo de chat de la lista.')}catch(e){alert(e.message)}};
 $('#export').onclick=()=>{const a=el('a','');a.href=URL.createObjectURL(new Blob([JSON.stringify({app:'jarvis',version:1,data})],{type:'application/json'}));a.download='jarvis-copia-'+today()+'.json';a.click()};
 $('#import').onchange=async e=>{try{const j=JSON.parse(await e.target.files[0].text());if(j.app!=='jarvis'||!['tasks','memory','expenses','activity','chat'].every(k=>Array.isArray(j.data?.[k]))||!['tasks','memory','expenses'].every(k=>j.data[k].every(x=>x&&typeof x.text==='string'))||!j.data.expenses.every(x=>Number.isFinite(x.amount)&&typeof x.date==='string'))throw 0;
  if(confirm('Se sustituirán los datos actuales. ¿Continuar?')){data=j.data;await save();location.reload()}}catch{alert('Ese archivo no es una copia válida.')}e.target.value=''};
 const tick=()=>{const d=new Date();$('#clock').textContent=d.toLocaleTimeString('es',{hour:'2-digit',minute:'2-digit'});$('#day').textContent=d.toLocaleDateString('es',{weekday:'short',day:'numeric',month:'short'})};tick();setInterval(tick,10000);
 document.querySelectorAll('#quick button').forEach(q=>q.onclick=()=>{if(q.dataset.q){prime();handle(q.dataset.q)}else{$('#text').value=q.dataset.f;$('#text').focus()}});
 addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='k'){e.preventDefault();$('#text').focus()}if(e.key==='Escape'){window.speechSynthesis?.cancel();state('idle')}});
 $('#text').placeholder='Escribe una orden o pregunta  (Ctrl + K)';
 state('idle');render();
 if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
})();
