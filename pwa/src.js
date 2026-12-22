import {installSorting,sortedProjects,compare} from './sorting.js';
import {labels as exchangeLabels,download as downloadCSV,readRows,importRows} from './exchange.js';
import {createClient} from '@supabase/supabase-js';
import './style.css';
const url='https://grhourvigsvchdogyyke.supabase.co';
const key='sb_publishable_LpDYulWjnJMHqpZHXETzaw_-MsBp89c';
const db=createClient(url,key,{auth:{flowType:'pkce',detectSessionInUrl:false}});
const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stages={A:'Diseño',B:'Producción',C:'Entrega al cliente'};
let authMessage='',notifications=[],unread=0,notificationError='',directory=[],session=null,profile=null,data={projects:[],assemblies:[],drawings:[],profiles:[],drawing_views:[],view_library:[],team_members:[]},page='Consulta',pc='',setPc='',assignmentPc='',assembly='',term='',editing=null,saveHandler=null;
const admin=()=>profile?.role==='admin'&&profile?.approved;
const err=e=>e?.message||String(e);
async function all(table){let rows=[];for(let i=0;;i+=1000){let {data:r,error}=await db.from(table).select('*').order(table==='projects'?'code':'id').range(i,i+999);if(error)throw error;rows.push(...r);if(r.length<1000)return rows;}}
async function checked(p){let {data,error}=await p;if(error)throw error;return data;}
async function load(){
 const {data:s,error:sessionError}=await db.auth.getSession();if(sessionError)throw sessionError;session=s.session;
 if(!session){login();return;}
 profile=await checked(db.from('profiles').select('*').eq('id',session.user.id).single());
 if(!profile.approved){$('app').innerHTML='<div class="auth"><div class="auth-card"><h1>Acceso pendiente</h1><p>Un administrador debe aprobar tu cuenta.</p><button id="retry">Actualizar</button> <button class="ghost" id="exit">Salir</button></div></div>';$('retry').onclick=()=>boot();$('exit').onclick=signout;return;}
 const names=Object.keys(data).filter(n=>!['drawing_views','view_library'].includes(n));await Promise.all(names.map(async n=>data[n]=await all(n)));
 directory=admin()?await checked(db.rpc('admin_user_emails')):[];
 if(setPc&&!data.projects.some(p=>p.code===setPc))setPc='';
 if(assignmentPc&&!data.projects.some(p=>p.code===assignmentPc))assignmentPc='';
 if(!data.projects.some(p=>p.code===pc))pc=sortedProjects(data.projects)[0]?.code||'';
 render();
 if(admin())void refreshNotifications();
}
async function boot(){try{await load();}catch(e){$('app').innerHTML='<div class="auth"><div class="auth-card"><h2>No se pudo cargar</h2><p>'+esc(err(e))+'</p><button id="retry">Reintentar</button><button class="ghost" id="exit">Salir</button></div></div>';$('retry').onclick=boot;$('exit').onclick=signout;}}
async function signout(){await db.auth.signOut();location.reload();}
// Procesar explícitamente el retorno OAuth antes de consultar la sesión.
async function handleAuthReturn(){
 const u=new URL(location.href),hash=new URLSearchParams(u.hash.slice(1));
 const code=u.searchParams.get('code');
 const failure=u.searchParams.get('error_description')||hash.get('error_description')||u.searchParams.get('error')||hash.get('error');
 if(!code&&!failure)return;
 for(const k of ['code','error','error_code','error_description','state'])u.searchParams.delete(k);
 if(failure)u.hash='';
 if(code&&!failure){
  try{const {error}=await db.auth.exchangeCodeForSession(code);if(error)throw error;}
  catch{authMessage='No se pudo completar el acceso. Inténtalo de nuevo desde el mismo navegador.';}
 }else authMessage='No se pudo completar el acceso con Google. Revisa la configuración del proveedor o entra con correo.';
 history.replaceState(null,'',u.pathname+u.search+u.hash);
}
async function googleAvailability(){
 try{
  const r=await fetch(url+'/auth/v1/settings',{headers:{apikey:key},cache:'no-store'});
  if(!r.ok)return;
  const settings=await r.json();
  if(!$('google')||!$('googleStatus'))return;
  if(settings.external?.google===false){
   $('google').disabled=true;
   $('googleStatus').textContent='Google aún no está habilitado. Puedes entrar con correo y contraseña.';
  }
 }catch{}
}
function login(){
 $('app').innerHTML='<div class="auth"><div class="auth-card"><div class="mark">M</div><p class="eyebrow">PI MÉXICO · INGENIERÍA</p><h1>Control de mecánica</h1><p>Accede al registro de proyectos y planos.</p><button id="google">Continuar con Google</button><p id="googleStatus" class="muted" role="status"></p><div class="divider">o con correo</div><form id="authForm"><label>Correo<input name="email" type="email" required autocomplete="email"></label><label>Contraseña<input name="password" type="password" minlength="8" required autocomplete="current-password"></label><div class="buttons"><button>Entrar</button><button type="button" class="ghost" id="signup">Crear cuenta</button></div></form><p id="authError" role="status"></p></div></div>';
 $('authError').textContent=authMessage;authMessage='';void googleAvailability();
 $('google').onclick=async()=>{
  $('google').disabled=true;$('authError').textContent='';
  try{let {error}=await db.auth.signInWithOAuth({provider:'google',options:{redirectTo:new URL('./',location.href).href}});if(error)throw error;}
  catch(e){$('authError').textContent='No se pudo iniciar Google. Revisa la configuración o entra con correo.';$('google').disabled=false;}
 };
 let submit=async signup=>{let f=new FormData($('authForm')),v={email:f.get('email'),password:f.get('password')};if(!$('authForm').reportValidity())return;let r=signup?await db.auth.signUp({...v,options:{emailRedirectTo:new URL('./',location.href).href}}):await db.auth.signInWithPassword(v);if(r.error){$('authError').textContent=err(r.error);return;}if(!r.data.session){$('authError').textContent='Revisa tu correo para confirmar la cuenta.';return;}await boot();};
 $('authForm').onsubmit=e=>{e.preventDefault();submit(false);};$('signup').onclick=()=>submit(true);
}
const navs=['Consulta','Registro','Proyectos','Asignaciones','Usuarios','Intercambio'];
const rowOrder=(projectCode='',code='')=>' data-sort-project="'+esc(data.projects.find(p=>p.code===projectCode)?.title||projectCode)+'" data-sort-code="'+esc(code)+'"';
const project=()=>data.projects.find(p=>p.code===pc);
const current=()=>data.drawings.filter(d=>d.current&&d.project_code===pc);
const assName=id=>data.assemblies.find(a=>a.id===id)?.name||'Sin equipo/ensamble';
const own=d=>admin()||d.owner_id===session.user.id;
function selectOpts(items,value){return [...items].sort((a,b)=>compare(a[1],b[1])).map(([v,l])=>'<option value="'+esc(v)+'" '+(String(v)===String(value)?'selected':'')+'>'+esc(l)+'</option>').join('');}
function navigation(){
 return navs.filter(n=>!['Usuarios','Intercambio'].includes(n)||admin()).map(n=>{
  let projects=n==='Proyectos',expanded=projects&&['Proyectos','Equipos/Ensambles'].includes(page);
  return '<div class="nav-group"><button class="nav '+(page===n?'active':'')+'" data-page="'+n+'" '+(projects?'aria-expanded="'+expanded+'"':'')+'>'+n+'</button>'+
   (expanded?'<div class="nav-children"><button class="nav subnav '+(page==='Equipos/Ensambles'?'active':'')+'" data-page="Equipos/Ensambles">Equipos/Ensambles</button></div>':'')+'</div>';
 }).join('');
}
function render(){
 $('app').innerHTML='<div class="layout"><aside><div class="brand"><div class="mark">M</div><div><strong>Control PI</strong><small>Ingeniería mecánica</small></div></div><nav>'+navigation()+'</nav><div class="profile"><strong title="'+esc(profile.name)+'">'+esc(profile.name)+'</strong><small class="app-version">Versión 2.1.4</small><small>'+(admin()?'Administrador':profile.role==='consultant'?'Consultor':'Ingeniero mecánico')+'</small><button class="ghost" id="logout">Cerrar sesión</button></div></aside><main><header><div><p class="eyebrow">DEPARTAMENTO DE MECÁNICA · v2.1.4</p><h1>'+esc(page==='Equipos/Ensambles'?'Proyectos / Equipos/Ensambles':page)+'</h1></div><div class="header-tools"><div id="headerAction"></div>'+(admin()?'<button id="notificationBell" class="bell-button" aria-label="Notificaciones" title="Notificaciones"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 20a2 2 0 0 0 4 0"/></svg><span id="bellCount" class="bell-count" hidden></span></button>':'')+'</div></header><p id="message" role="status" hidden></p><div id="content"></div></main></div>';
 let nav=document.querySelector('aside nav'),active=nav.querySelector('.active');
 if(active&&matchMedia('(max-width:950px)').matches){let n=nav.getBoundingClientRect(),a=active.getBoundingClientRect();if(a.right>n.right)nav.scrollLeft+=a.right-n.right+8;else if(a.left<n.left)nav.scrollLeft-=n.left-a.left+8;}
 if($('notificationBell')){$('notificationBell').onclick=openNotifications;paintBell();}
 document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{page=b.dataset.page;term='';if(page==='Equipos/Ensambles')setPc='';render();window.scrollTo(0,0);});$('logout').onclick=signout;
 if(page==='Consulta')dashboard();if(page==='Registro')register();if(page==='Proyectos')projects();if(page==='Asignaciones')assignments();if(page==='Equipos/Ensambles')assemblyManager();if(page==='Usuarios')users();if(page==='Intercambio'&&admin())exchange();
}
function paintBell(){
 const bell=$('notificationBell'),badge=$('bellCount');
 if(!bell||!badge)return;
 badge.hidden=!unread;badge.textContent=unread>99?'99+':String(unread);
 bell.setAttribute('aria-label','Notificaciones, '+unread+' sin leer');
}
async function refreshNotifications(){
 if(!admin())return;
 try{
  const [list,count]=await Promise.all([
   checked(db.from('admin_notifications').select('*').order('created_at',{ascending:false}).limit(100)),
   db.from('admin_notifications').select('id',{count:'exact',head:true}).is('read_at',null)
  ]);
  if(count.error)throw count.error;
  notifications=list;unread=count.count||0;notificationError='';paintBell();
 }catch(e){notificationError='No se pudieron cargar las notificaciones.';paintBell();}
}
function notificationList(){
 const box=$('notificationList');
 if(notificationError){box.innerHTML='<p role="status">'+esc(notificationError)+'</p><button id="retryNotifications" class="ghost">Reintentar</button>';$('retryNotifications').onclick=async()=>{await refreshNotifications();notificationList();};return;}
 box.innerHTML=notifications.length?notifications.map(n=>'<button type="button" class="notification-item '+(!n.read_at?'unread':'')+'" data-notification="'+esc(n.id)+'"><strong>'+esc(n.title)+'</strong><span>'+esc(n.body)+'</span><small>'+esc(new Date(n.created_at).toLocaleString('es-MX'))+(n.resolved_at?' · Atendida':'')+(!n.read_at?' · Sin leer':'')+'</small></button>').join(''):'<p class="muted">No hay notificaciones.</p>';
 box.querySelectorAll('[data-notification]').forEach(b=>b.onclick=async()=>{
  const n=notifications.find(x=>x.id===b.dataset.notification);if(!n)return;
  try{
   if(!n.read_at)await checked(db.from('admin_notifications').update({read_at:new Date().toISOString()}).eq('id',n.id));
   $('notificationDialog').close();await refreshNotifications();
   if(n.kind==='access_request'){
    page='Usuarios';render();
    const target=[...document.querySelectorAll('[data-user]')].find(x=>x.dataset.user===n.target_id);
    if(target){target.scrollIntoView({block:'center'});target.focus();}
   }else{
    const d=data.drawings.find(x=>x.id===n.target_id);
    page='Registro';if(d)pc=d.project_code;term=d?.code||'';render();if(d&&!d.current&&$('history')){$('history').checked=true;$('history').dispatchEvent(new Event('change'));}window.scrollTo(0,0);
   }
  }catch(e){$('notificationStatus').textContent=err(e);}
 });
}
async function openNotifications(){
 $('notificationStatus').textContent='';$('notificationList').innerHTML='<p>Cargando…</p>';
 $('notificationDialog').showModal();await refreshNotifications();notificationList();
}
$('closeNotifications').onclick=()=>$('notificationDialog').close();
$('markNotifications').onclick=async()=>{
 try{await checked(db.from('admin_notifications').update({read_at:new Date().toISOString()}).is('read_at',null));await refreshNotifications();notificationList();$('notificationStatus').textContent='Notificaciones marcadas como leídas.';}
 catch(e){$('notificationStatus').textContent=err(e);}
};
setInterval(()=>{if(admin()&&!document.hidden)void refreshNotifications();},30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&admin())void refreshNotifications();});
function message(s){if($('message')){$('message').hidden=!s;$('message').textContent=s;}}
function projectPicker(){return '<label>Proyecto / PC<select id="pc">'+selectOpts(sortedProjects(data.projects).map(p=>[p.code,p.title+' · '+p.code+' · '+p.client]),pc)+'</select></label>';}
function bindPC(){if($('pc'))$('pc').onchange=e=>{pc=e.target.value;assembly='';render();};}
function bar(n,d){return '<div class="bar"><i style="width:'+Math.min(100,Math.max(0,n/(d||1)*100))+'%"></i></div>';}
function dashboard(){
 let p=project(),ds=current(),sets=data.assemblies.filter(a=>a.project_code===pc);
 let count=s=>ds.filter(d=>d.stage===s).length;
 let base=sets.reduce((n,a)=>n+Math.max(a.target||0,ds.filter(d=>d.assembly_id===a.id).length),0)+ds.filter(d=>!d.assembly_id).length;
 let progress=base?(count('B')*.5+count('C'))/base:0;
 let rows=sets.map(a=>{let x=ds.filter(d=>d.assembly_id===a.id),n=s=>x.filter(d=>d.stage===s).length,b=Math.max(a.target||0,x.length);return '<tr'+rowOrder(a.project_code,a.name)+'><td>'+esc(a.name)+'</td><td>'+bar(n('B')*.5+n('C'),b)+Math.round(100*(n('B')*.5+n('C'))/(b||1))+'%</td><td>'+n('C')+'</td><td>'+x.length+'</td><td>'+n('A')+'</td><td>'+n('B')+'</td><td>'+n('C')+'</td><td>'+esc(a.target??'—')+'</td></tr>';}).join('');
 $('content').innerHTML='<div class="panel"><div class="filters">'+projectPicker()+'<label>Equipo/ensamble<select id="assembly">'+selectOpts([['','Todos'],...sets.map(a=>[a.id,a.name])],assembly)+'</select></label></div>'+(p?'<div class="details"><h2>'+esc(p.title)+'</h2><span>'+esc(p.client)+' · '+esc(stages[p.status])+'</span><p>Inicio '+esc(p.start_date||'—')+' · Compromiso '+esc(p.due_date||'—')+'</p></div>':'<p>Sin proyectos disponibles.</p>')+'</div><div class="metrics">'+[['Avance',Math.round(progress*100)+'%'],['Vigentes',ds.length],['Diseño',count('A')],['Producción',count('B')],['Entregados',count('C')]].map(([k,v])=>'<div class="metric"><small>'+k+'</small><strong>'+v+'</strong></div>').join('')+'</div><div class="panel"><h2>Avance por equipo/ensamble</h2><p class="muted">A = 0% · B = 50% · C = 100%. Base: máximo entre previstos y vigentes. Tu vista incluye solo los planos autorizados.</p><div class="scroll"><table><thead><tr><th>Equipo/ensamble</th><th>Avance</th><th>Entregados</th><th>Vigentes</th><th>A</th><th>B</th><th>C</th><th>Previstos</th></tr></thead><tbody>'+rows+'</tbody></table></div></div><div class="panel"><h2>Planos vigentes</h2>'+drawingTable(ds.filter(d=>!assembly||d.assembly_id===assembly))+'</div>';
 bindPC();bindDrawings();$('assembly').onchange=e=>{assembly=e.target.value;dashboard();};
}
function drawingTable(ds){return '<div class="scroll"><table><thead><tr><th>Código</th><th>Descripción</th><th>Equipo/ensamble</th><th>Etapa</th><th>Asignado</th><th>Prioridad</th><th>Acciones</th></tr></thead><tbody>'+(ds.map(d=>'<tr'+rowOrder(d.project_code,d.code)+'><td class="code">'+esc(d.code)+'</td><td>'+esc(d.description)+'</td><td>'+esc(assName(d.assembly_id))+'</td><td><span class="pill '+esc(d.stage)+'">'+esc(stages[d.stage])+'</span></td><td>'+esc(d.assignee)+'</td><td>'+esc(d.priority)+'</td><td>'+(own(d)?'<button class="ghost" data-edit="'+d.id+'">Editar</button>':'')+(admin()?'<button class="danger" data-delete="'+d.id+'">Eliminar</button>':'')+'</td></tr>').join('')||'<tr><td colspan="7">Sin planos coincidentes.</td></tr>')+'</tbody></table></div>';}
function bindDrawings(){
 document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>drawingForm(data.drawings.find(d=>d.id===b.dataset.edit)));
 document.querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{
  let drawing=data.drawings.find(d=>d.id===b.dataset.delete);
  if(!await confirmDeletion('Se eliminará el plano '+(drawing?.code||'')+' y sus vistas. Esta acción no se puede deshacer.'))return;
  await runAction(()=>checked(db.rpc('delete_drawing',{p_id:b.dataset.delete})),'Plano eliminado.');
 });
}
function register(){
 $('headerAction').innerHTML='<button id="add">+ Nuevo plano</button>';
 $('content').innerHTML='<div class="panel"><div class="filters">'+projectPicker()+'<label>Buscar<input id="search" placeholder="Código o descripción" value="'+esc(term)+'"></label></div><label class="check"><input type="checkbox" id="history"> Incluir versiones anteriores</label><div id="list"></div></div>';
 let update=()=>{let ds=data.drawings.filter(d=>d.project_code===pc&&($('history').checked||d.current)&&[d.code,d.description,d.assignee].some(v=>v.toLowerCase().includes(term.toLowerCase())));$('list').innerHTML=drawingTable(ds);bindDrawings();};
 bindPC();$('search').oninput=e=>{term=e.target.value;update();};$('history').onchange=update;$('add').onclick=()=>drawingForm();update();
}
function field(label,name,value='',type='text',required=false){return '<label>'+esc(label)+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+(required?'required':'')+'></label>';}
function choice(label,name,items,value){return '<label>'+esc(label)+'<select name="'+name+'">'+selectOpts(items,value)+'</select></label>';}
function form(title,html,handler){$('form').oninput=null;$('form').onchange=null;$('dialogTitle').textContent=title;$('fields').innerHTML=html;$('formError').textContent='';saveHandler=handler;$('dialog').showModal();}
$('close').onclick=()=>$('dialog').close();
$('form').onsubmit=async e=>{e.preventDefault();let btn=e.submitter;btn.disabled=true;try{await saveHandler(Object.fromEntries(new FormData(e.target)));$('dialog').close();await load();message('Cambios guardados.');}catch(ex){$('formError').textContent=err(ex);}finally{btn.disabled=false;}};
function drawingForm(d=null){
 let v=d||{project_code:pc,doc_type:'PM',stage:'A',revision:'01',priority:'Normal',owner_id:session.user.id};
 let sets=data.assemblies.filter(a=>a.project_code===v.project_code).sort((a,b)=>compare(a.name,b.name));
 let html=choice('PC','project_code',sortedProjects(data.projects).map(p=>[p.code,p.title+' · '+p.code]),v.project_code)+choice('Equipo/ensamble','assembly_id',[['','Sin equipo/ensamble'],...sets.map(a=>[a.id,a.name])],v.assembly_id||'')+
 choice('Tipo','doc_type',[['PM','Plano mecánico'],['EM','Ensamble'],['PD','Distribución'],['LM','Lista de partes']],v.doc_type)+field('Clave','part_key',v.part_key,'text',true)+field('Descripción','description',v.description,'text',true)+choice('Etapa','stage',Object.entries(stages).map(([k,v])=>[k,k+' · '+v]),v.stage)+field('Revisión','revision',v.revision,'text',true)+field('Fecha de revisión','revision_date',v.revision_date,'date')+field('Fecha de estatus','status_date',v.status_date,'date');
 let creator=data.team_members.find(m=>m.profile_id===session.user.id)?.name||profile.name||session.user.email;
 if(d&&admin()){
  html+=choice('Asignado a','assignee',[['','Sin asignar'],...data.team_members.map(m=>[m.name,m.name]),...(v.assignee&&!data.team_members.some(m=>m.name===v.assignee)?[[v.assignee,v.assignee]]:[])],v.assignee||'');
 }else{
  html+='<label>Asignado a<input readonly value="'+esc(d?(d.assignee||'Sin asignar'):creator)+'"></label>';
 }
 if(admin())html+=choice('Prioridad','priority',['Normal','Alta','Urgente'].map(x=>[x,x]),v.priority||'Normal');
 html+='<div class="preview" id="preview"></div>';
 form(d?'Editar plano':'Nuevo plano',html,async v=>{
  // Conservar asignaciones históricas de personas retiradas de la lista.
  if(d&&v.assignee===d.assignee&&!data.team_members.some(m=>m.name===v.assignee))delete v.assignee;
  await checked(db.rpc('save_drawing',{p:v,p_id:d?.id||null}));
 });
 let f=$('form'),preview=()=>{let v=Object.fromEntries(new FormData(f));$('preview').textContent='Código: '+[v.project_code,v.doc_type,v.part_key,v.stage,v.revision].filter(Boolean).join('-');};
 f.oninput=preview;f.onchange=e=>{if(e.target.name==='project_code'){let p=e.target.value;f.elements.assembly_id.innerHTML=selectOpts([['','Sin equipo/ensamble'],...data.assemblies.filter(a=>a.project_code===p).sort((a,b)=>compare(a.name,b.name)).map(a=>[a.id,a.name])],'');}preview();};preview();
}
// Toda eliminación requiere confirmar en una ventana independiente.
function confirmDeletion(description){
 const dialog=$('deleteDialog');
 if(dialog.open)return Promise.resolve(false);
 $('deleteDescription').textContent=description;
 dialog.returnValue='cancel';
 return new Promise(resolve=>{
  const closed=()=>{dialog.removeEventListener('close',closed);resolve(dialog.returnValue==='delete');};
  dialog.addEventListener('close',closed);
  $('cancelDelete').onclick=()=>dialog.close('cancel');
  $('confirmDelete').onclick=()=>dialog.close('delete');
  dialog.showModal();
  $('cancelDelete').focus();
 });
}
async function runAction(action,success){
 try{await action();await load();message(success);}catch(e){message(err(e));}
}
async function manageUser(body){
 const {data,error}=await db.functions.invoke('manage-codificador-users',{body});
 if(error){let detail;try{detail=await error.context?.json();}catch{}throw Error(detail?.error||error.message);}
 return data;
}
function projects(){
 if(admin())$('headerAction').innerHTML='<button id="newProject">+ Proyecto</button>';
 $('content').innerHTML='<div class="panel scroll"><table><thead><tr><th>PC</th><th>Cliente</th><th>Proyecto</th><th>Etapa</th><th>Acciones</th></tr></thead><tbody>'+sortedProjects(data.projects).map(p=>'<tr'+rowOrder(p.code,p.code)+'><td class="code">'+esc(p.code)+'</td><td>'+esc(p.client)+'</td><td>'+esc(p.title)+'</td><td><span class="pill '+p.status+'">'+esc(stages[p.status])+'</span></td><td>'+(admin()?'<button class="ghost" data-project="'+esc(p.code)+'">Editar</button> <button class="ghost" data-assembly="'+esc(p.code)+'>Equipos/Ensambles</button> <button class="danger" data-remove-project="'+esc(p.code)+'">Eliminar</button>':'')+'</td></tr>').join('')+'</tbody></table></div>';
 if($('newProject'))$('newProject').onclick=()=>projectForm();
 document.querySelectorAll('[data-remove-project]').forEach(b=>b.onclick=async()=>{
  let code=b.dataset.removeProject;
  if(await confirmDeletion('Se eliminará el proyecto '+code+' con todos sus equipos y planos. Esta acción no se puede deshacer.'))
   runAction(()=>checked(db.rpc('remove_project',{p_code:code})),'Proyecto eliminado.');
 });
 document.querySelectorAll('[data-project]').forEach(b=>b.onclick=()=>projectForm(data.projects.find(p=>p.code===b.dataset.project)));
 document.querySelectorAll('[data-assembly]').forEach(b=>b.onclick=()=>{setPc=b.dataset.assembly;page='Equipos/Ensambles';render();window.scrollTo(0,0);});
}
function projectForm(p={}){
 form('Proyecto',(p.code?'<label>PC<input name="code" readonly value="'+esc(p.code)+'"></label>':field('PC','code','','text',true))+field('Cliente','client',p.client,'text',true)+field('Proyecto','title',p.title,'text',true)+field('Descripción','description',p.description)+field('Inicio','start_date',p.start_date,'date')+field('Compromiso','due_date',p.due_date,'date')+choice('Etapa','status',Object.entries(stages),p.status||'A'),async v=>{if(p.code&&v.code!==p.code)throw Error('El PC no se puede cambiar.');v.start_date||=null;v.due_date||=null;await checked(p.code?db.from('projects').update(v).eq('code',p.code):db.from('projects').insert(v));});
}
function assemblyManager(){
 $('headerAction').innerHTML=admin()?'<button id="newAssembly" '+(data.projects.length?'':'disabled')+'>+ Equipo/ensamble</button>':'';
 let sets=data.assemblies.filter(a=>!setPc||a.project_code===setPc);
 $('content').innerHTML='<div class="panel filters"><label>Proyecto<select id="setProject">'+selectOpts([['','Todos'],...sortedProjects(data.projects).map(p=>[p.code,p.title+' · '+p.code])],setPc)+'</select></label></div>'+
 '<div class="panel scroll"><table><thead><tr><th>Acciones</th><th>Proyecto</th><th>Equipo/ensamble</th><th>Planos previstos</th></tr></thead><tbody>'+
 sets.map(a=>'<tr'+rowOrder(a.project_code,a.name)+'><td class="actions-cell">'+(admin()?
 '<button type="button" class="ghost" data-editset="'+esc(a.id)+'">Editar</button> <button type="button" class="danger" data-remove-set="'+esc(a.id)+'">Eliminar</button>':'')+
 '</td><td>'+esc(a.project_code)+'</td><td>'+esc(a.name)+'</td><td>'+esc(a.target??'—')+'</td></tr>').join('')+'</tbody></table></div>';
 $('setProject').onchange=e=>{setPc=e.target.value;render();};
 if($('newAssembly'))$('newAssembly').onclick=()=>assemblyForm();
 document.querySelectorAll('[data-remove-set]').forEach(b=>b.onclick=async()=>{
  let set=data.assemblies.find(a=>a.id===b.dataset.removeSet);
  if(await confirmDeletion('Se eliminará el equipo/ensamble '+(set?.name||'')+'. Sus planos se conservarán sin equipo.'))
   runAction(()=>checked(db.rpc('remove_assembly',{p_id:b.dataset.removeSet})),'Equipo/ensamble eliminado.');
 });
 document.querySelectorAll('[data-editset]').forEach(b=>b.onclick=()=>assemblyForm(data.assemblies.find(a=>a.id===b.dataset.editset)));
}
function assemblyForm(a={}){
 let projectField=a.id?'':choice('Proyecto','project_code',sortedProjects(data.projects).map(p=>[p.code,p.title+' · '+p.code]),setPc||sortedProjects(data.projects)[0]?.code);
 form('Equipo/ensamble',projectField+field('Nombre','name',a.name,'text',true)+field('Planos previstos','target',a.target??'','number'),async v=>{v.target=v.target===''?null:Number(v.target);if(a.id)v.project_code=a.project_code;await checked(a.id?db.from('assemblies').update(v).eq('id',a.id):db.from('assemblies').insert(v));});
}
function assignments(){
 let ds=data.drawings.filter(d=>!assignmentPc||d.project_code===assignmentPc);
 let names=[...new Set(ds.map(d=>d.assignee||'Sin asignar'))].sort(compare);
 let rows=names.map(n=>{
  let all=ds.filter(d=>(d.assignee||'Sin asignar')===n),live=all.filter(d=>d.current);
  let codes=[...all].sort((a,b)=>compare(a.code,b.code));
  return '<tr><td><details><summary>'+esc(n)+' · ver códigos</summary><ul class="code-list">'+codes.map(d=>'<li><strong>'+esc(d.code)+'</strong><small>'+esc(data.projects.find(p=>p.code===d.project_code)?.title||d.project_code)+' · '+esc(stages[d.stage])+' · '+(d.current?'Vigente':'Anterior')+'</small></li>').join('')+'</ul></details></td><td>'+live.length+'</td>'+Object.keys(stages).map(s=>'<td>'+live.filter(d=>d.stage===s).length+'</td>').join('')+'</tr>';
 }).join('');
 $('content').innerHTML='<div class="panel filters"><label>Proyecto<select id="assignmentProject">'+selectOpts([['','Todos los proyectos'],...sortedProjects(data.projects).map(p=>[p.code,p.title+' · '+p.code])],assignmentPc)+'</select></label></div><div class="panel"><h2>Asignación de planos</h2><p class="muted">Selecciona una persona para ver sus códigos y revisiones. Los totales cuentan los planos vigentes.</p><div class="scroll"><table><thead><tr><th>Asignado a</th><th>Total vigente</th><th>Diseño</th><th>Producción</th><th>Entrega</th></tr></thead><tbody>'+rows+'</tbody></table></div></div>';
 $('assignmentProject').onchange=e=>{assignmentPc=e.target.value;assignments();};
}
function teamCatalog(){
 if(!admin())return;
 $('content').insertAdjacentHTML('beforeend','<div class="panel"><div class="section-head"><h2>Personas para asignar planos</h2><button id="addMember">+ Persona</button></div><p class="muted">Esta lista es independiente de las cuentas de acceso.</p><div class="scroll"><table><thead><tr><th>Acciones</th><th>Nombre</th><th>Cuenta vinculada</th></tr></thead><tbody>'+
 data.team_members.map(m=>'<tr data-sort-code="'+esc(m.name)+'"><td class="actions-cell"><button type="button" class="ghost" data-member="'+esc(m.id)+'">Editar</button> <button type="button" class="danger" data-remove-member="'+esc(m.id)+'">Eliminar</button></td><td>'+esc(m.name)+'</td><td>'+esc(data.profiles.find(p=>p.id===m.profile_id)?.name||'Sin vincular')+'</td></tr>').join('')+'</tbody></table></div></div>');
 const edit=(m={})=>form('Persona para asignación',field('Nombre','name',m.name,'text',true)+choice('Cuenta aprobada','profile_id',[['','Sin vincular'],...data.profiles.filter(p=>p.approved).sort((a,b)=>compare(a.name,b.name)).map(p=>[p.id,p.name])],m.profile_id||''),async v=>{
  v.name=v.name.trim();v.profile_id||=null;
  await checked(m.id?db.from('team_members').update(v).eq('id',m.id):db.from('team_members').insert(v));
 });
 document.querySelectorAll('[data-remove-member]').forEach(b=>b.onclick=async()=>{
  let member=data.team_members.find(m=>m.id===b.dataset.removeMember);
  if(await confirmDeletion('Se retirará a '+(member?.name||'esta persona')+' de la lista de asignación. Sus planos y su cuenta se conservarán.'))
   await runAction(()=>checked(db.from('team_members').delete().eq('id',b.dataset.removeMember).select('id').single()),'Persona retirada de la lista.');
 });
 $('addMember').onclick=()=>edit();
 document.querySelectorAll('[data-member]').forEach(b=>b.onclick=()=>edit(data.team_members.find(m=>m.id===b.dataset.member)));
}
function users(){
 const roleName={admin:'Administrador',engineer:'Ingeniero mecánico',consultant:'Consultor'};
 const email=id=>directory.find(d=>d.id===id)?.email||'Sin correo';
 const otherAdmin=data.profiles.some(p=>p.id!==session.user.id&&p.role==='admin'&&p.approved);
 $('headerAction').innerHTML='<button id="newUser">+ Usuario</button>';
 $('content').innerHTML='<div class="panel"><h2>Usuarios y accesos</h2><p class="muted">El correo identifica la cuenta. Puedes editar el nombre, rol y acceso.</p><div class="scroll"><table><thead><tr><th>Acciones</th><th>Nombre</th><th>Correo</th><th>Rol</th><th>Acceso</th></tr></thead><tbody>'+
 data.profiles.map(p=>'<tr data-sort-code="'+esc(p.name)+'"><td class="actions-cell"><button type="button" class="ghost" data-user="'+esc(p.id)+'">Editar</button> '+
 '<button type="button" class="danger" data-remove-user="'+esc(p.id)+'" '+(p.id===session.user.id&&!otherAdmin?'disabled title="Debe existir otro administrador aprobado"':'')+'>Eliminar</button>'+
 '</td><td>'+esc(p.name)+'</td><td>'+esc(email(p.id))+'</td><td>'+esc(roleName[p.role]||p.role)+'</td><td>'+(p.approved?'Aprobado':'Pendiente / suspendido')+'</td></tr>').join('')+'</tbody></table></div>'+(!otherAdmin?'<p class="muted">Para eliminar tu cuenta debe existir otro administrador aprobado.</p>':'')+'</div>';
 $('newUser').onclick=()=>form('Nuevo usuario',field('Nombre visible','name','','text',true)+field('Correo de acceso','email','','email',true)+'<label>Contraseña inicial<input name="password" type="password" minlength="12" required autocomplete="new-password"></label><p class="muted">La cuenta se confirma al crearla. Comparte la contraseña por un medio seguro.</p>'+choice('Rol','role',Object.entries(roleName),'engineer')+choice('Acceso','approved',[['true','Aprobado'],['false','Pendiente / suspendido']],'true'),async v=>{
  v.approved=v.approved==='true';await manageUser({action:'create',...v});
 });
 document.querySelectorAll('[data-remove-user]').forEach(b=>b.onclick=async()=>{
  let user=data.profiles.find(p=>p.id===b.dataset.removeUser);
  let self=user?.id===session.user.id;
  if(!await confirmDeletion('Se eliminará definitivamente la cuenta de '+(user?.name||'')+'. Los planos conservarán el nombre y quedarán sin cuenta vinculada.'+(self?' Se cerrará tu sesión.':'')))return;
  if(self){
   try{await manageUser({action:'delete',id:user.id});await db.auth.signOut({scope:'local'});location.reload();}catch(e){message(err(e));}
  }else await runAction(()=>manageUser({action:'delete',id:b.dataset.removeUser}),'Usuario eliminado.');
 });
 document.querySelectorAll('[data-user]').forEach(b=>b.onclick=()=>{
  let p=data.profiles.find(p=>p.id===b.dataset.user);
  form('Configurar usuario',field('Nombre visible','name',p.name,'text',true)+'<label>Correo de acceso<input readonly value="'+esc(email(p.id))+'"></label><p class="muted">Cambiar el nombre conserva la cuenta y su inicio de sesión.</p>'+choice('Rol','role',Object.entries(roleName),p.role)+choice('Acceso','approved',[['true','Aprobado'],['false','Pendiente / suspendido']],String(p.approved)),async v=>{
   v.approved=v.approved==='true';await checked(db.from('profiles').update(v).eq('id',p.id));
  });
 });
 teamCatalog();
}
installSorting(()=>({user:session?.user.id||'local',page}));
handleAuthReturn().then(boot).catch(()=>{authMessage='No se pudo completar el acceso. Inténtalo de nuevo.';boot();});
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register(new URL('./sw.js',document.baseURI),{updateViaCache:'none'}).then(reg=>reg.update()).catch(()=>{}));
function exchange(){
 if(!admin())return;
 $('content').innerHTML='<div class="panel"><h2>Intercambio con Sheets</h2><p class="muted">Descarga CSV para abrir en Google Sheets o Excel. Para importar, conserva los encabezados. Los planos exportados son los vigentes. Los planos nuevos importados se asignan a quien importa.</p><div class="filters"><label>Datos<select id="tableType">'+selectOpts(Object.entries(exchangeLabels).filter(([k])=>!['drawing_views','view_library'].includes(k)), 'projects')+'</select></label><div><button id="export">Descargar CSV</button></div></div></div><div class="panel"><h2>Importar desde CSV</h2><p>Exporta la pestaña de Sheets como CSV usando los encabezados de la plantilla descargada. Los registros coincidentes se omiten salvo que autorices actualizarlos.</p><label>Archivo CSV<input id="csvFile" type="file" accept=".csv,text/csv"></label><label class="check"><input type="checkbox" id="overwrite"> Permitir actualizar coincidencias y sustituir la revisión vigente</label><p id="previewImport" role="status"></p><button id="import" disabled>Importar filas</button></div>';
 let parsed=null;
 const reset=()=>{parsed=null;$('csvFile').value='';$('import').disabled=true;$('previewImport').textContent='';};
 $('tableType').onchange=reset;
 $('export').onclick=()=>downloadCSV($('tableType').value,data);
 $('csvFile').onchange=async e=>{
  parsed=null;$('import').disabled=true;
  try{let file=e.target.files[0];if(!file)return;if(file.size>5*1024*1024)throw Error('El archivo supera 5 MB.');
   parsed=readRows($('tableType').value,await file.text());if(parsed.length>1000)throw Error('Importa hasta 1,000 filas por lote.');
   $('previewImport').textContent=parsed.length+' filas listas para revisar. La importación no elimina filas ausentes.';$('import').disabled=!parsed.length;
  }catch(ex){parsed=null;$('previewImport').textContent=err(ex);}
 };
 $('import').onclick=async()=>{
  if(!admin()||!parsed||!confirm('¿Importar '+parsed.length+' filas a '+exchangeLabels[$('tableType').value]+'?'))return;
  $('import').disabled=true;
  try{let result=await importRows(db,$('tableType').value,parsed,data,$('overwrite').checked);await load();message('Importadas: '+result.done+' · Omitidas: '+result.skipped+' · Errores: '+result.errors.length+(result.errors.length?' · '+result.errors.slice(0,3).join(' / '):''));}
  catch(ex){$('previewImport').textContent=err(ex);$('import').disabled=false;}
 };
}
