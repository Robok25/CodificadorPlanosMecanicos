// Intercambio manual de CSV. La autorización de escritura se valida también en Supabase.
const columns={
 projects:['code','client','title','description','start_date','due_date','status'],
 team_members:['id','name','profile_id'],
 assemblies:['id','project_code','name','target'],
 drawings:['code','project_code','assembly_id','doc_type','part_key','description','stage','revision','revision_date','status_date','owner_id','assignee','priority'],
 drawing_views:['id','drawing_code','sheet','content','scale','revision','view_date','drawn_by','reviewed_by'],
 view_library:['id','source','sheet','content','scale','revision','view_date','drawn_by','reviewed_by']
};
export const labels={projects:'Proyectos',team_members:'Personas',assemblies:'Equipos/Ensambles',drawings:'Planos vigentes',drawing_views:'Vistas de planos',view_library:'Biblioteca de vistas'};
const quote=x=>{let s=String(x??'');if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
export function csv(table,data){
 let rows=data[table].filter(r=>table!=='drawings'||r.current);
 return '\uFEFF'+[columns[table].map(quote).join(','),...rows.map(r=>columns[table].map(k=>quote(k==='drawing_code'?data.drawings.find(d=>d.id===r.drawing_id)?.code:r[k])).join(','))].join('\r\n');
}
export function parseCSV(text){
 text=text.replace(/^\uFEFF/,'');let rows=[],row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){let c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){cell+='"';i++;}else if(c==='"')quoted=false;else cell+=c;}
 else if(c==='"'&&cell==='')quoted=true;else if(c===','){row.push(cell);cell='';}else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(Boolean))rows.push(row);row=[];cell='';}else cell+=c;}
 if(quoted)throw Error('CSV con comillas sin cerrar.');row.push(cell);if(row.some(Boolean))rows.push(row);return rows;
}
export function readRows(table,text){
 let [head,...rows]=parseCSV(text);if(!head||columns[table].some(k=>!(table==='drawings'&&k==='assignee')&&!head.includes(k)))throw Error('Los encabezados no coinciden con la plantilla de '+labels[table]+'.');
 return rows.map(r=>Object.fromEntries(columns[table].map(k=>{let s=r[head.indexOf(k)]??'';return [k,/^'[=+@\-\t\r]/.test(s)?s.slice(1):s];})));
}
export function download(table,data){
 let url=URL.createObjectURL(new Blob([csv(table,data)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=table+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export async function importRows(db,table,rows,data,overwrite){
 const check=async p=>{let {error}=await p;if(error)throw error;};
 let done=0,skipped=0,errors=[];
 for(let i=0;i<rows.length;i++){
  let r={...rows[i]};
  try{
   if(table==='drawings'){
    let generated=[r.project_code,r.doc_type,r.part_key,r.stage,r.revision].join('-');
    if(generated!==r.code)throw Error('El código no coincide con sus componentes.');
    let existing=data.drawings.find(d=>d.code===r.code);
    let base=data.drawings.find(d=>d.current&&d.project_code===r.project_code&&d.doc_type===r.doc_type&&d.part_key===r.part_key);
    if(base&&!existing&&!overwrite){skipped++;continue;}
    if(existing&&!overwrite){skipped++;continue;}
    let payload=Object.fromEntries(['project_code','assembly_id','doc_type','part_key','description','stage','revision','revision_date','status_date','owner_id','assignee','priority'].map(k=>[k,r[k]||null]));
    if(!existing){delete payload.owner_id;delete payload.assignee;}
    if(!payload.owner_id)delete payload.owner_id;
    if(existing&&r.assignee)payload.assignee=r.assignee;
    await check(db.rpc('save_drawing',{p:payload,p_id:existing?.id||null}));
   }else{
    if(table==='team_members')r.profile_id||=null;
    if(table==='assemblies')r.target=r.target===''?null:Number(r.target);
    for(let k of ['start_date','due_date','view_date'])if(k in r&&!r[k])r[k]=null;
    if(table==='drawing_views'){
     let d=data.drawings.find(d=>d.code===r.drawing_code);if(!d)throw Error('Plano de origen inexistente.');
     r.drawing_id=d.id;delete r.drawing_code;
    }
    let key=table==='projects'?'code':'id';
    let existing=data[table].find(x=>x[key]&&x[key]===r[key]);
    if(existing&&!overwrite){skipped++;continue;}
    if(key==='id'&&!r.id)delete r.id;
    await check(existing?db.from(table).update(r).eq(key,r[key]):db.from(table).insert(r));
   }
   done++;
  }catch(e){errors.push('Fila '+(i+2)+': '+(e.message||e));}
 }
 return {done,skipped,errors};
}
