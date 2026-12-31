import { ADMIN_ASSISTANT_INSTRUCTIONS } from "./admin-assistant.js";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type,Authorization,X-Admin-Password","Access-Control-Allow-Methods":"GET,POST,OPTIONS"};
const json=(x,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{...cors,"Content-Type":"application/json; charset=utf-8"}});
const pts={mosque:10,group:5,alone:2,qada:-1};
const types=new Set(["batch","teacher","anonymous","outside","parent","women"]);
function pointsFor(kind,gender){if(gender==="female")return ({group:10,alone:5,qada:-1}[kind]??null);return ({mosque:10,group:5,alone:2,qada:-1}[kind]??null)}
function profileFromBody(b){
 const community=String(b.community||""),school=String(b.school||""),stage=String(b.stage||""),role=String(b.role||"");let gender=String(b.gender||"");const age=Number(b.age);
 if(!Number.isInteger(age)||age<5||age>100)throw new Error("أدخل السن بالسنوات من 5 إلى 100.");
 if(community==="school"){
  if(!["first","zero","teachers"].includes(school))throw new Error("اختر المدرسة أو فئة المعلمين.");
  if(school==="first"&&!["young","middle","older"].includes(stage))throw new Error("اختر المرحلة: صغار أو أواسط أو كبار.");
  if(school==="zero"&&!["batch1","batch2","batch3","batch4","batch5"].includes(stage))throw new Error("اختر الدفعة من الأولى إلى الخامسة.");
  if(school==="teachers"){if(!["male","female"].includes(gender))throw new Error("حدد معلمًا أو معلمة.");return {community,school,stage:"",role:"teacher",gender,age};}
  if(!["male","female"].includes(gender))throw new Error("حدد ولدًا أو بنتًا.");
  return {community,school,stage,role:"student",gender,age};
 }
 if(community==="family"){if(!["father","mother"].includes(role))throw new Error("اختر أبًا أو أمًا.");gender=role==="mother"?"female":"male";return {community,school:"",stage:"",role,gender,age};}
 if(community==="outside"){if(!["boy","girl","father","mother"].includes(role))throw new Error("اختر الصفة من خارج المدرسة.");gender=["girl","mother"].includes(role)?"female":"male";return {community,school:"",stage:"",role,gender,age};}
 throw new Error("اختر قسمًا صحيحًا.");
}
function legacyType(profile){if(profile.gender==="female")return "women";if(profile.community==="family")return "parent";if(profile.community==="outside")return "outside";if(profile.school==="teachers")return "teacher";return "batch";}
function profileMatches(a,b){return ["community","school","stage","role","gender","age"].every(k=>String(a[k]??"")===String(b[k]??""));}
const uid=()=>crypto.randomUUID();
async function hash(s){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")}
async function passHash(pass,salt){const enc=new TextEncoder();const key=await crypto.subtle.importKey("raw",enc.encode(pass),"PBKDF2",false,["deriveBits"]);const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:enc.encode(salt),iterations:100000,hash:"SHA-256"},key,256);return [...new Uint8Array(bits)].map(x=>x.toString(16).padStart(2,"0")).join("")}
async function body(r){return await r.json()}
async function generateAdminAssistantReply(env,history){
 if(!env.OPENAI_API_KEY)return null;
 try{
  const response=await fetch("https://api.openai.com/v1/responses",{
   method:"POST",
   headers:{"Authorization":"Bearer "+env.OPENAI_API_KEY,"Content-Type":"application/json"},
   body:JSON.stringify({
    model:env.OPENAI_MODEL||"gpt-6.3-astra",
    instructions:ADMIN_ASSISTANT_INSTRUCTIONS,
    input:history.map(m=>({role:m.sender==="user"?"user":"assistant",content:String(m.message||"")})),
    max_output_tokens:350,
    store:false
   })
  });
  if(!response.ok){console.error("Admin assistant API error",response.status,await response.text());return null}
  const data=await response.json();
  const answer=(data.output||[]).flatMap(item=>Array.isArray(item.content)?item.content:[]).filter(part=>part.type==="output_text").map(part=>part.text||"").join("\n").trim();
  return answer.slice(0,2200)||null;
 }catch(error){console.error("Admin assistant request failed",error);return null}
}
function safeEqual(a,b){a=String(a||"");b=String(b||"");let diff=a.length^b.length;const n=Math.max(a.length,b.length);for(let i=0;i<n;i++)diff|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return diff===0}
function isAdmin(req,env){let supplied=req.headers.get("X-Admin-Password")||"";try{supplied=decodeURIComponent(supplied)}catch{return false}return !!env.ADMIN_PASSWORD&&safeEqual(supplied,env.ADMIN_PASSWORD)}
async function auth(req,env){const t=(req.headers.get("Authorization")||"").replace(/^Bearer /,"");if(!t)return null;const h=await hash(t);return await env.DB.prepare("SELECT u.id,u.name,u.batch,u.photo,u.account_type,u.hide_name,p.community,p.school,p.stage,p.role,p.gender,p.age FROM sessions s JOIN users u ON u.id=s.user_id LEFT JOIN user_profiles p ON p.user_id=u.id WHERE s.token_hash=? AND s.expires_at>?").bind(h,Date.now()).first()||null}

const makeContactCode=()=>{const chars="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";const bytes=crypto.getRandomValues(new Uint8Array(10));return [...bytes].map(x=>chars[x%chars.length]).join("")};
function weekStart(){const d=new Date();const day=(d.getUTCDay()+6)%7;d.setUTCDate(d.getUTCDate()-day);return d.toISOString().slice(0,10)}
export default {async fetch(req,env){if(req.method==="OPTIONS")return new Response(null,{headers:cors});const u=new URL(req.url),p=u.pathname;try{await env.DB.prepare("CREATE TABLE IF NOT EXISTS user_profiles(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,community TEXT NOT NULL,school TEXT NOT NULL DEFAULT '',stage TEXT NOT NULL DEFAULT '',role TEXT NOT NULL,gender TEXT NOT NULL,age INTEGER NOT NULL)").run();await env.DB.prepare("CREATE TABLE IF NOT EXISTS points_adjustments(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,delta INTEGER NOT NULL,reason TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL)").run();
if(p==="/api/register"&&req.method==="POST"){
 const b=await body(req),name=(b.name||"").trim(),password=String(b.password||"");let profile;
 try{profile=profileFromBody(b)}catch(e){return json({error:e.message},400)}
 const type=legacyType(profile);
 if(password.length<4||password.length>128)return json({error:"كلمة المرور يجب أن تكون من 4 إلى 128 حرفًا."},400);
 if(!name||name.length>40)return json({error:"الاسم مطلوب ولا يتجاوز 40 حرفًا."},400);
 if((b.photo||"").length>700000)return json({error:"الصورة كبيرة جدًا"},400);
 const existing=await env.DB.prepare("SELECT id FROM users WHERE name=? COLLATE NOCASE").bind(name).first();
 if(existing)return json({error:"هذا الاسم مستخدم بالفعل. اختر اسمًا مختلفًا لتمييز الحساب."},409);
 const id=uid(),salt=uid(),ph=await passHash(password,salt),token=uid()+uid(),batch=profile.stage.startsWith("batch")?profile.stage.slice(5):"other";
 await env.DB.prepare("INSERT INTO users(id,name,batch,password_salt,password_hash,photo,created_at,account_type,hide_name) VALUES(?,?,?,?,?,?,?,?,?)").bind(id,name,batch,salt,ph,b.photo||"",new Date().toISOString(),type,b.hide_name?1:0).run();
 await env.DB.prepare("INSERT INTO user_profiles(user_id,community,school,stage,role,gender,age) VALUES(?,?,?,?,?,?,?)").bind(id,profile.community,profile.school,profile.stage,profile.role,profile.gender,profile.age).run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_contact_codes(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,code TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL)").run();
 let contactCode;for(let i=0;i<5;i++){contactCode=makeContactCode();try{await env.DB.prepare("INSERT INTO fajr_contact_codes(user_id,code,created_at) VALUES(?,?,?)").bind(id,contactCode,new Date().toISOString()).run();break}catch(e){if(i===4)throw e}}
 await env.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").bind(await hash(token),id,Date.now()+2592000000).run();
 return json({token,contactCode,user:{id,name,batch,photo:b.photo||"",account_type:type,hide_name:!!b.hide_name,...profile}});
}
if(p==="/api/login"&&req.method==="POST"){
 const b=await body(req),password=String(b.password||"");if(!password||password.length>128)return json({error:"أدخل كلمة المرور الصحيحة."},400);
 let selected;try{selected=profileFromBody(b)}catch(e){return json({error:e.message},400)}
 const matches=await env.DB.prepare("SELECT u.*,p.community,p.school,p.stage,p.role,p.gender,p.age FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id WHERE u.name=? COLLATE NOCASE").bind((b.name||"").trim()).all();
 if(!matches.results?.length)return json({error:"لم نعثر على حساب بهذا الاسم."},401);
 const verified=[];for(const candidate of matches.results){if(candidate.password_salt&&candidate.password_hash&&safeEqual(await passHash(password,candidate.password_salt),candidate.password_hash))verified.push(candidate);}
 if(!verified.length)return json({error:"كلمة المرور غير صحيحة."},401);
 if(verified.length>1)return json({error:"يوجد أكثر من حساب مطابق بهذا الاسم وكلمة المرور؛ تواصل مع الآدمن."},409);
 const row=verified[0];if(!row.gender||!profileMatches(row,selected))return json({error:"بيانات التصنيف أو السن لا تطابق الحساب. راجع القسم والمدرسة والمرحلة والنوع والسن."},403);
 const token=uid()+uid();await env.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").bind(await hash(token),row.id,Date.now()+2592000000).run();
 return json({token,user:{id:row.id,name:row.name,batch:row.batch,photo:row.photo,account_type:row.account_type||"batch",hide_name:!!row.hide_name,community:row.community,school:row.school,stage:row.stage,role:row.role,gender:row.gender,age:row.age}});
}
if(p==="/api/auth/nafahat"&&req.method==="POST"){const externalToken=(req.headers.get("Authorization")||"").replace(/^Bearer\\s+/i,"");if(!externalToken)return json({error:"لم يصل رمز جلسة نفحات."},401);const verify=await fetch("https://nafahat-0.ammarhaitham13atg-063.workers.dev/api/me",{headers:{Authorization:"Bearer "+externalToken}});const external=await verify.json().catch(()=>({}));if(!verify.ok||!external.user?.id)return json({error:external.error||"جلسة نفحات غير صالحة أو انتهت."},401);await env.DB.prepare("CREATE TABLE IF NOT EXISTS external_identities (provider TEXT NOT NULL, external_user_id TEXT NOT NULL, user_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(provider,external_user_id), UNIQUE(user_id))").run();let linked=await env.DB.prepare("SELECT u.id,u.name,u.batch,u.photo,u.account_type,u.hide_name FROM external_identities x JOIN users u ON u.id=x.user_id WHERE x.provider='nafahat' AND x.external_user_id=?").bind(String(external.user.id)).first();if(!linked){const id=uid(),token=uid()+uid(),salt=uid(),rawName=String(external.user.name||"مستخدم نفحات").trim().slice(0,40)||"مستخدم نفحات";let localName=rawName;const collision=await env.DB.prepare("SELECT id FROM users WHERE name=? COLLATE NOCASE").bind(localName).first();if(collision)localName=(rawName+" · نفحات").slice(0,40);const type=types.has(external.user.account_type)?external.user.account_type:"outside";const batch=["1","2","3","4","5","other"].includes(String(external.user.batch))?String(external.user.batch):"other";await env.DB.prepare("INSERT INTO users(id,name,batch,password_salt,password_hash,photo,created_at,account_type,hide_name) VALUES(?,?,?,?,?,?,?,?,?)").bind(id,localName,batch,salt,await passHash(uid(),salt),String(external.user.photo||"").slice(0,700000),new Date().toISOString(),type,external.user.hide_name?1:0).run();await env.DB.prepare("INSERT INTO external_identities(provider,external_user_id,user_id,created_at) VALUES('nafahat',?,?,?)").bind(String(external.user.id),id,new Date().toISOString()).run();await env.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").bind(await hash(token),id,Date.now()+2592000000).run();linked=await env.DB.prepare("SELECT id,name,batch,photo,account_type,hide_name FROM users WHERE id=?").bind(id).first();return json({token,user:linked})}const token=uid()+uid();await env.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").bind(await hash(token),linked.id,Date.now()+2592000000).run();return json({token,user:linked})}
if(p==="/api/admin/prayer-logs/reset"&&req.method==="POST"){if(!isAdmin(req,env))return json({error:"كلمة مرور الآدمن غير صحيحة."},403);await env.DB.prepare("DELETE FROM prayer_logs").run();return json({ok:true,message:"تم حذف سجلات الصلوات فقط. الحسابات والجلسات والروابط لم تتغير."})}
if(p==="/api/admin/users/list"&&req.method==="POST"){if(!isAdmin(req,env))return json({error:"كلمة مرور الصانع غير صحيحة أو لم تُضبط على الخادم"},403);const rows=await env.DB.prepare("SELECT u.id,u.name,u.batch,u.account_type,u.photo,u.created_at,p.community,p.school,p.stage,p.role,p.gender,p.age,CASE WHEN u.password_hash IS NOT NULL AND u.password_hash<>'' THEN 1 ELSE 0 END has_password,COUNT(DISTINCT l.id) logs,COALESCE((SELECT SUM(CASE WHEN p2.gender='female' THEN CASE l2.kind WHEN 'group' THEN 10 WHEN 'alone' THEN 5 WHEN 'qada' THEN -1 ELSE 0 END ELSE CASE l2.kind WHEN 'mosque' THEN 10 WHEN 'group' THEN 5 WHEN 'alone' THEN 2 WHEN 'qada' THEN -1 ELSE 0 END END) FROM prayer_logs l2 LEFT JOIN user_profiles p2 ON p2.user_id=l2.user_id WHERE l2.user_id=u.id),0)+COALESCE((SELECT SUM(delta) FROM points_adjustments pa WHERE pa.user_id=u.id),0) points FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id LEFT JOIN prayer_logs l ON l.user_id=u.id GROUP BY u.id ORDER BY u.created_at DESC,u.name COLLATE NOCASE ASC").all();const users=rows.results||[],distribution={school:users.filter(x=>x.community==="school").length,family:users.filter(x=>x.community==="family").length,outside:users.filter(x=>x.community==="outside").length};return json({users,distribution,total:users.length})}
if(p==="/api/admin/users/points"&&req.method==="POST"){if(!isAdmin(req,env))return json({error:"كلمة مرور الآدمن غير صحيحة أو لم تُضبط على الخادم"},403);const b=await body(req),id=String(b.userId||""),delta=Number(b.delta),reason=String(b.reason||"تعديل من الآدمن").trim().slice(0,160);if(!id||!Number.isInteger(delta)||delta===0||Math.abs(delta)>1000000)return json({error:"أدخل عدد نقاط صحيحًا غير صفر."},400);const target=await env.DB.prepare("SELECT id FROM users WHERE id=?").bind(id).first();if(!target)return json({error:"الحساب غير موجود."},404);await env.DB.prepare("INSERT INTO points_adjustments(id,user_id,delta,reason,created_at) VALUES(?,?,?,?,?)").bind(uid(),id,delta,reason,new Date().toISOString()).run();const base=await env.DB.prepare("SELECT COALESCE(SUM(CASE WHEN p.gender='female' THEN CASE l.kind WHEN 'group' THEN 10 WHEN 'alone' THEN 5 WHEN 'qada' THEN -1 ELSE 0 END ELSE CASE l.kind WHEN 'mosque' THEN 10 WHEN 'group' THEN 5 WHEN 'alone' THEN 2 WHEN 'qada' THEN -1 ELSE 0 END END),0) earned FROM prayer_logs l LEFT JOIN user_profiles p ON p.user_id=l.user_id WHERE l.user_id=?").bind(id).first();const adj=await env.DB.prepare("SELECT COALESCE(SUM(delta),0) total FROM points_adjustments WHERE user_id=?").bind(id).first();return json({ok:true,points:Number(base?.earned||0)+Number(adj?.total||0),message:"تم تعديل نقاط الحساب."})}
if(p==="/api/admin/users/rename"&&req.method==="POST"){if(!isAdmin(req,env))return json({error:"كلمة مرور آدمن غير صحيحة أو لم تُضبط على الخادم"},403);const b=await body(req),id=String(b.userId||""),name=String(b.name||"").trim();if(!id||!name||name.length>40)return json({error:"حدد الحساب وأدخل اسمًا صحيحًا لا يتجاوز 40 حرفًا"},400);const target=await env.DB.prepare("SELECT id FROM users WHERE id=?").bind(id).first();if(!target)return json({error:"الحساب غير موجود"},404);await env.DB.prepare("UPDATE users SET name=? WHERE id=?").bind(name,id).run();return json({ok:true,message:"تم تعديل اسم المستخدم."})}
if(p==="/api/admin/users/delete"&&req.method==="POST"){if(!isAdmin(req,env))return json({error:"كلمة مرور الصانع غير صحيحة أو لم تُضبط على الخادم"},403);const b=await body(req),id=String(b.userId||"");if(!id)return json({error:"لم يتم تحديد الحساب المراد حذفه"},400);const target=await env.DB.prepare("SELECT id,name FROM users WHERE id=?").bind(id).first();if(!target)return json({error:"الحساب غير موجود أو سبق حذفه"},404);await env.DB.batch([env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(id),env.DB.prepare("DELETE FROM prayer_logs WHERE user_id=?").bind(id),env.DB.prepare("DELETE FROM points_adjustments WHERE user_id=?").bind(id),env.DB.prepare("DELETE FROM fajr_group_encouragements WHERE from_user_id=? OR to_user_id=?").bind(id,id),env.DB.prepare("DELETE FROM fajr_group_reminders WHERE from_user_id=?").bind(id),env.DB.prepare("DELETE FROM fajr_groups WHERE creator_id=?").bind(id),env.DB.prepare("DELETE FROM users WHERE id=?").bind(id)]);return json({ok:true,message:`تم حذف حساب ${target.name||"مشارك مجهول"} نهائيًا وتسجيل خروجه من جميع الأجهزة.`})}
if(p==="/api/admin/users/delete-all"&&req.method==="POST"){if(!isAdmin(req,env))return json({error:"كلمة مرور الآدمن غير صحيحة."},403);const b=await body(req);if(b.confirmation!=="حذف جميع الحسابات")return json({error:"نص التأكيد غير صحيح."},400);const known=["fajr_group_reminders","fajr_group_encouragements","fajr_group_messages","fajr_group_members","fajr_groups","fajr_direct_messages","fajr_contacts","fajr_contact_codes","fajr_challenges","fajr_challenge_plans","fajr_admin_messages","theme_access","theme_purchases","external_identities","sessions","prayer_logs","user_profiles","users"];const found=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();const present=new Set((found.results||[]).map(x=>x.name));const statements=known.filter(x=>present.has(x)).map(x=>env.DB.prepare("DELETE FROM "+x));if(statements.length)await env.DB.batch(statements);return json({ok:true,message:"تم حذف جميع الحسابات والبيانات المرتبطة بها."})}
if(p==="/api/admin/messages/send"&&req.method==="POST"){if(!isAdmin(req,env))return json({error:"كلمة مرور الآدمن غير صحيحة."},403);const b=await body(req),userId=String(b.userId||""),message=String(b.message||"").trim();if(!userId||!message||message.length>3000)return json({error:"حدد الحساب واكتب رسالة لا تتجاوز 3000 حرف."},400);const target=await env.DB.prepare("SELECT id FROM users WHERE id=?").bind(userId).first();if(!target)return json({error:"الحساب غير موجود."},404);await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_admin_messages(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,message TEXT NOT NULL,created_at TEXT NOT NULL,read_at TEXT)").run();await env.DB.prepare("INSERT INTO fajr_admin_messages(id,user_id,message,created_at) VALUES(?,?,?,?)").bind(uid(),userId,message,new Date().toISOString()).run();return json({ok:true,message:"تم إرسال الرسالة إلى الحساب."})}
if(p==="/api/admin/users/reset-password"&&req.method==="POST"){if(!isAdmin(req,env))return json({error:"كلمة مرور الصانع غير صحيحة أو لم تُضبط على الخادم"},403);const b=await body(req),id=String(b.userId||""),password=String(b.password||"");if(!id||password.length<4)return json({error:"حدد الحساب وأدخل كلمة مرور جديدة من 4 أحرف على الأقل"},400);const target=await env.DB.prepare("SELECT id,name FROM users WHERE id=?").bind(id).first();if(!target)return json({error:"الحساب غير موجود أو سبق حذفه"},404);const salt=uid(),passwordHash=await passHash(password,salt);await env.DB.batch([env.DB.prepare("UPDATE users SET password_salt=?,password_hash=? WHERE id=?").bind(salt,passwordHash,id),env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(id)]);return json({ok:true,message:`تم تغيير كلمة مرور ${target.name||"مشارك مجهول"} وتسجيل خروجه من جميع الأجهزة.`})}
if(p==="/api/admin/duplicates/scan"&&req.method==="POST"){if(!isAdmin(req,env))return json({error:"كلمة مرور الصانع غير صحيحة أو لم تُضبط على الخادم"},403);const b=await body(req),name=(b.name||"").trim(),password=b.password||"";if(!name||!password)return json({error:"أدخل اسم الحساب وكلمة مروره"},400);const found=await env.DB.prepare("SELECT id,name,batch,account_type,created_at,photo,password_salt,password_hash FROM users WHERE name=? COLLATE NOCASE ORDER BY created_at ASC,id ASC").bind(name).all();const matches=[];for(const row of found.results){if(await passHash(password,row.password_salt)===row.password_hash)matches.push(row)}if(!matches.length)return json({error:"لم يتم العثور على حساب بهذا الاسم وكلمة المرور"},404);const keeper=matches[0];const duplicates=matches.slice(1);const logs=await env.DB.prepare("SELECT user_id,COUNT(*) count FROM prayer_logs WHERE user_id IN ("+matches.map(()=>"?").join(",")+") GROUP BY user_id").bind(...matches.map(x=>x.id)).all();const logCounts=Object.fromEntries(logs.results.map(x=>[x.user_id,x.count]));return json({keeper:{id:keeper.id,name:keeper.name,batch:keeper.batch,account_type:keeper.account_type,created_at:keeper.created_at,logs:logCounts[keeper.id]||0},duplicates:duplicates.map(x=>({id:x.id,name:x.name,batch:x.batch,account_type:x.account_type,created_at:x.created_at,logs:logCounts[x.id]||0}))})}
if(p==="/api/admin/duplicates/delete"&&req.method==="POST"){if(!isAdmin(req,env))return json({error:"كلمة مرور الصانع غير صحيحة أو لم تُضبط على الخادم"},403);const b=await body(req),name=(b.name||"").trim(),password=b.password||"",ids=Array.isArray(b.deleteIds)?[...new Set(b.deleteIds.map(String))]:[];if(!name||!password||!ids.length)return json({error:"حدد حسابًا مكررًا واحدًا على الأقل"},400);const found=await env.DB.prepare("SELECT id,password_salt,password_hash FROM users WHERE name=? COLLATE NOCASE ORDER BY created_at ASC,id ASC").bind(name).all();const matches=[];for(const row of found.results){if(await passHash(password,row.password_salt)===row.password_hash)matches.push(row)}if(matches.length<2)return json({error:"لا توجد حسابات مكررة مطابقة للحذف"},404);const keeper=matches[0],allowed=new Set(matches.slice(1).map(x=>x.id));if(ids.some(id=>!allowed.has(id)))return json({error:"أحد الحسابات المحددة لا يطابق الحساب المكرر"},400);const statements=[];for(const id of ids){statements.push(env.DB.prepare("UPDATE prayer_logs SET user_id=? WHERE user_id=? AND prayer_date NOT IN (SELECT prayer_date FROM prayer_logs l JOIN users u ON u.id=l.user_id LEFT JOIN user_profiles p ON p.user_id=u.id WHERE l.user_id=?)").bind(keeper.id,id,keeper.id));statements.push(env.DB.prepare("DELETE FROM prayer_logs l JOIN users u ON u.id=l.user_id LEFT JOIN user_profiles p ON p.user_id=u.id WHERE l.user_id=?").bind(id));statements.push(env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(id));statements.push(env.DB.prepare("DELETE FROM users WHERE id=?").bind(id));}await env.DB.batch(statements);return json({ok:true,deleted:ids.length,kept:keeper.id,message:"تم حذف الحسابات المحددة ودمج سجلات صلواتها غير المتعارضة في الحساب الأقدم."})}
if(p==="/api/admin/themes/set"&&req.method==="POST"){if(!isAdmin(req,env))return json({error:"كلمة مرور الآدمن غير صحيحة."},403);const b=await body(req),userId=String(b.userId||""),theme=String(b.theme||"");if(!userId||!["purple","green","blue","copper","glass","wave"].includes(theme)||typeof b.enabled!=="boolean")return json({error:"بيانات صلاحية الثيم غير صحيحة."},400);const target=await env.DB.prepare("SELECT id FROM users WHERE id=?").bind(userId).first();if(!target)return json({error:"الحساب غير موجود."},404);await env.DB.prepare("CREATE TABLE IF NOT EXISTS theme_access (user_id TEXT NOT NULL, theme TEXT NOT NULL, created_at TEXT NOT NULL, source TEXT NOT NULL DEFAULT 'earned', PRIMARY KEY(user_id,theme))").run();const cols=await env.DB.prepare("PRAGMA table_info(theme_access)").all();if(!(cols.results||[]).some(x=>x.name==="source"))await env.DB.prepare("ALTER TABLE theme_access ADD COLUMN source TEXT NOT NULL DEFAULT 'earned'").run();if(b.enabled)await env.DB.prepare("INSERT OR IGNORE INTO theme_access(user_id,theme,created_at,source) VALUES(?,?,?,?)").bind(userId,theme,new Date().toISOString(),"admin").run();else await env.DB.prepare("DELETE FROM theme_access WHERE user_id=? AND theme=? AND source='admin'").bind(userId,theme).run();return json({ok:true,message:b.enabled?"تم فتح الثيم لهذا الحساب.":"تم إلغاء صلاحية الآدمن لهذا الثيم، مع الحفاظ على ما فُتح بالنقاط."})}
if(p==="/api/admin/themes/bulk"&&req.method==="POST"){if(!isAdmin(req,env))return json({error:"كلمة مرور الآدمن غير صحيحة."},403);const b=await body(req),userId=String(b.userId||""),action=String(b.action||"");if(!userId||!["grant_all","lock_admin"].includes(action))return json({error:"حدد الحساب والعملية المطلوبة."},400);const target=await env.DB.prepare("SELECT id FROM users WHERE id=?").bind(userId).first();if(!target)return json({error:"الحساب غير موجود."},404);await env.DB.prepare("CREATE TABLE IF NOT EXISTS theme_access (user_id TEXT NOT NULL, theme TEXT NOT NULL, created_at TEXT NOT NULL, source TEXT NOT NULL DEFAULT 'earned', PRIMARY KEY(user_id,theme))").run();const cols=await env.DB.prepare("PRAGMA table_info(theme_access)").all();if(!(cols.results||[]).some(x=>x.name==="source"))await env.DB.prepare("ALTER TABLE theme_access ADD COLUMN source TEXT NOT NULL DEFAULT 'earned'").run();const themes=["purple","green","blue","copper","glass","wave"],now=new Date().toISOString();if(action==="grant_all"){await env.DB.batch(themes.map(theme=>env.DB.prepare("INSERT OR IGNORE INTO theme_access(user_id,theme,created_at,source) VALUES(?,?,?,?)").bind(userId,theme,now,"admin")));return json({ok:true,message:"تم فتح جميع الثيمات لهذا الحساب. الثيمات المفتوحة بالنقاط بقيت كما هي."})}const pointsRow=await env.DB.prepare("SELECT COALESCE(SUM(CASE WHEN p.gender='female' THEN CASE l.kind WHEN 'group' THEN 10 WHEN 'alone' THEN 5 WHEN 'qada' THEN -1 ELSE 0 END ELSE CASE l.kind WHEN 'mosque' THEN 10 WHEN 'group' THEN 5 WHEN 'alone' THEN 2 WHEN 'qada' THEN -1 ELSE 0 END END),0) earned FROM prayer_logs l JOIN users u ON u.id=l.user_id LEFT JOIN user_profiles p ON p.user_id=u.id WHERE l.user_id=?").bind(userId).first();const earned=Number(pointsRow?.earned||0);const priceByTheme={purple:40,green:15,blue:25,copper:30,glass:75,wave:100};const result=await env.DB.prepare("DELETE FROM theme_access WHERE user_id=? AND (source='admin' OR theme IN ('purple','green','blue','copper','glass','wave') AND ? < CASE theme WHEN 'purple' THEN 40 WHEN 'green' THEN 15 WHEN 'blue' THEN 25 WHEN 'copper' THEN 30 WHEN 'glass' THEN 75 WHEN 'wave' THEN 100 ELSE 0 END)").bind(userId,earned).run();return json({ok:true,locked:result.meta?.changes||0,message:"تم قفل ثيمات الآدمن، مع الإبقاء فقط على الثيمات التي يغطي رصيد الحساب نقاط فتحها."})}

if(p==="/api/admin/chat/threads"&&req.method==="POST"){
 if(!isAdmin(req,env))return json({error:"كلمة مرور الآدمن غير صحيحة."},403);
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_admin_chat_messages(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,sender TEXT NOT NULL CHECK(sender IN ('admin','user')),message TEXT NOT NULL,created_at TEXT NOT NULL,read_at TEXT)").run();
 const rows=await env.DB.prepare("SELECT u.id user_id,u.name,u.photo,MAX(m.created_at) last_message_at,(SELECT message FROM fajr_admin_chat_messages x WHERE x.user_id=u.id ORDER BY x.created_at DESC LIMIT 1) last_message,(SELECT sender FROM fajr_admin_chat_messages x WHERE x.user_id=u.id ORDER BY x.created_at DESC LIMIT 1) last_sender,COALESCE(SUM(CASE WHEN m.sender='user' AND m.read_at IS NULL THEN 1 ELSE 0 END),0) unread FROM users u LEFT JOIN fajr_admin_chat_messages m ON m.user_id=u.id GROUP BY u.id ORDER BY CASE WHEN MAX(m.created_at) IS NULL THEN 1 ELSE 0 END, last_message_at DESC, u.name COLLATE NOCASE ASC").all();
 return json({threads:rows.results||[]});
}
if(p==="/api/admin/chat/messages"&&req.method==="POST"){
 if(!isAdmin(req,env))return json({error:"كلمة مرور الآدمن غير صحيحة."},403);
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_admin_chat_messages(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,sender TEXT NOT NULL CHECK(sender IN ('admin','user')),message TEXT NOT NULL,created_at TEXT NOT NULL,read_at TEXT)").run();
 const b=await body(req),userId=String(b.userId||""),message=String(b.message||"").trim();
 const target=await env.DB.prepare("SELECT id FROM users WHERE id=?").bind(userId).first();
 if(!target)return json({error:"الحساب غير موجود."},404);
 if(message){if(message.length>3000)return json({error:"الرسالة أطول من الحد المسموح."},400);await env.DB.prepare("INSERT INTO fajr_admin_chat_messages(id,user_id,sender,message,created_at) VALUES(?,?,'admin',?,?)").bind(uid(),userId,message,new Date().toISOString()).run();}
 await env.DB.prepare("UPDATE fajr_admin_chat_messages SET read_at=COALESCE(read_at,?) WHERE user_id=? AND sender='user'").bind(new Date().toISOString(),userId).run();
 const rows=await env.DB.prepare("SELECT id,sender,message,created_at,read_at FROM fajr_admin_chat_messages WHERE user_id=? ORDER BY created_at ASC LIMIT 300").bind(userId).all();
 return json({messages:rows.results||[]});
}
const me=await auth(req,env);

if(p==="/api/admin-chat"&&(req.method==="GET"||req.method==="POST")){
 if(!me)return json({error:"يلزم تسجيل الدخول."},401);
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_admin_chat_messages(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,sender TEXT NOT NULL CHECK(sender IN ('admin','user')),message TEXT NOT NULL,created_at TEXT NOT NULL,read_at TEXT)").run();
 if(req.method==="POST"){
  const b=await body(req),message=String(b.message||"").trim();
  if(!message||message.length>3000)return json({error:"اكتب رسالة لا تتجاوز 3000 حرف."},400);
  await env.DB.prepare("INSERT INTO fajr_admin_chat_messages(id,user_id,sender,message,created_at) VALUES(?,?,'user',?,?)").bind(uid(),me.id,message,new Date().toISOString()).run();
  if(env.OPENAI_API_KEY){
   const history=await env.DB.prepare("SELECT sender,message FROM fajr_admin_chat_messages WHERE user_id=? ORDER BY created_at DESC LIMIT 12").bind(me.id).all();
   const answer=await generateAdminAssistantReply(env,(history.results||[]).reverse());
   if(answer)await env.DB.prepare("INSERT INTO fajr_admin_chat_messages(id,user_id,sender,message,created_at) VALUES(?,?,'admin',?,?)").bind(uid(),me.id,"مساعد رجال الفجر:\\n"+answer,new Date().toISOString()).run();
  }
 }else{
  await env.DB.prepare("UPDATE fajr_admin_chat_messages SET read_at=COALESCE(read_at,?) WHERE user_id=? AND sender='admin'").bind(new Date().toISOString(),me.id).run();
 }
 const rows=await env.DB.prepare("SELECT id,sender,message,created_at,read_at FROM fajr_admin_chat_messages WHERE user_id=? ORDER BY created_at ASC LIMIT 300").bind(me.id).all();
 return json({messages:rows.results||[]});
}
if(p==="/api/chat-pins"&&(req.method==="GET"||req.method==="POST")){
 if(!me)return json({error:"يلزم تسجيل الدخول."},401);
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_contacts(owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,peer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at TEXT NOT NULL,PRIMARY KEY(owner_id,peer_id))").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_groups(id TEXT PRIMARY KEY,name TEXT NOT NULL,code TEXT NOT NULL UNIQUE,creator_id TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL)").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_group_members(group_id TEXT NOT NULL REFERENCES fajr_groups(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,role TEXT NOT NULL DEFAULT 'member',joined_at TEXT NOT NULL,PRIMARY KEY(group_id,user_id))").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_chat_pins(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,chat_type TEXT NOT NULL CHECK(chat_type IN ('direct','group')),chat_id TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,chat_type,chat_id))").run();
 if(req.method==="GET"){const rows=await env.DB.prepare("SELECT chat_type type,chat_id FROM fajr_chat_pins WHERE user_id=? ORDER BY created_at ASC").bind(me.id).all();return json({pins:rows.results||[]})}
 const b=await body(req),type=String(b.type||""),id=String(b.id||""),pinned=!!b.pinned;
 if(!["direct","group"].includes(type)||!id||id.length>128)return json({error:"بيانات تثبيت المحادثة غير صحيحة."},400);
 const allowed=type==="direct"?await env.DB.prepare("SELECT 1 ok FROM fajr_contacts WHERE owner_id=? AND peer_id=?").bind(me.id,id).first():await env.DB.prepare("SELECT 1 ok FROM fajr_group_members WHERE user_id=? AND group_id=?").bind(me.id,id).first();
 if(!allowed)return json({error:"هذه المحادثة ليست ضمن حسابك."},403);
 if(pinned)await env.DB.prepare("INSERT OR IGNORE INTO fajr_chat_pins(user_id,chat_type,chat_id,created_at) VALUES(?,?,?,?)").bind(me.id,type,id,new Date().toISOString()).run();
 else await env.DB.prepare("DELETE FROM fajr_chat_pins WHERE user_id=? AND chat_type=? AND chat_id=?").bind(me.id,type,id).run();
 return json({ok:true,pinned});
}

if(p==="/api/themes/access"&&(req.method==="GET"||req.method==="POST")){
 if(!me)return json({error:"يلزم تسجيل الدخول."},401);
 const prices={purple:40,green:15,blue:25,copper:30,glass:75,wave:100};
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS theme_access (user_id TEXT NOT NULL, theme TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(user_id,theme))").run();
 if(req.method==="GET"){
  const rows=await env.DB.prepare("SELECT theme FROM theme_access WHERE user_id=?").bind(me.id).all();
  return json({themes:(rows.results||[]).map(x=>x.theme)});
 }
 const b=await body(req),theme=String(b.theme||"");
 if(!Object.prototype.hasOwnProperty.call(prices,theme))return json({error:"الثيم غير محدد."},400);
 const existing=await env.DB.prepare("SELECT theme FROM theme_access WHERE user_id=? AND theme=?").bind(me.id,theme).first();
 if(existing)return json({ok:true,unlocked:true,alreadyUnlocked:true});
 const row=await env.DB.prepare("SELECT COALESCE(SUM(CASE WHEN p.gender='female' THEN CASE l.kind WHEN 'group' THEN 10 WHEN 'alone' THEN 5 WHEN 'qada' THEN -1 ELSE 0 END ELSE CASE l.kind WHEN 'mosque' THEN 10 WHEN 'group' THEN 5 WHEN 'alone' THEN 2 WHEN 'qada' THEN -1 ELSE 0 END END),0) earned FROM prayer_logs l JOIN users u ON u.id=l.user_id LEFT JOIN user_profiles p ON p.user_id=u.id WHERE l.user_id=?").bind(me.id).first();
 const points=Number(row?.earned||0),required=prices[theme],missing=Math.max(0,required-points);
 if(missing>0)return json({error:"هذا الثيم غير متاح حاليًا. تحتاج إلى "+missing+" نقطة إضافية حتى تستطيع فتح هذا الثيم.",points,required,missing},403);
 await env.DB.prepare("INSERT OR IGNORE INTO theme_access(user_id,theme,created_at) VALUES(?,?,?)").bind(me.id,theme,new Date().toISOString()).run();
 return json({ok:true,unlocked:true,points,required});
}if(p==="/api/admin-messages"&&(req.method==="GET"||req.method==="POST")){if(!me)return json({error:"يلزم تسجيل الدخول."},401);await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_admin_messages(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,message TEXT NOT NULL,created_at TEXT NOT NULL,read_at TEXT)").run();if(req.method==="POST"){const b=await body(req),id=String(b.id||"");if(!id)return json({error:"الرسالة غير محددة."},400);await env.DB.prepare("UPDATE fajr_admin_messages SET read_at=? WHERE id=? AND user_id=? AND read_at IS NULL").bind(new Date().toISOString(),id,me.id).run();return json({ok:true})}const rows=await env.DB.prepare("SELECT id,message,created_at,read_at FROM fajr_admin_messages WHERE user_id=? ORDER BY created_at DESC LIMIT 100").bind(me.id).all();return json({messages:rows.results||[]})}if(p==="/api/theme/access"&&req.method==="GET"){if(!me)return json({error:"يلزم تسجيل الدخول"},401);return json({themes:["ivory","purple","green","blue","copper","glass","wave"]})}if(p==="/api/theme/purchase"&&req.method==="POST"){if(!me)return json({error:"يلزم تسجيل الدخول"},401);const b=await body(req),theme=String(b.theme||""),themes=["ivory","purple","green","blue","copper","glass","wave"];if(!themes.includes(theme))return json({error:"هذا الثيم غير متاح."},400);return json({ok:true,owned:true,alreadyOwned:false,themes:[theme],charged:0})}if(p==="/api/me")return me?json({user:me}):json({error:"يلزم تسجيل الدخول"},401);if(!me)return json({error:"يلزم تسجيل الدخول"},401);
if(p==="/api/me/update"&&req.method==="POST"){
 const b=await body(req),name=String(b.name||"").trim(),photo=String(b.photo||"");let profile;
 try{profile=profileFromBody(b)}catch(e){return json({error:e.message},400)}
 if(!name||name.length>40)return json({error:"الاسم مطلوب ولا يتجاوز 40 حرفًا"},400);
 if(photo.length>700000)return json({error:"الصورة كبيرة جدًا"},400);
 const type=legacyType(profile),batch=profile.stage.startsWith("batch")?profile.stage.slice(5):"other";
 await env.DB.prepare("UPDATE users SET name=?,batch=?,account_type=?,hide_name=?,photo=? WHERE id=?").bind(name,batch,type,b.hide_name?1:0,photo,me.id).run();
 await env.DB.prepare("INSERT INTO user_profiles(user_id,community,school,stage,role,gender,age) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET community=excluded.community,school=excluded.school,stage=excluded.stage,role=excluded.role,gender=excluded.gender,age=excluded.age").bind(me.id,profile.community,profile.school,profile.stage,profile.role,profile.gender,profile.age).run();
 const updated=await env.DB.prepare("SELECT u.id,u.name,u.batch,u.photo,u.account_type,u.hide_name,p.community,p.school,p.stage,p.role,p.gender,p.age FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id WHERE u.id=?").bind(me.id).first();
 return json({ok:true,user:updated});
}
if(p==="/api/me/delete"&&req.method==="POST"){await env.DB.batch([env.DB.prepare("DELETE FROM prayer_logs l JOIN users u ON u.id=l.user_id LEFT JOIN user_profiles p ON p.user_id=u.id WHERE l.user_id=?").bind(me.id),env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(me.id),env.DB.prepare("DELETE FROM users WHERE id=?").bind(me.id)]);return json({ok:true,message:"تم حذف الحساب."})}
if(p==="/api/prayer"&&req.method==="POST"){const b=await body(req);const earnedPoints=pointsFor(b.kind,me.gender);if(earnedPoints===null||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(b.date||""))return json({error:me.gender==="female"?"اختاري الجماعة أو المنفرد أو القضاء؛ لا يوجد خيار صلاة المسجد في حساب النساء.":"بيانات التسجيل غير صحيحة"},400);await env.DB.prepare("INSERT INTO prayer_logs(id,user_id,prayer_date,kind,points,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,prayer_date) DO UPDATE SET kind=excluded.kind,points=excluded.points,created_at=excluded.created_at").bind(uid(),me.id,b.date,b.kind,earnedPoints,new Date().toISOString()).run();return json({ok:true,points:earnedPoints})}

if(p==="/api/challenge"&&(req.method==="GET"||req.method==="POST")){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_challenges(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,start_date TEXT NOT NULL,created_at TEXT NOT NULL)").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_challenge_plans(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,plan_name TEXT NOT NULL,days_count INTEGER NOT NULL,min_kind TEXT NOT NULL,start_date TEXT NOT NULL,created_at TEXT NOT NULL)").run();
 const todayParam=u.searchParams.get("today")||"",today=/^\d{4}-\d{2}-\d{2}$/.test(todayParam)?todayParam:new Date().toISOString().slice(0,10);
 if(req.method==="POST"){
  const b=await body(req),key=String(b.plan||"").toLowerCase();
  const presets={alone:{name:"منفرد فأعلى",days:40,min:"alone"},group:{name:"جماعة فأعلى",days:40,min:"group"},mosque:{name:"رجل من رجال الفجر",days:40,min:"mosque"}};
  const selected=presets[key]||(b.custom?{name:String(b.planName||"خطة خاصة").slice(0,35),days:Math.max(1,Math.min(120,Number(b.daysCount)||40)),min:["alone","group","mosque"].includes(b.minKind)?b.minKind:"mosque"}:null);
  if(selected){
   const old=await env.DB.prepare("SELECT plan_name,days_count,min_kind,start_date FROM fajr_challenge_plans WHERE user_id=?").bind(me.id).first();
   const samePlan=!!old&&old.plan_name===selected.name&&Number(old.days_count)===Number(selected.days)&&old.min_kind===selected.min;
   const startDate=samePlan?old.start_date:today;
   await env.DB.prepare("INSERT INTO fajr_challenge_plans(user_id,plan_name,days_count,min_kind,start_date,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET plan_name=excluded.plan_name,days_count=excluded.days_count,min_kind=excluded.min_kind,start_date=excluded.start_date,created_at=excluded.created_at").bind(me.id,selected.name,selected.days,selected.min,startDate,new Date().toISOString()).run();
  }else if(b.restart){await env.DB.prepare("UPDATE fajr_challenge_plans SET start_date=?,created_at=? WHERE user_id=?").bind(today,new Date().toISOString(),me.id).run();}
 }
 let plan=await env.DB.prepare("SELECT plan_name,days_count,min_kind,start_date FROM fajr_challenge_plans WHERE user_id=?").bind(me.id).first();
 if(!plan){const old=await env.DB.prepare("SELECT start_date FROM fajr_challenges WHERE user_id=?").bind(me.id).first();const startDate=old?.start_date||today;plan={plan_name:"رجل من رجال الفجر",days_count:40,min_kind:"mosque",start_date:startDate};await env.DB.prepare("INSERT INTO fajr_challenge_plans(user_id,plan_name,days_count,min_kind,start_date,created_at) VALUES(?,?,?,?,?,?)").bind(me.id,plan.plan_name,plan.days_count,plan.min_kind,plan.start_date,new Date().toISOString()).run();}
 const startDate=plan.start_date,daysCount=Math.max(1,Math.min(120,Number(plan.days_count)||40)),startDay=new Date(startDate+"T00:00:00.000Z"),endDate=new Date(startDay.getTime()+daysCount*86400000).toISOString().slice(0,10);
 const rows=await env.DB.prepare("SELECT prayer_date,kind FROM prayer_logs l JOIN users u ON u.id=l.user_id LEFT JOIN user_profiles p ON p.user_id=u.id WHERE l.user_id=? AND prayer_date>=? AND prayer_date<?").bind(me.id,startDate,endDate).all(),kindMap=Object.fromEntries((rows.results||[]).map(x=>[x.prayer_date,x.kind]));
 const allowed=plan.min_kind==="mosque"?["mosque"]:plan.min_kind==="group"?["group","mosque"]:["alone","group","mosque"];
 const days=Array.from({length:daysCount},(_,i)=>{const d=new Date(startDay);d.setUTCDate(d.getUTCDate()+i);const date=d.toISOString().slice(0,10),kind=kindMap[date]||null;return {day:i+1,date,kind,done:!!kind&&allowed.includes(kind)}});
 const done=days.filter(x=>x.done).length;let streak=0;for(let i=days.length-1;i>=0;i--){if(days[i].date>today)continue;if(days[i].date===today&&!days[i].done)continue;if(days[i].done)streak++;else break;}
 let best=0,current=0;for(const d of days){if(d.done){current++;best=Math.max(best,current)}else current=0;}
 const completed=days.every(d=>d.done),failed=days.some(d=>d.date<today&&!d.done),elapsed=Math.max(0,Math.min(daysCount,Math.floor((new Date(today+"T00:00:00.000Z")-startDay)/86400000)+1));
 return json({startDate,today,planName:plan.plan_name,minKind:plan.min_kind,daysCount,days,done,elapsed,streak,best,completed,failed,remaining:Math.max(0,daysCount-done),badge:completed?"وسام الملتزم الفجري":null});
}
if(p==="/api/groups"&&(req.method==="GET"||req.method==="POST")){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_groups(id TEXT PRIMARY KEY,name TEXT NOT NULL,code TEXT NOT NULL UNIQUE,creator_id TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL)").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_group_members(group_id TEXT NOT NULL REFERENCES fajr_groups(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,role TEXT NOT NULL DEFAULT 'member',joined_at TEXT NOT NULL,PRIMARY KEY(group_id,user_id))").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_group_messages(id TEXT PRIMARY KEY,group_id TEXT NOT NULL REFERENCES fajr_groups(id) ON DELETE CASCADE,sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,message TEXT NOT NULL,created_at TEXT NOT NULL)").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_contacts(owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,peer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at TEXT NOT NULL,PRIMARY KEY(owner_id,peer_id))").run();
 if(req.method==="POST"){
  const b=await body(req),name=String(b.name||"").trim().slice(0,40),memberIds=[...new Set((Array.isArray(b.memberIds)?b.memberIds:[]).map(x=>String(x)).filter(x=>x&&x!==me.id))];
  if(name.length<2)return json({error:"اسم المجموعة يجب أن يكون حرفين على الأقل."},400);
  if(memberIds.length<1)return json({error:"اختر شخصًا واحدًا على الأقل من جهات اتصالك."},400);
  if(memberIds.length>49)return json({error:"الحد الأقصى للمجموعة 50 عضوًا شاملًا المنشئ."},400);
  const placeholders=memberIds.map(()=>"?").join(",");
  const valid=await env.DB.prepare("SELECT peer_id FROM fajr_contacts WHERE owner_id=? AND peer_id IN ("+placeholders+")").bind(me.id,...memberIds).all();
  if((valid.results||[]).length!==memberIds.length)return json({error:"يمكنك إضافة الأشخاص الذين أضفتهم إلى جهات اتصالك فقط."},403);
  const id=uid(),code=uid().replace(/-/g,"").slice(0,6).toUpperCase(),now=new Date().toISOString();
  const statements=[env.DB.prepare("INSERT INTO fajr_groups(id,name,code,creator_id,created_at) VALUES(?,?,?,?,?)").bind(id,name,code,me.id,now),env.DB.prepare("INSERT INTO fajr_group_members(group_id,user_id,role,joined_at) VALUES(?,?,'owner',?)").bind(id,me.id,now),...memberIds.map(memberId=>env.DB.prepare("INSERT INTO fajr_group_members(group_id,user_id,role,joined_at) VALUES(?,?,'member',?)").bind(id,memberId,now))];
  await env.DB.batch(statements);
  return json({ok:true,id,name,member_count:memberIds.length+1});
 }
 const rows=await env.DB.prepare("SELECT g.id,g.name,g.creator_id,gm.role,(SELECT COUNT(*) FROM fajr_group_members x WHERE x.group_id=g.id) member_count,(SELECT m.message FROM fajr_group_messages m WHERE m.group_id=g.id ORDER BY m.created_at DESC LIMIT 1) last_message,(SELECT m.created_at FROM fajr_group_messages m WHERE m.group_id=g.id ORDER BY m.created_at DESC LIMIT 1) last_message_at FROM fajr_groups g JOIN fajr_group_members gm ON gm.group_id=g.id WHERE gm.user_id=? ORDER BY COALESCE(last_message_at,g.created_at) DESC").bind(me.id).all();
 return json({groups:rows.results||[]});
}
if(p==="/api/contacts"&&req.method==="GET"){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_contacts(owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,peer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at TEXT NOT NULL,PRIMARY KEY(owner_id,peer_id))").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_direct_messages(id TEXT PRIMARY KEY,sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,message TEXT NOT NULL,created_at TEXT NOT NULL)").run();
 const rows=await env.DB.prepare("SELECT u.id,u.name,u.photo,c.created_at,(SELECT m.message FROM fajr_direct_messages m WHERE (m.sender_id=? AND m.recipient_id=u.id) OR (m.sender_id=u.id AND m.recipient_id=?) ORDER BY m.created_at DESC LIMIT 1) last_message,(SELECT m.created_at FROM fajr_direct_messages m WHERE (m.sender_id=? AND m.recipient_id=u.id) OR (m.sender_id=u.id AND m.recipient_id=?) ORDER BY m.created_at DESC LIMIT 1) last_message_at FROM fajr_contacts c JOIN users u ON u.id=c.peer_id WHERE c.owner_id=? ORDER BY COALESCE(last_message_at,c.created_at) DESC").bind(me.id,me.id,me.id,me.id,me.id).all();
 return json({contacts:rows.results||[]});
}
if(p==="/api/groups/add-members"&&req.method==="POST"){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_group_members(group_id TEXT NOT NULL REFERENCES fajr_groups(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,role TEXT NOT NULL DEFAULT 'member',joined_at TEXT NOT NULL,PRIMARY KEY(group_id,user_id))").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_contacts(owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,peer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at TEXT NOT NULL,PRIMARY KEY(owner_id,peer_id))").run();
 const b=await body(req),groupId=String(b.groupId||""),ids=[...new Set((Array.isArray(b.memberIds)?b.memberIds:[]).map(x=>String(x)).filter(x=>x&&x!==me.id))];
 const owner=await env.DB.prepare("SELECT 1 ok FROM fajr_group_members WHERE group_id=? AND user_id=? AND role='owner'").bind(groupId,me.id).first();
 if(!owner)return json({error:"إضافة الأعضاء متاحة لمنشئ المجموعة فقط."},403);
 if(!ids.length)return json({error:"اختر شخصًا واحدًا على الأقل."},400);
 if(ids.length>50)return json({error:"يمكنك إضافة 50 شخصًا في المرة الواحدة كحد أقصى."},400);
 const ph=ids.map(()=>"?").join(",");
 const valid=await env.DB.prepare("SELECT peer_id FROM fajr_contacts WHERE owner_id=? AND peer_id IN ("+ph+")").bind(me.id,...ids).all();
 if((valid.results||[]).length!==ids.length)return json({error:"يمكنك إضافة جهات اتصالك فقط."},403);
 const now=new Date().toISOString();
 await env.DB.batch(ids.map(id=>env.DB.prepare("INSERT OR IGNORE INTO fajr_group_members(group_id,user_id,role,joined_at) VALUES(?,?,'member',?)").bind(groupId,id,now)));
 return json({ok:true});
}
if(p==="/api/groups/join"&&req.method==="POST"){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_groups(id TEXT PRIMARY KEY,name TEXT NOT NULL,code TEXT NOT NULL UNIQUE,creator_id TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL)").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_group_members(group_id TEXT NOT NULL REFERENCES fajr_groups(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,role TEXT NOT NULL DEFAULT 'member',joined_at TEXT NOT NULL,PRIMARY KEY(group_id,user_id))").run();
 const b=await body(req),code=String(b.code||"").trim().toUpperCase(),g=await env.DB.prepare("SELECT id,name,code FROM fajr_groups WHERE code=?").bind(code).first();
 if(!g)return json({error:"كود المجموعة غير صحيح."},404);
 await env.DB.prepare("INSERT OR IGNORE INTO fajr_group_members(group_id,user_id,role,joined_at) VALUES(?,?,'member',?)").bind(g.id,me.id,new Date().toISOString()).run();
 return json({ok:true,group:g});
}
if(p==="/api/groups/leave"&&req.method==="POST"){
 const b=await body(req),id=String(b.groupId||"");
 const member=await env.DB.prepare("SELECT role FROM fajr_group_members WHERE group_id=? AND user_id=?").bind(id,me.id).first();
 if(!member)return json({error:"أنت لست عضوًا في هذه المجموعة."},404);
 if(member.role==="owner"){
  const successor=await env.DB.prepare("SELECT user_id FROM fajr_group_members WHERE group_id=? AND user_id<>? ORDER BY joined_at LIMIT 1").bind(id,me.id).first();
  if(!successor)return json({error:"لا يمكن مغادرة المجموعة وأنت آخر أعضائها؛ ستظل المجموعة محفوظة."},409);
  await env.DB.prepare("UPDATE fajr_group_members SET role='owner' WHERE group_id=? AND user_id=?").bind(id,successor.user_id).run();
 }
 await env.DB.prepare("DELETE FROM fajr_group_members WHERE group_id=? AND user_id=?").bind(id,me.id).run();
 return json({ok:true,group_preserved:true});
}
if(p==="/api/groups/detail"&&req.method==="GET"){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_groups(id TEXT PRIMARY KEY,name TEXT NOT NULL,code TEXT NOT NULL UNIQUE,creator_id TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL)").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_group_members(group_id TEXT NOT NULL REFERENCES fajr_groups(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,role TEXT NOT NULL DEFAULT 'member',joined_at TEXT NOT NULL,PRIMARY KEY(group_id,user_id))").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_group_encouragements(id TEXT PRIMARY KEY,group_id TEXT NOT NULL REFERENCES fajr_groups(id) ON DELETE CASCADE,from_user_id TEXT NOT NULL REFERENCES users(id),to_user_id TEXT NOT NULL REFERENCES users(id),message TEXT NOT NULL,created_at TEXT NOT NULL)").run();
 const id=u.searchParams.get("id")||"",today=u.searchParams.get("today")||new Date().toISOString().slice(0,10);
 const access=await env.DB.prepare("SELECT g.id,g.name,g.code,gm.role FROM fajr_groups g JOIN fajr_group_members gm ON gm.group_id=g.id WHERE g.id=? AND gm.user_id=?").bind(id,me.id).first();
 if(!access)return json({error:"المجموعة غير موجودة أو لم تنضم إليها."},404);
 const members=await env.DB.prepare("SELECT u.id,u.name,u.photo,gm.role,pl.kind,CASE WHEN pl.kind='mosque' THEN 1 ELSE 0 END attended FROM fajr_group_members gm JOIN users u ON u.id=gm.user_id LEFT JOIN prayer_logs pl ON pl.user_id=u.id AND pl.prayer_date=? WHERE gm.group_id=? ORDER BY gm.role DESC,gm.joined_at ASC").bind(today,id).all();
 const messages=await env.DB.prepare("SELECT e.message,e.created_at,f.name from_name,t.name to_name FROM fajr_group_encouragements e JOIN users f ON f.id=e.from_user_id JOIN users t ON t.id=e.to_user_id WHERE e.group_id=? ORDER BY e.created_at DESC LIMIT 8").bind(id).all();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_group_reminders(id TEXT PRIMARY KEY,group_id TEXT NOT NULL REFERENCES fajr_groups(id) ON DELETE CASCADE,from_user_id TEXT NOT NULL REFERENCES users(id),message TEXT NOT NULL,created_at TEXT NOT NULL)").run();
 const reminders=await env.DB.prepare("SELECT r.message,r.created_at,u.name from_name FROM fajr_group_reminders r JOIN users u ON u.id=r.from_user_id WHERE r.group_id=? ORDER BY r.created_at DESC LIMIT 8").bind(id).all();
 return json({group:access,members:members.results||[],messages:messages.results||[],reminders:reminders.results||[],today});
}
if(p==="/api/groups/remind"&&req.method==="POST"){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_group_reminders(id TEXT PRIMARY KEY,group_id TEXT NOT NULL REFERENCES fajr_groups(id) ON DELETE CASCADE,from_user_id TEXT NOT NULL REFERENCES users(id),message TEXT NOT NULL,created_at TEXT NOT NULL)").run();
 const b=await body(req),groupId=String(b.groupId||""),message="تذكير من "+me.name+": لنجتمع على صلاة الفجر في المسجد.";
 const member=await env.DB.prepare("SELECT 1 ok FROM fajr_group_members WHERE group_id=? AND user_id=?").bind(groupId,me.id).first();
 if(!member)return json({error:"لا يمكنك تذكير مجموعة لست عضوًا فيها."},403);
 await env.DB.prepare("INSERT INTO fajr_group_reminders(id,group_id,from_user_id,message,created_at) VALUES(?,?,?,?,?)").bind(uid(),groupId,me.id,message,new Date().toISOString()).run();
 return json({ok:true,message:"تم نشر تذكير داخل المجموعة."});
}
if(p==="/api/groups/encourage"&&req.method==="POST"){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_group_members(group_id TEXT NOT NULL REFERENCES fajr_groups(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,role TEXT NOT NULL DEFAULT 'member',joined_at TEXT NOT NULL,PRIMARY KEY(group_id,user_id))").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_group_encouragements(id TEXT PRIMARY KEY,group_id TEXT NOT NULL REFERENCES fajr_groups(id) ON DELETE CASCADE,from_user_id TEXT NOT NULL REFERENCES users(id),to_user_id TEXT NOT NULL REFERENCES users(id),message TEXT NOT NULL,created_at TEXT NOT NULL)").run();
 const b=await body(req),groupId=String(b.groupId||""),target=String(b.targetUserId||""),allowed=["أحسنت، ثبتك الله","غدًا نلتقي على الفجر","بارك الله فيك"];
 const message=allowed.includes(b.message)?b.message:allowed[0];
 const from=await env.DB.prepare("SELECT 1 ok FROM fajr_group_members WHERE group_id=? AND user_id=?").bind(groupId,me.id).first();
 const to=await env.DB.prepare("SELECT 1 ok FROM fajr_group_members WHERE group_id=? AND user_id=?").bind(groupId,target).first();
 if(!from||!to)return json({error:"لا يمكن إرسال التشجيع خارج مجموعتك."},403);
 await env.DB.prepare("INSERT INTO fajr_group_encouragements(id,group_id,from_user_id,to_user_id,message,created_at) VALUES(?,?,?,?,?,?)").bind(uid(),groupId,me.id,target,message,new Date().toISOString()).run();
 return json({ok:true});
}

if(p==="/api/contact-code"&&req.method==="GET"){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_contact_codes(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,code TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL)").run();
 let row=await env.DB.prepare("SELECT code FROM fajr_contact_codes WHERE user_id=?").bind(me.id).first();
 if(!row){let code;for(let i=0;i<5;i++){code=makeContactCode();try{await env.DB.prepare("INSERT INTO fajr_contact_codes(user_id,code,created_at) VALUES(?,?,?)").bind(me.id,code,new Date().toISOString()).run();break}catch(e){if(i===4)throw e}}row={code}}
 return json({code:row.code});
}
if(p==="/api/contact/lookup"&&req.method==="POST"){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_contact_codes(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,code TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL)").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_contacts(owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,peer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at TEXT NOT NULL,PRIMARY KEY(owner_id,peer_id))").run();
 const b=await body(req),name=String(b.name||"").trim(),code=String(b.code||"").trim().toUpperCase();
 if(!name||!/^[A-Z0-9]{10}$/.test(code))return json({error:"أدخل الاسم وكود التواصل المكوّن من 10 رموز."},400);
 const target=await env.DB.prepare("SELECT u.id,u.name,u.photo,u.batch FROM users u JOIN fajr_contact_codes c ON c.user_id=u.id WHERE u.name=? COLLATE NOCASE AND c.code=?").bind(name,code).first();
 if(!target)return json({error:"لم نجد حسابًا يطابق الاسم والكود."},404);
 if(target.id===me.id)return json({error:"هذا كود حسابك أنت."},400);
 const now=new Date().toISOString();
 await env.DB.batch([env.DB.prepare("INSERT OR IGNORE INTO fajr_contacts(owner_id,peer_id,created_at) VALUES(?,?,?)").bind(me.id,target.id,now),env.DB.prepare("INSERT OR IGNORE INTO fajr_contacts(owner_id,peer_id,created_at) VALUES(?,?,?)").bind(target.id,me.id,now)]);
 return json({ok:true,contact:{id:target.id,name:target.name,photo:target.photo||"",batch:target.batch}});
}
if(p==="/api/dm"&&(req.method==="GET"||req.method==="POST")){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_contacts(owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,peer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at TEXT NOT NULL,PRIMARY KEY(owner_id,peer_id))").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_direct_messages(id TEXT PRIMARY KEY,sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,message TEXT NOT NULL,created_at TEXT NOT NULL)").run();
 const requestBody=req.method==="POST"?await body(req):null;const peer=String(req.method==="GET"?u.searchParams.get("with")||"":requestBody.with||"");
 if(!peer||peer===me.id)return json({error:"حدد محادثة صحيحة."},400);
 const allowed=await env.DB.prepare("SELECT 1 ok FROM fajr_contacts WHERE owner_id=? AND peer_id=?").bind(me.id,peer).first();
 if(!allowed)return json({error:"ابدأ التواصل أولًا باستخدام اسم العضو وكوده السري."},403);
 if(req.method==="POST"){
  const message=String(requestBody.message||"").trim();
  if(!message||message.length>1000)return json({error:"اكتب رسالة من 1 إلى 1000 حرف."},400);
  await env.DB.prepare("INSERT INTO fajr_direct_messages(id,sender_id,recipient_id,message,created_at) VALUES(?,?,?,?,?)").bind(uid(),me.id,peer,message,new Date().toISOString()).run();
 }
 const rows=await env.DB.prepare("SELECT m.id,m.sender_id,m.recipient_id,m.message,m.created_at,u.name sender_name FROM fajr_direct_messages m JOIN users u ON u.id=m.sender_id WHERE (m.sender_id=? AND m.recipient_id=?) OR (m.sender_id=? AND m.recipient_id=?) ORDER BY m.created_at DESC LIMIT 80").bind(me.id,peer,peer,me.id).all();
 const target=await env.DB.prepare("SELECT id,name,photo FROM users WHERE id=?").bind(peer).first();
 return json({contact:target,messages:(rows.results||[]).reverse()});
}
if(p==="/api/dm/top"&&req.method==="POST"){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_contacts(owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,peer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at TEXT NOT NULL,PRIMARY KEY(owner_id,peer_id))").run();
 const b=await body(req),scope=b.scope==="week"?"week":"alltime",current=weekStart(),d=new Date(current+"T00:00:00.000Z");d.setUTCDate(d.getUTCDate()-7);const previous=d.toISOString().slice(0,10),start=scope==="week"?previous:"0001-01-01",end=scope==="week"?current:null;
 const sql="SELECT u.id FROM users u JOIN user_profiles p ON p.user_id=u.id JOIN prayer_logs l ON l.user_id=u.id WHERE l.prayer_date>=? AND "+(me.gender==="female"?"p.gender='female' ":"p.gender='male' ")+(end?"AND l.prayer_date<? ":"")+"GROUP BY u.id ORDER BY SUM(CASE WHEN p.gender='female' THEN CASE l.kind WHEN 'group' THEN 10 WHEN 'alone' THEN 5 WHEN 'qada' THEN -1 ELSE 0 END ELSE CASE l.kind WHEN 'mosque' THEN 10 WHEN 'group' THEN 5 WHEN 'alone' THEN 2 WHEN 'qada' THEN -1 ELSE 0 END END) DESC LIMIT 3";
 const top=await env.DB.prepare(sql).bind(...(end?[start,end]:[start])).all(),peer=String(b.userId||"");
 if(!peer||!top.results.some(x=>x.id===peer))return json({error:"التواصل المباشر متاح للمراكز الثلاثة الأولى فقط من لوحة الترتيب."},403);
 const now=new Date().toISOString();
 await env.DB.batch([env.DB.prepare("INSERT OR IGNORE INTO fajr_contacts(owner_id,peer_id,created_at) VALUES(?,?,?)").bind(me.id,peer,now),env.DB.prepare("INSERT OR IGNORE INTO fajr_contacts(owner_id,peer_id,created_at) VALUES(?,?,?)").bind(peer,me.id,now)]);
 return json({ok:true});
}


if(p==="/api/groups/messages"&&(req.method==="GET"||req.method==="POST")){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_group_members(group_id TEXT NOT NULL REFERENCES fajr_groups(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,role TEXT NOT NULL DEFAULT 'member',joined_at TEXT NOT NULL,PRIMARY KEY(group_id,user_id))").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS fajr_group_messages(id TEXT PRIMARY KEY,group_id TEXT NOT NULL REFERENCES fajr_groups(id) ON DELETE CASCADE,sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,message TEXT NOT NULL,created_at TEXT NOT NULL)").run();
 const b=req.method==="POST"?await body(req):null,groupId=String(req.method==="GET"?u.searchParams.get("groupId")||"":b.groupId||"");
 const member=await env.DB.prepare("SELECT 1 ok FROM fajr_group_members WHERE group_id=? AND user_id=?").bind(groupId,me.id).first();
 if(!member)return json({error:"هذه المحادثة متاحة لأعضاء المجموعة فقط."},403);
 if(req.method==="POST"){const message=String(b.message||"").trim();if(!message||message.length>1000)return json({error:"اكتب رسالة من 1 إلى 1000 حرف."},400);await env.DB.prepare("INSERT INTO fajr_group_messages(id,group_id,sender_id,message,created_at) VALUES(?,?,?,?,?)").bind(uid(),groupId,me.id,message,new Date().toISOString()).run();}
 const rows=await env.DB.prepare("SELECT m.id,m.sender_id,m.message,m.created_at,u.name sender_name FROM fajr_group_messages m JOIN users u ON u.id=m.sender_id WHERE m.group_id=? ORDER BY m.created_at DESC LIMIT 100").bind(groupId).all();
 return json({messages:(rows.results||[]).reverse()});
}

if(p==="/api/stats"){const scope=u.searchParams.get("scope")||"all",batch=u.searchParams.get("batch")||me.batch;let clause=me.gender==="female"?" AND p.gender='female'":" AND p.gender='male'",args=[];if(scope==="mine"){clause+=" AND l.user_id=?";args=[me.id]}else if(["school","family","outside"].includes(scope)){clause+=" AND p.community=?";args=[scope]}const requestedDate=u.searchParams.get("date")||new Date().toISOString().slice(0,10),selectedDate=/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)?requestedDate:new Date().toISOString().slice(0,10);const rows=await env.DB.prepare("SELECT l.kind,COUNT(*) n FROM prayer_logs l JOIN users u ON u.id=l.user_id LEFT JOIN user_profiles p ON p.user_id=u.id WHERE l.prayer_date=?"+clause+" GROUP BY l.kind").bind(selectedDate,...args).all();const counts={mosque:0,group:0,alone:0,qada:0};for(const r of rows.results)counts[r.kind]=r.n;const total=Object.values(counts).reduce((a,b)=>a+b,0),percentages={};for(const k of Object.keys(counts))percentages[k]=total?Math.round(counts[k]*100/total):0;const anchor=new Date(selectedDate+"T00:00:00.000Z"),weekStartDate=new Date(anchor);weekStartDate.setUTCDate(weekStartDate.getUTCDate()-((weekStartDate.getUTCDay()+1)%7));const chartWeekStart=weekStartDate.toISOString().slice(0,10),weekEndDate=new Date(weekStartDate);weekEndDate.setUTCDate(weekEndDate.getUTCDate()+7);const chartWeekEnd=weekEndDate.toISOString().slice(0,10);const weekRows=await env.DB.prepare("SELECT l.kind,COUNT(*) n FROM prayer_logs l JOIN users u ON u.id=l.user_id LEFT JOIN user_profiles p ON p.user_id=u.id WHERE l.prayer_date>=? AND l.prayer_date<?"+clause+" GROUP BY l.kind").bind(chartWeekStart,chartWeekEnd,...args).all();const weekCounts={mosque:0,group:0,alone:0,qada:0};for(const r of weekRows.results)weekCounts[r.kind]=r.n;const dayRows=await env.DB.prepare("SELECT l.prayer_date date,COUNT(*) n FROM prayer_logs l JOIN users u ON u.id=l.user_id LEFT JOIN user_profiles p ON p.user_id=u.id WHERE l.prayer_date>=? AND l.prayer_date<?"+clause+" GROUP BY l.prayer_date ORDER BY l.prayer_date").bind(chartWeekStart,chartWeekEnd,...args).all();const dayLabels=["السبت","الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة"],dayMap=new Map(dayRows.results.map(r=>[r.date,r.n]));const weekDays=dayLabels.map((label,i)=>{const date=new Date(weekStartDate);date.setUTCDate(date.getUTCDate()+i);const key=date.toISOString().slice(0,10);return {date:key,label,count:dayMap.get(key)||0}});const period=u.searchParams.get("period")==="month"?"month":"week";const requestedStart=u.searchParams.get("startDate")||"",requestedEnd=u.searchParams.get("endDate")||"",validRange=/^\d{4}-\d{2}-\d{2}$/.test(requestedStart)&&/^\d{4}-\d{2}-\d{2}$/.test(requestedEnd)&&requestedStart<requestedEnd;let periodStart=new Date(anchor),periodEnd;if(validRange){periodStart=new Date(requestedStart+"T00:00:00.000Z");periodEnd=new Date(requestedEnd+"T00:00:00.000Z")}else if(period==="month"){periodStart=new Date(Date.UTC(anchor.getUTCFullYear(),anchor.getUTCMonth(),1));periodEnd=new Date(Date.UTC(anchor.getUTCFullYear(),anchor.getUTCMonth()+1,1))}else{periodStart=new Date(weekStartDate);periodEnd=new Date(weekEndDate)}const periodStartKey=periodStart.toISOString().slice(0,10),periodEndKey=periodEnd.toISOString().slice(0,10);const periodRows=await env.DB.prepare("SELECT l.kind,COUNT(*) n FROM prayer_logs l JOIN users u ON u.id=l.user_id LEFT JOIN user_profiles p ON p.user_id=u.id WHERE l.prayer_date>=? AND l.prayer_date<?"+clause+" GROUP BY l.kind").bind(periodStartKey,periodEndKey,...args).all();const periodCounts={mosque:0,group:0,alone:0,qada:0};for(const r of periodRows.results)periodCounts[r.kind]=r.n;const periodDailyRows=await env.DB.prepare("SELECT l.prayer_date date,l.kind,COUNT(*) n FROM prayer_logs l JOIN users u ON u.id=l.user_id LEFT JOIN user_profiles p ON p.user_id=u.id WHERE l.prayer_date>=? AND l.prayer_date<?"+clause+" GROUP BY l.prayer_date,l.kind ORDER BY l.prayer_date").bind(periodStartKey,periodEndKey,...args).all();const dailyMap=new Map();for(const r of periodDailyRows.results||[]){if(!dailyMap.has(r.date))dailyMap.set(r.date,{mosque:0,group:0,alone:0,qada:0});dailyMap.get(r.date)[r.kind]=Number(r.n)||0;}const periodDays=[];for(let day=new Date(periodStart);day<periodEnd;day.setUTCDate(day.getUTCDate()+1)){const key=day.toISOString().slice(0,10);periodDays.push({date:key,counts:dailyMap.get(key)||{mosque:0,group:0,alone:0,qada:0}})}const mine=await env.DB.prepare("SELECT kind FROM prayer_logs WHERE user_id=? AND prayer_date=?").bind(me.id,selectedDate).first();const genderFilter=me.gender==="female"?"female":"male";const peopleRows=await env.DB.prepare("SELECT community,COUNT(*) users FROM user_profiles WHERE gender=? GROUP BY community").bind(genderFilter).all();const communityCounts={school:0,family:0,outside:0};for(const x of peopleRows.results||[])communityCounts[x.community]=x.users;const profileRows=await env.DB.prepare("SELECT community,school,stage,role,gender,COUNT(*) users FROM user_profiles WHERE gender=? GROUP BY community,school,stage,role,gender ORDER BY CASE community WHEN 'school' THEN 1 WHEN 'family' THEN 2 ELSE 3 END,CASE school WHEN 'first' THEN 1 WHEN 'zero' THEN 2 WHEN 'teachers' THEN 3 ELSE 4 END,CASE stage WHEN 'young' THEN 1 WHEN 'middle' THEN 2 WHEN 'older' THEN 3 WHEN 'batch1' THEN 1 WHEN 'batch2' THEN 2 WHEN 'batch3' THEN 3 WHEN 'batch4' THEN 4 WHEN 'batch5' THEN 5 ELSE 6 END,role").bind(genderFilter).all();const profileCounts=profileRows.results||[];return json({scope,batch,date:selectedDate,counts,total,percentages,weekDays,weekCounts,weekStart:chartWeekStart,weekEnd:chartWeekEnd,period,periodStart:periodStartKey,periodEnd:periodEndKey,periodCounts,periodDays,myKind:mine?.kind||null,communityCounts,profileCounts})}if(p==="/api/leaderboard"){const scope=u.searchParams.get("scope")==="alltime"?"alltime":"week",current=weekStart(),d=new Date(current+"T00:00:00.000Z");d.setUTCDate(d.getUTCDate()-7);const previous=d.toISOString().slice(0,10),start=scope==="week"?previous:"0001-01-01",end=scope==="week"?current:null;const sql=`SELECT u.id id,CASE WHEN u.hide_name=1 OR u.name='مشارك مجهول' THEN 'مشارك مجهول' ELSE u.name END name,u.photo photo,SUM(CASE WHEN p.gender='female' THEN CASE l.kind WHEN 'group' THEN 10 WHEN 'alone' THEN 5 WHEN 'qada' THEN -1 ELSE 0 END ELSE CASE l.kind WHEN 'mosque' THEN 10 WHEN 'group' THEN 5 WHEN 'alone' THEN 2 WHEN 'qada' THEN -1 ELSE 0 END END) score FROM users u JOIN user_profiles p ON p.user_id=u.id JOIN prayer_logs l ON l.user_id=u.id WHERE l.prayer_date>=? AND ${me.gender==="female"?"p.gender='female'":"p.gender='male'"} ${end?"AND l.prayer_date<?":""} GROUP BY u.id ORDER BY score DESC LIMIT 3`;const rows=await env.DB.prepare(sql).bind(...(end?[start,end]:[start])).all();return json({scope,rows:rows.results.map((r,i)=>({rank:i+1,name:r.name,photo:r.photo||"",score:r.score||0}))})}
if(p==="/api/my-points"){const row=await env.DB.prepare("SELECT COALESCE(SUM(CASE WHEN p.gender='female' THEN CASE l.kind WHEN 'group' THEN 10 WHEN 'alone' THEN 5 WHEN 'qada' THEN -1 ELSE 0 END ELSE CASE l.kind WHEN 'mosque' THEN 10 WHEN 'group' THEN 5 WHEN 'alone' THEN 2 WHEN 'qada' THEN -1 ELSE 0 END END),0) earned FROM prayer_logs l LEFT JOIN user_profiles p ON p.user_id=l.user_id WHERE l.user_id=?").bind(me.id).first();const adj=await env.DB.prepare("SELECT COALESCE(SUM(delta),0) total FROM points_adjustments WHERE user_id=?").bind(me.id).first();return json({points:Number(row?.earned||0)+Number(adj?.total||0)})}
if(p==="/api/history"){const rows=await env.DB.prepare("SELECT prayer_date date,kind,CASE WHEN ?='female' THEN CASE kind WHEN 'group' THEN 10 WHEN 'alone' THEN 5 WHEN 'qada' THEN -1 ELSE 0 END ELSE CASE kind WHEN 'mosque' THEN 10 WHEN 'group' THEN 5 WHEN 'alone' THEN 2 WHEN 'qada' THEN -1 ELSE 0 END END points FROM prayer_logs l JOIN users u ON u.id=l.user_id LEFT JOIN user_profiles p ON p.user_id=u.id WHERE l.user_id=? ORDER BY prayer_date DESC LIMIT 60").bind(me.gender,me.id).all();return json({rows:rows.results})}
return json({error:"Not found"},404)
}catch(e){return json({error:"حدث خطأ في الخادم",detail:String(e)},500)}}};
