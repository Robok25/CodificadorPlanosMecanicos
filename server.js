import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { OAuth2Client, GoogleAuth } from 'google-auth-library';
import { google } from 'googleapis';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { isAdmin, canEdit, validateRecord, priorities } from './permissions.js';

const { GOOGLE_CLIENT_ID, SHEET_ID, ADMIN_EMAIL, SESSION_SECRET, APP_ORIGIN } = process.env;
if (!GOOGLE_CLIENT_ID || !SHEET_ID || !ADMIN_EMAIL || !SESSION_SECRET || SESSION_SECRET.length < 32 || !APP_ORIGIN) {
  console.error('Configura GOOGLE_CLIENT_ID, SHEET_ID, ADMIN_EMAIL, SESSION_SECRET (32+ caracteres) y APP_ORIGIN.');
  process.exit(1);
}
const origin = new URL(APP_ORIGIN).origin;
const adminEmail = ADMIN_EMAIL.trim().toLowerCase();
const secure = origin.startsWith('https://');
const googleLogin = new OAuth2Client(GOOGLE_CLIENT_ID);
const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/spreadsheets'] });
const sheets = google.sheets({ version: 'v4', auth });
const schemas = {
  Usuarios: ['email','name','role','active','priority'],
  Clientes: ['id','name','description','status'],
  Ordenes: ['pc','clientId','title','description','status','assignedDate','dueDate'],
  Planos: ['id','item','pc','piece','drawing','description','revision','revisionDate','process','statusDate','owner','priority','deleted','clientId']
};
const app = express();
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: { directives: {
  defaultSrc: ["'self'"], scriptSrc: ["'self'", 'https://accounts.google.com/gsi/client'],
  frameSrc: ['https://accounts.google.com'], connectSrc: ["'self'", 'https://accounts.google.com'],
  styleSrc: ["'self'", "'unsafe-inline'", 'https://accounts.google.com'],
  imgSrc: ["'self'", 'data:', 'https://lh3.googleusercontent.com']
} }, crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' } }));
app.use(express.json({limit:'32kb'}));
app.use(cookieParser());
app.use('/api', rateLimit({windowMs:60000, limit:240, standardHeaders:'draft-7', legacyHeaders:false}));
app.use('/api', (req,res,next) => {
  res.set('Cache-Control','no-store');
  if (!['GET','HEAD','OPTIONS'].includes(req.method) && req.get('Origin') !== origin) return res.status(403).json({error:'Origen no permitido.'});
  next();
});
// Serialize writes within this process. Deploy a single instance for Sheets-backed writes.
let queue = Promise.resolve();
function serial(fn) { const task = queue.then(fn); queue = task.catch(()=>{}); return task; }
async function initialize() {
  const meta = await sheets.spreadsheets.get({spreadsheetId:SHEET_ID, fields:'sheets.properties'});
  const existing = new Set(meta.data.sheets.map(s=>s.properties.title));
  const missing = Object.keys(schemas).filter(n=>!existing.has(n));
  if (missing.length) await sheets.spreadsheets.batchUpdate({spreadsheetId:SHEET_ID,requestBody:{requests:missing.map(title=>({addSheet:{properties:{title}}}))}});
  for (const [tab, keys] of Object.entries(schemas)) {
    const r = await sheets.spreadsheets.values.get({spreadsheetId:SHEET_ID,range:tab+'!1:1'});
    const header = r.data.values?.[0];
    if (!header?.length) await sheets.spreadsheets.values.update({spreadsheetId:SHEET_ID,range:tab+'!A1',valueInputOption:'RAW',requestBody:{values:[keys]}});
    else if (keys.some((k,i)=>header[i]!==k)) throw new Error('Encabezado incompatible en '+tab+'. Usa una hoja nueva o migra los datos.');
  }
}
async function rows(tab) {
  const r = await sheets.spreadsheets.values.get({spreadsheetId:SHEET_ID,range:tab+'!A2:Z'});
  return (r.data.values || []).map((row,i)=>({...Object.fromEntries(schemas[tab].map((k,j)=>[k,String(row[j]??'')])),_row:i+2})).filter(r=>r[schemas[tab][0]]);
}
async function save(tab, record, row) {
  const values = [schemas[tab].map(k=>String(record[k]??''))];
  if (row) await sheets.spreadsheets.values.update({spreadsheetId:SHEET_ID,range:tab+'!A'+row,valueInputOption:'RAW',requestBody:{values}});
  else await sheets.spreadsheets.values.append({spreadsheetId:SHEET_ID,range:tab+'!A:'+String.fromCharCode(64+schemas[tab].length),valueInputOption:'RAW',insertDataOption:'INSERT_ROWS',requestBody:{values}});
}
function fail(status,message) { return Object.assign(new Error(message),{status}); }
const route = fn => (req,res,next) => Promise.resolve(fn(req,res)).catch(next);
async function current(req) {
  let payload;
  try { payload = jwt.verify(req.cookies.session || '',SESSION_SECRET,{algorithms:['HS256'],issuer:'codificador'}); } catch { throw fail(401,'Inicia sesión con Google.'); }
  const user = (await rows('Usuarios')).find(u=>u.email===payload.email);
  if (!user || user.active!=='true') throw fail(403,'Tu acceso está pendiente de aprobación.');
  return {...user,active:true};
}
function adminOnly(user) { if (!isAdmin(user)) throw fail(403,'Se requiere permiso de administrador.'); }
app.get('/api/config',(req,res)=>res.json({clientId:GOOGLE_CLIENT_ID}));
app.post('/api/login',rateLimit({windowMs:60000,limit:20}),route(async(req,res)=>{
  let ticket;
  try { ticket=await googleLogin.verifyIdToken({idToken:req.body.credential,audience:GOOGLE_CLIENT_ID}); } catch { throw fail(401,'No se pudo verificar la cuenta de Google.'); }
  const p=ticket.getPayload();
  if (!p?.email_verified || !p.email) throw fail(401,'Cuenta sin correo verificado.');
  const email=p.email.toLowerCase();
  const user=await serial(async()=>{
    let u=(await rows('Usuarios')).find(x=>x.email===email);
    if (!u) {
      u={email,name:p.name||email,role:email===adminEmail?'admin':'engineer',active:email===adminEmail?'true':'false',priority:'Normal'};
      await save('Usuarios',u);
    }
    return u;
  });
  if (user.active!=='true') return res.status(403).json({error:'Solicitud registrada. El administrador debe aprobar tu acceso.'});
  res.cookie('session',jwt.sign({email},SESSION_SECRET,{algorithm:'HS256',issuer:'codificador',expiresIn:'8h'}),{httpOnly:true,secure,sameSite:'lax',maxAge:8*3600000,path:'/'});
  res.json({ok:true});
}));
app.post('/api/logout',(req,res)=>{res.clearCookie('session',{path:'/'});res.json({ok:true});});
app.get('/api/state',route(async(req,res)=>{
  const user=await current(req);
  const [clients,records,users,orders]=await Promise.all([rows('Clientes'),rows('Planos'),isAdmin(user)?rows('Usuarios'):Promise.resolve([]),rows('Ordenes')]);
  res.json({user:{email:user.email,name:user.name,role:user.role,priority:user.priority},clients,orders,records:records.filter(r=>r.deleted!=='true'),users:users.map(({_row,...u})=>u)});
}));
app.post('/api/clients',route(async(req,res)=>{
  const user=await current(req);adminOnly(user);
  const name=String(req.body.name||'').trim();
  if (!name || name.length>200) throw fail(400,'Nombre de cliente inválido.');
  const client={id:randomUUID(),name,description:String(req.body.description||'').slice(0,500),status:'Activo'};
  await serial(()=>save('Clientes',client));res.json(client);
}));
app.put('/api/clients/:id',route(async(req,res)=>{
  const user=await current(req);adminOnly(user);
  await serial(async()=>{
    const c=(await rows('Clientes')).find(x=>x.id===req.params.id);
    if (!c) throw fail(404,'Cliente inexistente.');
    const name=String(req.body.name||'').trim();
    if (!name || name.length>200) throw fail(400,'Nombre inválido.');
    await save('Clientes',{...c,name,description:String(req.body.description||'').slice(0,500),status:req.body.status==='Inactivo'?'Inactivo':'Activo'},c._row);
  });res.json({ok:true});
}));
app.post('/api/orders',route(async(req,res)=>{
  const user=await current(req);adminOnly(user);
  await serial(async()=>{
    const b=req.body;
    if(!['pc','clientId','title','description','status','assignedDate','dueDate'].every(k=>typeof b[k]==='string'&&b[k].trim()&&b[k].length<=500)) throw fail(400,'Completa los datos de la PC.');
    if(!(await rows('Clientes')).some(c=>c.id===b.clientId&&c.status==='Activo')) throw fail(400,'Cliente inválido.');
    const orders=await rows('Ordenes');
    const existing=orders.find(o=>o.pc.toLowerCase()===b.pc.trim().toLowerCase());
    if(existing&&!req.body.edit) throw fail(409,'La PC ya existe.');
    if(req.body.edit&&!existing) throw fail(404,'PC inexistente.');
    await save('Ordenes',Object.fromEntries(schemas.Ordenes.map(k=>[k,b[k].trim()])),existing?._row);
  });res.json({ok:true});
}));
app.post('/api/records',route(async(req,res)=>{
  const user=await current(req);const error=validateRecord(req.body);if(error) throw fail(400,error);
  const record={...Object.fromEntries(['item','pc','piece','drawing','description','revision','revisionDate','process','statusDate'].map(k=>[k,String(req.body[k]||'').trim().slice(0,500)])),id:randomUUID(),owner:user.email,priority:isAdmin(user)&&priorities.includes(req.body.priority)?req.body.priority:'Normal',deleted:'false'};
  await serial(async()=>{
    if (!(await rows('Clientes')).some(c=>c.id===req.body.clientId && c.status==='Activo')) throw fail(400,'Selecciona un cliente activo.');
    const order=(await rows('Ordenes')).find(o=>o.pc===record.pc&&o.clientId===req.body.clientId);
    if(!order) throw fail(400,'Selecciona una PC registrada para ese cliente.');
    record.clientId=req.body.clientId;
    if(isAdmin(user)&&req.body.owner) { const target=(await rows('Usuarios')).find(u=>u.email===req.body.owner&&u.active==='true'); if(!target) throw fail(400,'Asignación inválida.'); record.owner=target.email; }
    await save('Planos',record);
  });res.json(record);
}));
app.put('/api/records/:id',route(async(req,res)=>{
  const user=await current(req);
  await serial(async()=>{
    const r=(await rows('Planos')).find(x=>x.id===req.params.id&&x.deleted!=='true');
    if(!r) throw fail(404,'Registro inexistente.');
    if(!canEdit(user,r)) throw fail(403,'Solo puedes editar tus registros.');
    const error=validateRecord(req.body);if(error) throw fail(400,error);
    if (!(await rows('Clientes')).some(c=>c.id===req.body.clientId)) throw fail(400,'Cliente inválido.');
    if (!(await rows('Ordenes')).some(o=>o.pc===req.body.pc&&o.clientId===req.body.clientId)) throw fail(400,'PC inválida.');
    const next={...r,...Object.fromEntries(['pc','piece','drawing','description','revision','revisionDate','process','statusDate'].map(k=>[k,String(req.body[k]).trim()]))};
    next.item=String(req.body.item||'').slice(0,80); next.clientId=req.body.clientId;
    if(isAdmin(user)&&priorities.includes(req.body.priority)) next.priority=req.body.priority;
    if(isAdmin(user)&&req.body.owner) { const target=(await rows('Usuarios')).find(u=>u.email===req.body.owner&&u.active==='true'); if(!target) throw fail(400,'Asignación inválida.'); next.owner=target.email; }
    await save('Planos',next,r._row);
  });res.json({ok:true});
}));
app.delete('/api/records/:id',route(async(req,res)=>{
  const user=await current(req);adminOnly(user);
  await serial(async()=>{
    const r=(await rows('Planos')).find(x=>x.id===req.params.id);
    if(!r) throw fail(404,'Registro inexistente.');
    await save('Planos',{...r,deleted:'true'},r._row);
  });res.json({ok:true});
}));
app.put('/api/users/:email',route(async(req,res)=>{
  const user=await current(req);adminOnly(user);
  await serial(async()=>{
    const u=(await rows('Usuarios')).find(x=>x.email===req.params.email);
    if(!u) throw fail(404,'Usuario inexistente.');
    if(u.email===adminEmail) throw fail(400,'No se puede modificar al administrador principal.');
    if(!['admin','engineer'].includes(req.body.role)||!priorities.includes(req.body.priority)) throw fail(400,'Permisos inválidos.');
    await save('Usuarios',{...u,role:req.body.role,active:String(req.body.active===true),priority:req.body.priority},u._row);
  });res.json({ok:true});
}));
app.use(express.static(fileURLToPath(new URL('./public',import.meta.url)),{maxAge:0}));
app.use((err,req,res,next)=>{console.error(err.message);res.status(err.status||500).json({error:err.status?err.message:'Error del servidor. Revisa la conexión con Sheets.'});});
await initialize();
app.listen(process.env.PORT||8080,()=>console.log('Codificador iniciado.'));
