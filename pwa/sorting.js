// Ordenación local de tablas. Las preferencias se guardan por cuenta y sección.
const collator=new Intl.Collator('es',{numeric:true,sensitivity:'base'});
export const compare=(a,b)=>collator.compare(String(a??''),String(b??''));
export function sortedProjects(rows){return [...rows].sort((a,b)=>compare(a.title,b.title)||compare(a.code,b.code));}
export function installSorting(getScope){
 const read=(key)=>{try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}};
 const write=(key,v)=>{try{v?localStorage.setItem(key,JSON.stringify(v)):localStorage.removeItem(key);}catch{}};
 function enhance(table){
  if(table.dataset.sortReady||!table.tHead||!table.tBodies[0])return;
  table.dataset.sortReady='1';
  let headers=[...table.tHead.rows[0].cells],scope=getScope();
  let key='control-pi-sort:'+scope.user+':'+scope.page+':'+(table.dataset.sortKey||headers.map(h=>h.textContent.trim()).join('|'));
  let state=read(key);
  if(state&&(!Number.isInteger(state.index)||state.index<0||state.index>=headers.length||!['asc','desc'].includes(state.dir)))state=null;
  let controls=[];
  const fallback=(a,b)=>compare(a.dataset.sortProject??'',b.dataset.sortProject??'')||compare(a.dataset.sortCode??a.cells[0]?.textContent,b.dataset.sortCode??b.cells[0]?.textContent);
  function apply(){
   let body=table.tBodies[0],rows=[...body.rows];
   if(rows.length===1&&rows[0].cells.length===1)return;
   rows.sort((a,b)=>{
    if(state){let av=a.cells[state.index]?.dataset.sortValue??a.cells[state.index]?.textContent??'',bv=b.cells[state.index]?.dataset.sortValue??b.cells[state.index]?.textContent??'';
     let c=compare(av.trim(),bv.trim());if(c)return state.dir==='asc'?c:-c;}
    return fallback(a,b);
   });
   rows.forEach(r=>body.appendChild(r));
   controls.forEach(({h,b,i})=>{let active=state?.index===i;h.setAttribute('aria-sort',active?(state.dir==='asc'?'ascending':'descending'):'none');b.textContent=active?(state.dir==='asc'?'↑':'↓'):'↕';b.setAttribute('aria-label','Ordenar '+h.dataset.label+(active?(state.dir==='asc'?', descendente':' ,restablecer orden'):', ascendente'));});
  }
  headers.forEach((h,i)=>{
   let label=h.textContent.trim();
   if(!label||h.hasAttribute('data-no-sort')||label==='Acciones')return;
   h.dataset.label=label;
   let b=document.createElement('button');b.type='button';b.className='sort-button';b.title='Ordenar por '+label;
   b.onclick=()=>{state=state?.index!==i?{index:i,dir:'asc'}:state.dir==='asc'?{index:i,dir:'desc'}:null;write(key,state);apply();};
   h.append(' ',b);controls.push({h,b,i});
  });
  apply();
 }
 const scan=()=>document.querySelectorAll('#content table:not([data-sort-ready])').forEach(enhance);
 let queued=false;new MutationObserver(()=>{if(!queued){queued=true;queueMicrotask(()=>{queued=false;scan();});}}).observe(document.getElementById('app'),{childList:true,subtree:true});
 scan();
}
