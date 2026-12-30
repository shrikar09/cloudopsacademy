import http from 'node:http';
import {randomBytes, scrypt, timingSafeEqual, createHash} from 'node:crypto';
import {promisify} from 'node:util';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {courses} from './catalog.js';
import {createStore} from './store.js';
const derive=promisify(scrypt);
const hashToken=t=>createHash('sha256').update(t).digest('hex');
const clean=u=>typeof u==='string' ? u.trim().toLowerCase() : '';
const fail=(status,message)=>Object.assign(new Error(message),{status});
const assets={'/':'index.html','/index.html':'index.html','/styles.css':'styles.css','/app.js':'app.js'};
const mime={'index.html':'text/html; charset=utf-8','styles.css':'text/css; charset=utf-8','app.js':'text/javascript; charset=utf-8'};
const serviceMap={auth:'auth',courses:'catalog',enrolments:'enrolment'};
const MAX_BODY=8192;
export async function createApp({store, role=process.env.SERVICE_ROLE || 'all', secure=process.env.NODE_ENV==='production'}={}) {
  store ||= await createStore();
  if(role!=='all' && store.kind!=='mongodb')throw new Error('Distributed service roles require MONGODB_URI');
  const quotas=new Map();
  const interval=setInterval(()=>{const now=Date.now();for(const [key,v] of quotas)if(v.reset<now)quotas.delete(key)},60000).unref();
  const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
  async function body(req){
    if(!/^application\/json\b/i.test(req.headers['content-type']||''))throw fail(415,'Send JSON');
    let size=0, chunks=[];
    for await(const chunk of req){size+=chunk.length;if(size>MAX_BODY)throw fail(413,'Request too large');chunks.push(chunk)}
    try{const b=JSON.parse(Buffer.concat(chunks));if(!b||typeof b!=='object'||Array.isArray(b))throw Error();return b}catch{throw fail(400,'Invalid JSON')}
  }
  function token(req){return (req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('academy_session='))?.split('=')[1]||''}
  async function user(req){const t=token(req);if(!/^[a-f0-9]{64}$/.test(t))throw fail(401,'Sign in to continue');const s=await store.get('sessions',hashToken(t));if(!s||new Date(s.expiresAt).getTime()<Date.now())throw fail(401,'Session expired');return s.user}
  function cookie(res,t,maxAge){res.setHeader('Set-Cookie','academy_session='+t+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+maxAge+(secure?'; Secure':''))}
  async function startSession(res,username){const t=randomBytes(32).toString('hex');await store.insert('sessions',{_id:hashToken(t),user:username,expiresAt:new Date(Date.now()+86400000)});cookie(res,t,86400)}
  function throttle(req){const key=req.socket.remoteAddress||'unknown';const now=Date.now();if(quotas.size>10000)throw fail(429,'Try again later');let q=quotas.get(key);if(!q||q.reset<now)q={count:0,reset:now+60000};q.count++;quotas.set(key,q);if(q.count>25)throw fail(429,'Too many requests. Try again in a minute.')}
  const server=http.createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    try{
      const path=new URL(req.url,'http://localhost').pathname, method=req.method;
      if(path==='/healthz' && method==='GET')return json(res,200,{status:'ok',service:role,storage:store.kind});
      if(path==='/readyz' && method==='GET'){await store.get('users','__health__');return json(res,200,{status:'ready'})}
      if(!path.startsWith('/api/')){
        if(role!=='all'||method!=='GET'||!assets[path])throw fail(404,'Not found');
        const file=assets[path];res.writeHead(200,{'Content-Type':mime[file],'Cache-Control':'no-cache'});return res.end(await readFile(fileURLToPath(new URL('../public/'+file,import.meta.url))));
      }
      const group=path.split('/')[2];
      if(role!=='all'&&serviceMap[group]!==role)throw fail(404,'Not found');
      if(!['GET','HEAD'].includes(method)&&req.headers.origin){
        const host=req.headers.host;
        if(!host||(new URL(req.headers.origin).host!==host&&req.headers.origin!==process.env.APP_ORIGIN))throw fail(403,'Cross-origin request rejected');
      }
      if(path==='/api/courses'&&method==='GET')return json(res,200,{courses});
      if(path==='/api/auth/register'&&method==='POST'){
        throttle(req);const input=await body(req), username=clean(input.username), password=input.password;
        if(!/^[a-z0-9_]{3,24}$/.test(username)||typeof password!=='string'||password.length<10||password.length>128)throw fail(400,'Use a 3–24 character username and a password of 10–128 characters.');
        const salt=randomBytes(16).toString('hex');const key=(await derive(password,salt,64)).toString('hex');
        if(!await store.insert('users',{_id:username,salt,key}))throw fail(409,'Username unavailable');
        await startSession(res,username);return json(res,201,{username});
      }
      if(path==='/api/auth/login'&&method==='POST'){
        throttle(req);const input=await body(req),username=clean(input.username),password=input.password;
        if(typeof password!=='string'||password.length>128||username.length>24)throw fail(401,'Invalid credentials');
        const account=await store.get('users',username), key=await derive(password,account?.salt||'invalid-account-salt',64);
        if(!account||!timingSafeEqual(key,Buffer.from(account.key,'hex')))throw fail(401,'Invalid credentials');
        await startSession(res,username);return json(res,200,{username});
      }
      if(path==='/api/auth/me'&&method==='GET')return json(res,200,{username:await user(req)});
      if(path==='/api/auth/logout'&&method==='POST'){const t=token(req);if(t)await store.remove('sessions',hashToken(t));cookie(res,'',0);return json(res,200,{ok:true})}
      if(path==='/api/enrolments'&&method==='GET'){const username=await user(req);return json(res,200,{enrolments:await store.list('enrolments',{user:username})})}
      if(path==='/api/enrolments'&&method==='POST'){const username=await user(req),input=await body(req);const course=courses.find(c=>c.id===input.courseId);if(!course)throw fail(404,'Course not found');const id=username+':'+course.id;await store.insert('enrolments',{_id:id,user:username,courseId:course.id,completed:[]});return json(res,201,{enrolment:await store.get('enrolments',id)})}
      if(path==='/api/enrolments/progress'&&method==='POST'){const username=await user(req),input=await body(req);const course=courses.find(c=>c.id===input.courseId);if(!course||!Number.isInteger(input.lesson)||input.lesson<0||input.lesson>=course.lessons.length)throw fail(400,'Invalid lesson');const result=await store.addLesson(username+':'+course.id,input.lesson);if(!result)throw fail(404,'Enrol before starting');return json(res,200,{enrolment:result})}
      throw fail(404,'Not found');
    }catch(e){if(!res.headersSent)json(res,e.status||500,{error:e.status?e.message:'Unexpected server error'});if(!e.status)console.error(JSON.stringify({event:'request_error',type:e.name}));}
  });
  server.on('close',()=>clearInterval(interval));
  return {server,store};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const {server,store}=await createApp();const port=Number(process.env.PORT||8080);
  server.listen(port,'0.0.0.0',()=>console.log(JSON.stringify({event:'listening',port,storage:store.kind})));
  const stop=()=>server.close(()=>store.close().catch(()=>{}));process.on('SIGTERM',stop);process.on('SIGINT',stop);
}
