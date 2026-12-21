import {labels as exchangeLabels,download as downloadCSV,readRows,importRows} from './exchange.js';
import {createClient} from '@supabase/supabase-js';
import './style.css';
const url='https://grhourvigsvchdogyyke.supabase.co';
const key='sb_publishable_LpDYulWjnJMHqpZHXETzaw_-MsBp89c';
const db=createClient(url,key,{auth:{flowType:'pkce'}});
const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stages={A:'Diseño',B:'Producción',C:'Entrega al cliente'};
let session=null,profile=null,data={projects:[],assemblies:[],drawings:[],profiles:[],drawing_views:[],view_library:[],team_members:[]},page='Consulta',pc='',assembly='',term='',editing=null,saveHandler=null;
const admin=()=>profile?.role==='admin'&&profile?.approved;
const err=e=>e?.message||String(e);
async function all(table){let rows=[];for(let i=0;;i+=1000){let {data:r,error}=await db.from(table).select('*').order(table==='projects'?'code':'id').range(i,i+999);if(error)throw error;rows.push(...r);if(r.length<1000)return rows;}}
async function checked(p){let {data,error}=await p;if(error)throw error;return data;}
async function load(){
 const {data:s}=await db.auth.getSession();session=s.session;
 if(!session){login();return;}
 profile=await checked(db.from('profiles').select('*').eq('id',session.user.id).single());
 if(!profile.approved){$('app').innerHTML='<div class="auth"><div class="auth-card"><h1>Acceso pendiente</h1><p>Un administrador debe aprobar tu cuenta.</p><button id="retry">Actualizar</button> <button class="ghost" id="exit">Salir</button></div></div>';$('retry').onclick=()=>boot();$('exit').onclick=signout;return;}
 const names=Object.keys(data);await Promise.all(names.map(async n=>data[n]=await all(n)));
 if(!data.projects.some(p=>p.code===pc))pc=data.projects[0]?.code||'';
 render();
}
async function boot(){try{await load();}catch(e){$('app').innerHTML='<div class="auth"><div class="auth-card"><h2>No se pudo cargar</h2><p>'+esc(err(e))+'</p><button id="retry">Reintentar</button><button class="ghost" id="exit">Salir</button></div></div>';$('retry').onclick=boot;$('exit').onclick=signout;}}
async function signout(){await db.auth.signOut();location.reload();}
function login(){
 $('app').innerHTML='<div class="auth"><div class="auth-card"><div class="mark">M</div><p class="eyebrow">PI MÉXICO · INGENIERÍA</p><h1>Control de mecánica</h1><p>Accede al registro de proyectos y planos.</p><button id="google">Continuar con Google</button><div class="divider">o con correo</div><form id="authForm"><label>Correo<input name="email" type="email" required autocomplete="email"></label><label>Contraseña<input name="password" type="password" minlength="8" required autocomplete="current-password"></label><div class="buttons"><button>Entrar</button><button type="button" class="ghost" id="signup">Crear cuenta</button></div></form><p id="authError" role="status"></p></div></div>';
 $('google').onclick=async()=>{let {error}=await db.auth.signInWithOAuth({provider:'google',options:{redirectTo:new URL('./',location.href).href}});if(error)$('authError').textContent=err(error);};
 let submit=async signup=>{let f=new FormData($('authForm')),v={email:f.get('email'),password:f.get('password')};if(!$('authForm').reportValidity())return;let r=signup?await db.auth.signUp({...v,options:{emailRedirectTo:new URL('./',location.href).href}}):await db.auth.signInWithPassword(v);if(r.error){$('authError').textContent=err(r.error);return;}if(!r.data.session){$('authError').textContent='Revisa tu correo para confirmar la cuenta.';return;}await boot();};
 $('authForm').onsubmit=e=>{e.preventDefault();submit(false);};$('signup').onclick=()=>submit(true);
}
const navs=['Consulta','Registro','Proyectos','Asignaciones','Vistas','Usuarios','Catálogos','Intercambio'];
const project=()=>data.projects.find(p=>p.code===pc);
const current=()=>data.drawings.filter(d=>d.current&&d.project_code===pc);
const assName=id=>data.assemblies.find(a=>a.id===id)?.name||'Sin conjunto';
const own=d=>admin()||d.owner_id===session.user.id;
function selectOpts(items,value){return items.map(([v,l])=>'<option value="'+esc(v)+'" '+(String(v)===String(value)?'selected':'')+'>'+esc(l)+'</option>').join('');}
function render(){
 $('app').innerHTML='<div class="layout"><aside><div class="brand"><div class="mark">M</div><div><strong>Control PI</strong><small>Ingeniería mecánica</small></div></div><nav>'+navs.filter(n=>!['Usuarios','Catálogos','Intercambio'].includes(n)||admin()).map(n=>'<button class="nav '+(page===n?'active':'')+'" data-page="'+n+'">'+n+'</button>').join('')+'</nav><div class="profile"><strong>'+esc(profile.name)+'</strong><small>'+(admin()?'Administrador':profile.role==='consultant'?'Consultor':'Ingeniero mecánico')+'</small><button class="ghost" id="logout">Cerrar sesión</button></div></aside><main><header><div><p class="eyebrow">DEPARTAMENTO DE MECÁNICA</p><h1>'+esc(page)+'</h1></div><div id="headerAction"></div></header><p id="message" role="status" hidden></p><div id="content"></div></main></div>';
 document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{page=b.dataset.page;term='';render();});$('logout').onclick=signout;
 if(page==='Consulta')dashboard();if(page==='Registro')register();if(page==='Proyectos')projects();if(page==='Asignaciones')assignments();if(page==='Vistas')views();if(page==='Usuarios')users();if(page==='Catálogos'&&admin())catalogs();if(page==='Intercambio'&&admin())exchange();
}
function message(s){if($('message')){$('message').hidden=!s;$('message').textContent=s;}}
function projectPicker(){return '<label>Proyecto / PC<select id="pc">'+selectOpts(data.projects.map(p=>[p.code,p.code+' · '+p.client]),pc)+'</select></label>';}
function bindPC(){if($('pc'))$('pc').onchange=e=>{pc=e.target.value;assembly='';render();};}
function bar(n,d){return '<div class="bar"><i style="width:'+Math.min(100,Math.max(0,n/(d||1)*100))+'%"></i></div>';}
function dashboard(){
 let p=project(),ds=current(),sets=data.assemblies.filter(a=>a.project_code===pc);
 let count=s=>ds.filter(d=>d.stage===s).length;
 let base=sets.reduce((n,a)=>n+Math.max(a.target||0,ds.filter(d=>d.assembly_id===a.id).length),0)+ds.filter(d=>!d.assembly_id).length;
 let progress=base?(count('B')*.5+count('C'))/base:0;
 let rows=sets.map(a=>{let x=ds.filter(d=>d.assembly_id===a.id),n=s=>x.filter(d=>d.stage===s).length,b=Math.max(a.target||0,x.length);return '<tr><td>'+esc(a.name)+'</td><td>'+bar(n('B')*.5+n('C'),b)+Math.round(100*(n('B')*.5+n('C'))/(b||1))+'%</td><td>'+n('C')+'</td><td>'+x.length+'</td><td>'+n('A')+'</td><td>'+n('B')+'</td><td>'+n('C')+'</td><td>'+esc(a.target??'—')+'</td></tr>';}).join('');
 $('content').innerHTML='<div class="panel"><div class="filters">'+projectPicker()+'<label>Conjunto<select id="assembly">'+selectOpts([['','Todos'],...sets.map(a=>[a.id,a.name])],assembly)+'</select></label></div>'+(p?'<div class="details"><h2>'+esc(p.title)+'</h2><span>'+esc(p.client)+' · '+esc(stages[p.status])+'</span><p>Inicio '+esc(p.start_date||'—')+' · Compromiso '+esc(p.due_date||'—')+'</p></div>':'<p>Sin proyectos disponibles.</p>')+'</div><div class="metrics">'+[['Avance',Math.round(progress*100)+'%'],['Vigentes',ds.length],['Diseño',count('A')],['Producción',count('B')],['Entregados',count('C')]].map(([k,v])=>'<div class="metric"><small>'+k+'</small><strong>'+v+'</strong></div>').join('')+'</div><div class="panel"><h2>Avance por conjunto</h2><p class="muted">A = 0% · B = 50% · C = 100%. Base: máximo entre previstos y vigentes. Tu vista incluye solo los planos autorizados.</p><div class="scroll"><table><thead><tr><th>Conjunto</th><th>Avance</th><th>Entregados</th><th>Vigentes</th><th>A</th><th>B</th><th>C</th><th>Previstos</th></tr></thead><tbody>'+rows+'</tbody></table></div></div><div class="panel"><h2>Planos vigentes</h2>'+drawingTable(ds.filter(d=>!assembly||d.assembly_id===assembly))+'</div>';
 bindPC();bindDrawings();$('assembly').onchange=e=>{assembly=e.target.value;dashboard();};
}
function drawingTable(ds){return '<div class="scroll"><table><thead><tr><th>Código</th><th>Descripción</th><th>Conjunto</th><th>Etapa</th><th>Asignado</th><th>Prioridad</th><th>Acciones</th></tr></thead><tbody>'+(ds.map(d=>'<tr><td class="code">'+esc(d.code)+'</td><td>'+esc(d.description)+'</td><td>'+esc(assName(d.assembly_id))+'</td><td><span class="pill '+esc(d.stage)+'">'+esc(stages[d.stage])+'</span></td><td>'+esc(d.assignee)+'</td><td>'+esc(d.priority)+'</td><td><button class="ghost" data-views="'+d.id+'">Vistas</button> '+(own(d)?'<button class="ghost" data-edit="'+d.id+'">Editar</button>':'')+(admin()?'<button class="danger" data-delete="'+d.id+'">Eliminar</button>':'')+'</td></tr>').join('')||'<tr><td colspan="7">Sin planos coincidentes.</td></tr>')+'</tbody></table></div>';}
function bindDrawings(){
 document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>drawingForm(data.drawings.find(d=>d.id===b.dataset.edit)));
 document.querySelectorAll('[data-views]').forEach(b=>b.onclick=()=>drawingViews(b.dataset.views));
 document.querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('¿Eliminar este plano y sus vistas?'))return;try{await checked(db.rpc('delete_drawing',{p_id:b.dataset.delete}));await load();message('Plano eliminado.');}catch(e){message(err(e));}});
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
 let sets=data.assemblies.filter(a=>a.project_code===v.project_code);
 let html=choice('PC','project_code',data.projects.map(p=>[p.code,p.code]),v.project_code)+choice('Conjunto','assembly_id',[['','Sin conjunto'],...sets.map(a=>[a.id,a.name])],v.assembly_id||'')+
 choice('Tipo','doc_type',[['PM','Plano mecánico'],['EM','Ensamble'],['PD','Distribución'],['LM','Lista de partes']],v.doc_type)+field('Clave','part_key',v.part_key,'text',true)+field('Descripción','description',v.description,'text',true)+choice('Etapa','stage',Object.entries(stages).map(([k,v])=>[k,k+' · '+v]),v.stage)+field('Revisión','revision',v.revision,'text',true)+field('Fecha de revisión','revision_date',v.revision_date,'date')+field('Fecha de estatus','status_date',v.status_date,'date');
 if(admin())html+=choice('Asignado a','assignee',[['','Sin asignar'],...data.team_members.map(m=>[m.name,m.name]),...(v.assignee&&!data.team_members.some(m=>m.name===v.assignee)?[[v.assignee,v.assignee]]:[])],v.assignee||'')+choice('Prioridad','priority',['Normal','Alta','Urgente'].map(x=>[x,x]),v.priority||'Normal');
 html+='<div class="preview" id="preview"></div>';
 form(d?'Editar plano':'Nuevo plano',html,async v=>{await checked(db.rpc('save_drawing',{p:v,p_id:d?.id||null}));});
 let f=$('form'),preview=()=>{let v=Object.fromEntries(new FormData(f));$('preview').textContent='Código: '+[v.project_code,v.doc_type,v.part_key,v.stage,v.revision].filter(Boolean).join('-');};
 f.oninput=preview;f.onchange=e=>{if(e.target.name==='project_code'){let p=e.target.value;f.elements.assembly_id.innerHTML=selectOpts([['','Sin conjunto'],...data.assemblies.filter(a=>a.project_code===p).map(a=>[a.id,a.name])],'');}preview();};preview();
}
function projects(){
 if(admin())$('headerAction').innerHTML='<button id="newProject">+ Proyecto</button>';
 $('content').innerHTML='<div class="panel scroll"><table><thead><tr><th>PC</th><th>Cliente</th><th>Proyecto</th><th>Etapa</th><th></th></tr></thead><tbody>'+data.projects.map(p=>'<tr><td class="code">'+esc(p.code)+'</td><td>'+esc(p.client)+'</td><td>'+esc(p.title)+'</td><td><span class="pill '+p.status+'">'+esc(stages[p.status])+'</span></td><td>'+(admin()?'<button class="ghost" data-project="'+esc(p.code)+'">Editar</button> <button class="ghost" data-assembly="'+esc(p.code)+'">Conjuntos</button>':'')+'</td></tr>').join('')+'</tbody></table></div>';
 if($('newProject'))$('newProject').onclick=()=>projectForm();
 document.querySelectorAll('[data-project]').forEach(b=>b.onclick=()=>projectForm(data.projects.find(p=>p.code===b.dataset.project)));
 document.querySelectorAll('[data-assembly]').forEach(b=>b.onclick=()=>{pc=b.dataset.assembly;assemblyManager();});
}
function projectForm(p={}){
 form('Proyecto',field('PC','code',p.code,'text',true)+field('Cliente','client',p.client,'text',true)+field('Proyecto','title',p.title,'text',true)+field('Descripción','description',p.description)+field('Inicio','start_date',p.start_date,'date')+field('Compromiso','due_date',p.due_date,'date')+choice('Etapa','status',Object.entries(stages),p.status||'A'),async v=>{if(p.code&&v.code!==p.code)throw Error('El PC no se puede cambiar.');v.start_date||=null;v.due_date||=null;await checked(p.code?db.from('projects').update(v).eq('code',p.code):db.from('projects').insert(v));});
}
function assemblyManager(){
 $('headerAction').innerHTML=admin()?'<button id="newAssembly">+ Conjunto</button>':'';
 $('content').innerHTML='<div class="panel"><h2>Conjuntos · '+esc(pc)+'</h2>'+data.assemblies.filter(a=>a.project_code===pc).map(a=>'<p>'+esc(a.name)+' · Meta '+esc(a.target??'—')+' '+(admin()?'<button class="ghost" data-editset="'+a.id+'">Editar</button>':'')+'</p>').join('')+'<button class="ghost" id="back">Volver a proyectos</button></div>';
 $('back').onclick=()=>render();if($('newAssembly'))$('newAssembly').onclick=()=>assemblyForm();
 document.querySelectorAll('[data-editset]').forEach(b=>b.onclick=()=>assemblyForm(data.assemblies.find(a=>a.id===b.dataset.editset)));
}
function assemblyForm(a={}){
 form('Conjunto · '+pc,field('Nombre','name',a.name,'text',true)+field('Planos previstos','target',a.target??'','number'),async v=>{v.target=v.target===''?null:Number(v.target);v.project_code=pc;await checked(a.id?db.from('assemblies').update(v).eq('id',a.id):db.from('assemblies').insert(v));});
}
function assignments(){
 let ds=current(),names=[...new Set(ds.map(d=>d.assignee||'Sin asignar'))];
 $('content').innerHTML='<div class="panel filters">'+projectPicker()+'</div><div class="panel"><h2>Asignación de planos</h2><div class="scroll"><table><thead><tr><th>Asignado a</th><th>Total</th><th>Diseño</th><th>Producción</th><th>Entrega</th></tr></thead><tbody>'+names.map(n=>{let r=ds.filter(d=>(d.assignee||'Sin asignar')===n);return '<tr><td>'+esc(n)+'</td><td>'+r.length+'</td>'+Object.keys(stages).map(s=>'<td>'+r.filter(d=>d.stage===s).length+'</td>').join('')+'</tr>';}).join('')+'</tbody></table></div></div>';bindPC();
}
function drawingViews(id){
 let d=data.drawings.find(x=>x.id===id);page='Vistas';render();let list=data.drawing_views.filter(v=>v.drawing_id===id);
 $('content').innerHTML='<div class="panel"><h2>Vistas · '+esc(d.code)+'</h2><div class="buttons">'+(own(d)?'<button id="addView">+ Vista</button>':'')+'<button class="ghost" id="back">Volver</button></div>'+list.map(v=>'<p>'+esc(v.sheet)+' · '+esc(v.content)+' · '+esc(v.scale)+' '+(own(d)?'<button class="ghost" data-view="'+v.id+'">Editar</button>':'')+'</p>').join('')+'</div>';
 $('back').onclick=()=>{page='Registro';render();};
 const edit=v=>viewForm(v||{},id,false);if($('addView'))$('addView').onclick=()=>edit();
 document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>edit(data.drawing_views.find(v=>v.id===b.dataset.view)));
}
function viewForm(v={},id=null,library=false){
 let table=library?'view_library':'drawing_views';
 form('Detalle de vista',(library?field('Plano de origen','source',v.source):'')+field('Hoja','sheet',v.sheet,'text',true)+field('Contenido','content',v.content,'text',true)+field('Escala','scale',v.scale)+field('Revisión','revision',v.revision)+field('Fecha','view_date',v.view_date,'date')+field('Dibujó','drawn_by',v.drawn_by)+field('Revisó','reviewed_by',v.reviewed_by),async r=>{r.view_date||=null;if(!library)r.drawing_id=id;await checked(v.id?db.from(table).update(r).eq('id',v.id):db.from(table).insert(r));});
}
function views(){
 if(admin())$('headerAction').innerHTML='<button id="addLib">+ Vista de biblioteca</button>';
 $('content').innerHTML='<div class="panel"><h2>Biblioteca de vistas</h2><p class="muted">Las vistas vinculadas a un plano se consultan desde su registro.</p>'+data.view_library.map(v=>'<p>'+esc(v.source)+' · Hoja '+esc(v.sheet)+' · '+esc(v.content)+' · '+esc(v.scale)+' '+(admin()?'<button class="ghost" data-lib="'+v.id+'">Editar</button>':'')+'</p>').join('')+'</div>';
 if($('addLib'))$('addLib').onclick=()=>viewForm({},null,true);
 document.querySelectorAll('[data-lib]').forEach(b=>b.onclick=()=>viewForm(data.view_library.find(v=>v.id===b.dataset.lib),null,true));
}
function catalogs(){
 if(!admin())return;
 $('headerAction').innerHTML='<button id="addMember">+ Persona</button>';
 $('content').innerHTML='<div class="panel"><h2>Personas para asignar planos</h2><p class="muted">Esta lista es independiente de los proyectos. Vincula una cuenta aprobada para habilitar la edición de los planos asignados.</p><div class="scroll"><table><thead><tr><th>Nombre</th><th>Cuenta vinculada</th><th></th></tr></thead><tbody>'+data.team_members.map(m=>'<tr><td>'+esc(m.name)+'</td><td>'+esc(data.profiles.find(p=>p.id===m.profile_id)?.name||'Sin vincular')+'</td><td><button class="ghost" data-member="'+m.id+'">Editar</button></td></tr>').join('')+'</tbody></table></div></div><div class="panel"><h2>Opciones del registro</h2><p>'+Object.entries(stages).map(([k,v])=>esc(k+' · '+v)).join(' &nbsp; / &nbsp; ')+'</p><p>PM · Plano mecánico / EM · Ensamble / PD · Distribución / LM · Lista de partes</p></div>';
 const edit=(m={})=>form('Persona del catálogo',field('Nombre','name',m.name,'text',true)+choice('Cuenta aprobada','profile_id',[['','Sin vincular'],...data.profiles.filter(p=>p.approved).map(p=>[p.id,p.name])],m.profile_id||''),async v=>{
  v.name=v.name.trim();v.profile_id||=null;
  await checked(m.id?db.from('team_members').update(v).eq('id',m.id):db.from('team_members').insert(v));
 });
 $('addMember').onclick=()=>edit();
 document.querySelectorAll('[data-member]').forEach(b=>b.onclick=()=>edit(data.team_members.find(m=>m.id===b.dataset.member)));
}
function users(){
 $('content').innerHTML='<div class="panel"><h2>Usuarios y accesos</h2><p class="muted">Cada persona debe registrarse antes de recibir acceso.</p>'+data.profiles.map(p=>'<p>'+esc(p.name)+' · '+esc(p.role)+' · '+(p.approved?'Aprobado':'Pendiente')+' <button class="ghost" data-user="'+p.id+'">Configurar</button></p>').join('')+'</div>';
 document.querySelectorAll('[data-user]').forEach(b=>b.onclick=()=>{let p=data.profiles.find(p=>p.id===b.dataset.user);form('Acceso de usuario',field('Nombre','name',p.name,'text',true)+choice('Rol','role',[['engineer','Ingeniero mecánico'],['consultant','Consultor'],['admin','Administrador']],p.role)+choice('Acceso','approved',[['true','Aprobado'],['false','Pendiente / suspendido']],String(p.approved)),async v=>{v.approved=v.approved==='true';await checked(db.from('profiles').update(v).eq('id',p.id));});});
}
boot();
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register(new URL('./sw.js',document.baseURI)).catch(()=>{}));
function exchange(){
 if(!admin())return;
 $('content').innerHTML='<div class="panel"><h2>Intercambio con Sheets</h2><p class="muted">Descarga CSV para abrir en Google Sheets o Excel. Para importar, conserva los encabezados. Los planos exportados son los vigentes.</p><div class="filters"><label>Datos<select id="tableType">'+selectOpts(Object.entries(exchangeLabels), 'projects')+'</select></label><div><button id="export">Descargar CSV</button></div></div></div><div class="panel"><h2>Importar desde CSV</h2><p>Exporta la pestaña de Sheets como CSV usando los encabezados de la plantilla descargada. Los registros coincidentes se omiten salvo que autorices actualizarlos.</p><label>Archivo CSV<input id="csvFile" type="file" accept=".csv,text/csv"></label><label class="check"><input type="checkbox" id="overwrite"> Permitir actualizar coincidencias y sustituir la revisión vigente</label><p id="previewImport" role="status"></p><button id="import" disabled>Importar filas</button></div>';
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
