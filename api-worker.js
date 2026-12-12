const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type,Authorization","Access-Control-Allow-Methods":"GET,POST,OPTIONS"};
const json=(x,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{...cors,"Content-Type":"application/json; charset=utf-8"}});
const pts={mosque:5,group:4,alone:2,qada:-1};
const uid=()=>crypto.randomUUID();
async function hash(s){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")}
async function passHash(pass,salt){const enc=new TextEncoder();const key=await crypto.subtle.importKey("raw",enc.encode(pass),"PBKDF2",false,["deriveBits"]);const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:enc.encode(salt),iterations:100000,hash:"SHA-256"},key,256);return [...new Uint8Array(bits)].map(x=>x.toString(16).padStart(2,"0")).join("")}
async function body(r){return await r.json()}
async function auth(req,env){const t=(req.headers.get("Authorization")||"").replace(/^Bearer /,"");if(!t)return null;const h=await hash(t);const row=await env.DB.prepare("SELECT u.id,u.name,u.batch,u.photo FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?").bind(h,Date.now()).first();return row||null}
function weekStart(){const d=new Date();const day=(d.getUTCDay()+6)%7;d.setUTCDate(d.getUTCDate()-day);return d.toISOString().slice(0,10)}
export default {async fetch(req,env){if(req.method==="OPTIONS")return new Response(null,{headers:cors});const u=new URL(req.url),p=u.pathname;
try{
if(p==="/api/register"&&req.method==="POST"){const b=await body(req);if(!b.name?.trim()||!b.password||b.password.length<4||!["1","2","3","4","5","other"].includes(b.batch))return json({error:"أكمل البيانات وتأكد أن كلمة المرور 4 أحرف على الأقل"},400);if((b.photo||"").length>700000)return json({error:"الصورة كبيرة جدًا"},400);const id=uid(),salt=uid(),ph=await passHash(b.password,salt),token=uid()+uid();await env.DB.prepare("INSERT INTO users(id,name,batch,password_salt,password_hash,photo,created_at) VALUES(?,?,?,?,?,?,?)").bind(id,b.name.trim(),b.batch,salt,ph,b.photo||"",new Date().toISOString()).run();await env.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").bind(await hash(token),id,Date.now()+2592000000).run();return json({token,user:{id,name:b.name.trim(),batch:b.batch,photo:b.photo||""}})}
if(p==="/api/login"&&req.method==="POST"){const b=await body(req),row=await env.DB.prepare("SELECT * FROM users WHERE name=? COLLATE NOCASE").bind(b.name||"").first();if(!row||await passHash(b.password||"",row.password_salt)!==row.password_hash)return json({error:"الاسم أو كلمة المرور غير صحيحة"},401);const token=uid()+uid();await env.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").bind(await hash(token),row.id,Date.now()+2592000000).run();return json({token,user:{id:row.id,name:row.name,batch:row.batch,photo:row.photo}})}
const me=await auth(req,env);if(p==="/api/me")return me?json({user:me}):json({error:"يلزم تسجيل الدخول"},401);if(!me)return json({error:"يلزم تسجيل الدخول"},401);
if(p==="/api/verify-password"&&req.method==="POST"){
 const b=await body(req);
 const row=await env.DB.prepare("SELECT password_salt,password_hash FROM users WHERE id=?").bind(me.id).first();
 if(!row||await passHash(b.password||"",row.password_salt)!==row.password_hash)return json({error:"كلمة مرور الحساب غير صحيحة"},401);
 return json({ok:true});
}
if(p==="/api/prayer"&&req.method==="POST"){const b=await body(req);if(!pts.hasOwnProperty(b.kind)||!/^\d{4}-\d{2}-\d{2}$/.test(b.date||""))return json({error:"بيانات التسجيل غير صحيحة"},400);const id=uid();await env.DB.prepare("INSERT INTO prayer_logs(id,user_id,prayer_date,kind,points,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,prayer_date) DO UPDATE SET kind=excluded.kind,points=excluded.points,created_at=excluded.created_at").bind(id,me.id,b.date,b.kind,pts[b.kind],new Date().toISOString()).run();return json({ok:true,points:pts[b.kind]})}
if(p==="/api/stats"){const scope=u.searchParams.get("scope")==="batch";const where=scope?" AND u.batch=?":"";const args=scope?[me.batch]:[];const rows=await env.DB.prepare("SELECT l.kind,COUNT(*) n FROM prayer_logs l JOIN users u ON u.id=l.user_id WHERE l.prayer_date=?"+where+" GROUP BY l.kind").bind(new Date().toISOString().slice(0,10),...args).all();const counts={mosque:0,group:0,alone:0,qada:0};for(const r of rows.results)counts[r.kind]=r.n;return json({counts,total:Object.values(counts).reduce((a,b)=>a+b,0)})}
if(p==="/api/leaderboard"){
 const scope=u.searchParams.get("scope")==="alltime"?"alltime":"week";
 const current=weekStart();
 const d=new Date(current+"T00:00:00.000Z");d.setUTCDate(d.getUTCDate()-7);const previous=d.toISOString().slice(0,10);
 // لا يُكشف ترتيب الأسبوع الجاري؛ يظهر ترتيب الأسبوع المكتمل فقط.
 const start=scope==="week"?previous:"0001-01-01";
 const end=scope==="week"?current:null;
 const sql=`SELECT u.name name,u.photo photo,SUM(l.points) score FROM users u JOIN prayer_logs l ON l.user_id=u.id WHERE l.prayer_date>=? ${end?"AND l.prayer_date<?":""} GROUP BY u.id ORDER BY score DESC LIMIT 3`;
 const rows=await env.DB.prepare(sql).bind(...(end?[start,end]:[start])).all();
 return json({scope,rows:rows.results.map((r,i)=>({rank:i+1,name:r.name,photo:r.photo||"",score:r.score||0}))});
}
if(p==="/api/my-points"){const row=await env.DB.prepare("SELECT COALESCE(SUM(points),0) total FROM prayer_logs WHERE user_id=?").bind(me.id).first();return json({points:row?.total||0})}
if(p==="/api/history"){const rows=await env.DB.prepare("SELECT prayer_date date,kind,points FROM prayer_logs WHERE user_id=? ORDER BY prayer_date DESC LIMIT 60").bind(me.id).all();return json({rows:rows.results})}
return json({error:"Not found"},404)
}catch(e){return json({error:"حدث خطأ في الخادم",detail:String(e)},500)}}};