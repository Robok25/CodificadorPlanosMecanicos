const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state=null, page='Panel principal', editing=null, kind='record';
const admin=()=>state?.user.role==='admin';
async function api(path,method='GET',body){
 const res=await fetch('/api'+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
 const data=await res.json();if(!res.ok)throw new Error(data.error||'Error de conexión');return data;
}
function notice(msg){$('notice').textContent=msg;$('notice').hidden=!msg;}
function clientName(id){return state.clients.find(c=>c.id===id)?.name||'Sin cliente';}
function opts(items,value){return items.map(([v,n])=>'<option value="'+esc(v)+'" '+(String(v)===String(value)?'selected':'')+'>'+esc(n)+'</option>').join('');}
function input(label,key,value='',type='text',required=false){return '<label>'+esc(label)+'<input name="'+key+'" type="'+type+'" value="'+esc(value)+'" '+(required?'required':'')+'></label>';}
function select(label,key,items,value){return '<label>'+esc(label)+'<select name="'+key+'">'+opts(items,value)+'</select></label>';}
async function refresh(){state=await api('/state');$('login').hidden=true;$('shell').hidden=false;render();}
function render(){
 $('userName').textContent=state.user.name;
 $('userRole').textContent=admin()?'Administrador / Editor':'Ingeniero mecánico';
 const pages=['Panel principal',...(admin()?['Clientes','Órdenes PC','Usuarios']:[])];
 $('nav').innerHTML=pages.map(p=>'<button data-page="'+esc(p)+'" class="'+(page===p?'active':'')+'">'+esc(p)+'</button>').join('');
 $('nav').querySelectorAll('button').forEach(b=>b.onclick=()=>{page=b.dataset.page;notice('');render();});
 $('pageTitle').textContent=page;$('dashboard').hidden=page!=='Panel principal';$('management').hidden=page==='Panel principal';$('newRecord').hidden=page!=='Panel principal';
 if(page==='Panel principal')renderDashboard();else renderManagement();
}
function renderDashboard(){
 const r=state.records;
 $('metrics').innerHTML=[['Planos registrados',r.length],['En diseño',r.filter(x=>x.process==='A').length],['En producción',r.filter(x=>x.process==='B').length],['Entregables',r.filter(x=>x.process==='C').length]].map(([k,v])=>'<div class="metric"><span>'+k+'</span><strong>'+v+'</strong></div>').join('');
 filter();
}
function filter(){
 if(!state)return;
 const q=$('query').value.trim().toLowerCase(), mode=$('mode').value;
 const keys=r=>mode==='client'?[clientName(r.clientId)]:mode==='code'?[r.piece,r.drawing]:[r[mode]];
 const all=[...new Set(state.records.flatMap(keys).filter(Boolean))];
 $('suggestions').innerHTML=all.filter(x=>x.toLowerCase().includes(q)).slice(0,30).map(x=>'<option value="'+esc(x)+'"></option>').join('');
 const exact=q&&all.some(x=>x.toLowerCase()===q);
 const results=state.records.filter(r=>!q||keys(r).some(x=>exact?String(x).toLowerCase()===q:String(x).toLowerCase().includes(q)));
 $('count').textContent=results.length+' registros';
 const pcs=[...new Set(results.map(r=>r.pc))];
 const order=q&&pcs.length===1?state.orders.find(o=>o.pc===pcs[0]):null;
 $('orderInfo').textContent=order?'PC '+order.pc+' · '+clientName(order.clientId)+' | '+order.title+' | '+order.description+' | '+order.status+' | Asignación: '+order.assignedDate+' | Entrega: '+order.dueDate:q&&pcs.length>1?pcs.length+' PC coincidentes':'';
 $('records').innerHTML=results.map(r=>'<tr>'+[r.item,r.pc,r.piece,r.drawing,r.description,r.revision,r.revisionDate].map(v=>'<td>'+esc(v)+'</td>').join('')+'<td><span class="process '+esc(r.process)+'">'+esc(({A:'Diseño',B:'Producción',C:'Entregable'})[r.process]||r.process)+'</span></td><td>'+esc(r.statusDate)+'</td><td>'+esc(r.owner)+'</td><td>'+esc(r.priority)+'</td><td>'+((admin()||r.owner===state.user.email)?'<button class="secondary" data-edit="'+esc(r.id)+'">Editar</button>':'')+(admin()?'<button class="danger" data-del="'+esc(r.id)+'">Eliminar</button>':'')+'</td></tr>').join('')||'<tr><td colspan="12" class="empty">Sin registros coincidentes.</td></tr>';
 $('records').querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>openEditor('record',state.records.find(r=>r.id===b.dataset.edit)));
 $('records').querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{if(confirm('¿Eliminar este registro de la lista?'))try{await api('/records/'+b.dataset.del,'DELETE');await refresh();notice('Registro eliminado.');}catch(e){notice(e.message);}});
}
function renderManagement(){
 const m=$('management');
 if(page==='Clientes'){
  m.innerHTML='<div class="panel"><div class="section-head"><h2>Clientes</h2><button id="addClient">+ Cliente</button></div>'+state.clients.map(c=>'<p>'+esc(c.name)+' · '+esc(c.status)+' <button class="secondary" data-id="'+esc(c.id)+'">Editar</button></p>').join('')+'</div>';
  $('addClient').onclick=()=>openEditor('client');
  m.querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>openEditor('client',state.clients.find(c=>c.id===b.dataset.id)));
 }else if(page==='Órdenes PC'){
  m.innerHTML='<div class="panel"><div class="section-head"><h2>Órdenes PC</h2><button id="addOrder">+ Orden</button></div>'+state.orders.map(o=>'<p>'+esc(o.pc)+' · '+esc(clientName(o.clientId))+' · '+esc(o.title)+' <button class="secondary" data-pc="'+esc(o.pc)+'">Editar</button></p>').join('')+'</div>';
  $('addOrder').onclick=()=>openEditor('order');
  m.querySelectorAll('[data-pc]').forEach(b=>b.onclick=()=>openEditor('order',state.orders.find(o=>o.pc===b.dataset.pc)));
 }else{
  m.innerHTML='<div class="panel"><h2>Usuarios y accesos</h2><p>Los nuevos usuarios solicitan acceso al iniciar sesión con Google.</p>'+state.users.map(u=>'<p>'+esc(u.name)+' · '+esc(u.email)+' · '+(u.active==='true'?'Activo':'Pendiente')+' <button class="secondary" data-email="'+esc(u.email)+'">Configurar</button></p>').join('')+'</div>';
  m.querySelectorAll('[data-email]').forEach(b=>b.onclick=()=>openEditor('user',state.users.find(u=>u.email===b.dataset.email)));
 }
}
function openEditor(type,r=null){
 kind=type;editing=r;let html='';
 if(type==='record'){
  if(!state.clients.some(c=>c.status==='Activo')){notice('Un administrador debe registrar primero un cliente activo.');return;}
  const v=r||{};
  html=input('Item','item',v.item)+select('Número de PC','pc',state.orders.map(o=>[o.pc,o.pc+' · '+clientName(o.clientId)]),v.pc)+select('Cliente','clientId',state.clients.filter(c=>c.status==='Activo'||c.id===v.clientId).map(c=>[c.id,c.name]),v.clientId)+input('Código pieza o ensamble','piece',v.piece,'text',true)+input('Código de plano','drawing',v.drawing,'text',true)+input('Descripción','description',v.description,'text',true)+input('Revisión','revision',v.revision)+input('Fecha de revisión','revisionDate',v.revisionDate,'date')+select('Proceso','process',[['A','A · Diseño'],['B','B · Producción'],['C','C · Entregable a cliente']],v.process||'A')+input('Fecha de último estatus','statusDate',v.statusDate,'date');
  if(admin())html+=select('Asignado a','owner',state.users.filter(u=>u.active==='true').map(u=>[u.email,u.name+' · '+u.email]),v.owner||state.user.email)+select('Prioridad','priority',['Normal','Alta','Urgente'].map(x=>[x,x]),v.priority||'Normal');
 }else if(type==='order'){
  html=input('Número de PC','pc',r?.pc,'text',true)+select('Cliente','clientId',state.clients.filter(c=>c.status==='Activo').map(c=>[c.id,c.name]),r?.clientId)+input('Título','title',r?.title,'text',true)+input('Descripción de la orden','description',r?.description,'text',true)+input('Estatus','status',r?.status||'En diseño','text',true)+input('Fecha de asignación','assignedDate',r?.assignedDate,'date',true)+input('Fecha de entrega','dueDate',r?.dueDate,'date',true);
  if(r)html+='<input type="hidden" name="edit" value="true"><input type="hidden" name="originalPc" value="'+esc(r.pc)+'">';
 }else if(type==='client'){
  html=input('Nombre del cliente','name',r?.name,'text',true)+input('Descripción','description',r?.description)+select('Estado','status',[['Activo','Activo'],['Inactivo','Inactivo']],r?.status||'Activo');
 }else{
  html=select('Rol','role',[['engineer','Ingeniero mecánico'],['admin','Administrador']],r.role)+select('Acceso','active',[['true','Aprobado'],['false','Pendiente / suspendido']],r.active)+select('Prioridad','priority',['Normal','Alta','Urgente'].map(x=>[x,x]),r.priority);
 }
 $('modalTitle').textContent=(r?'Editar ':'Registrar ')+({record:'plano',client:'cliente',user:'usuario',order:'orden'})[type];
 $('fields').innerHTML=html;
 if(type==='record'){const pc=$('fields').querySelector('[name="pc"]'), client=$('fields').querySelector('[name="clientId"]'); const sync=()=>{const o=state.orders.find(o=>o.pc===pc.value);if(o)client.value=o.clientId;};pc.onchange=sync;sync();client.disabled=true; }
 $('modal').showModal();
}
$('editor').onsubmit=async e=>{
 e.preventDefault();const data=Object.fromEntries(new FormData(e.target));if(kind==='record')data.clientId=state.orders.find(o=>o.pc===data.pc)?.clientId;let path,method=editing?'PUT':'POST';
 if(kind==='record')path='/records'+(editing?'/'+editing.id:'');
 if(kind==='order'){path='/orders';method='POST';if(editing&&data.pc!==editing.pc){alert('El número de PC no se puede cambiar.');return;}}
 if(kind==='client')path='/clients'+(editing?'/'+editing.id:'');
 if(kind==='user'){path='/users/'+encodeURIComponent(editing.email);data.active=data.active==='true';}
 try{await api(path,method,data);$('modal').close();await refresh();notice('Cambios guardados.');}catch(err){alert(err.message);}
};
$('close').onclick=()=>$('modal').close();$('newRecord').onclick=()=>openEditor('record');
$('query').oninput=filter;$('mode').onchange=()=>{$('query').value='';filter();};
$('logout').onclick=async()=>{await api('/logout','POST',{});location.reload();};
async function start(){
 if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
 try{await refresh();return;}catch{}
 const {clientId}=await api('/config');
 for(let i=0;i<100&&!window.google?.accounts?.id;i++)await new Promise(r=>setTimeout(r,100));
 if(!window.google?.accounts?.id){$('loginMessage').textContent='No se pudo cargar Google. Revisa tu conexión.';return;}
 google.accounts.id.initialize({client_id:clientId,callback:async response=>{
  try{await api('/login','POST',{credential:response.credential});await refresh();}catch(e){$('loginMessage').textContent=e.message;}
 }});
 google.accounts.id.renderButton($('googleButton'),{theme:'outline',size:'large',text:'signin_with'});
}
start().catch(e=>{$('loginMessage').textContent=e.message;});
