const API_BASE = ""; // ضع رابط Cloudflare Worker هنا بعد النشر، مثال https://rijal-al-fajr-api.<account>.workers.dev
const $=id=>document.getElementById(id);
let mode="register", user=null, prayerScope="all", rankScope="week", fajrDate=null, tick=null;
const names={mosque:"المسجد",group:"جماعة",alone:"منفرد",qada:"قضاء"};
const points={mosque:5,group:4,alone:2,qada:-1};
const batchName=b=>b==="other"?"دفعة أخرى":`الدفعة ${b}`;
function setMode(m){mode=m;document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x.dataset.mode===m));$("name").parentElement.classList.remove("hidden");$("batch").parentElement.classList.toggle("hidden",m==="login");$("photoLabel").classList.toggle("hidden",m==="login");$("authSubmit").textContent=m==="login"?"دخول":"إنشاء حساب"}
document.querySelectorAll(".tab").forEach(x=>x.onclick=()=>setMode(x.dataset.mode));
async function api(path,opts={}){const r=await fetch(API_BASE+"/api"+path,{...opts,headers:{"Content-Type":"application/json",...(opts.headers||{}),"Authorization":localStorage.token?`Bearer ${localStorage.token}`:""}});let d={};try{d=await r.json()}catch{}if(!r.ok)throw Error(d.error||"تعذر الاتصال بالخادم");return d}
function showApp(){ $("auth").classList.add("hidden");$("app").classList.remove("hidden");$("logout").classList.remove("hidden");$("hello").textContent=user.name;$("batchLabel").textContent=batchName(user.batch);$("avatar").src=user.photo||"./app-icon.png";loadDashboard()}
function localDemoLogin(){const raw=localStorage.demoUser;if(raw){user=JSON.parse(raw);showApp()}}
$("authForm").onsubmit=async e=>{e.preventDefault();$("authMsg").textContent="";try{const photoFile=$("photo").files[0];let photo="";if(photoFile){if(photoFile.size>500000)throw Error("حجم الصورة يجب ألا يتجاوز 500 كيلوبايت");photo=await new Promise((res,rej)=>{let r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(photoFile)})}
const payload={name:$("name").value.trim(),batch:$("batch").value,password:$("password").value,photo};
const d=await api(mode==="register"?"/register":"/login",{method:"POST",body:JSON.stringify(payload)});
localStorage.token=d.token;user=d.user;showApp()
}catch(err){$("authMsg").textContent=err.message+" — يمكنك تجربة الواجهة بعد إعداد الخادم."}};
$("logout").onclick=()=>{localStorage.removeItem("token");user=null;$("app").classList.add("hidden");$("auth").classList.remove("hidden");$("logout").classList.add("hidden")};
async function getFajr(){// Cairo default. Replace city/coordinates with user-selected location in production.
try{const d=await fetch("https://api.aladhan.com/v1/timingsByCity?city=Cairo&country=Egypt&method=5").then(r=>r.json());const t=d.data.timings.Fajr;const [h,m]=t.split(":").map(Number);fajrDate=new Date();fajrDate.setHours(h,m,0,0);$("fajrTime").textContent=t;countdown()}catch{$("fajrTime").textContent="غير متاح"}}
function countdown(){if(!fajrDate)return;const now=new Date();let diff=fajrDate-now;if(diff<0)diff+=86400000;const h=Math.floor(diff/3600000),m=Math.floor(diff%3600000/60000),s=Math.floor(diff%60000/1000);$("countdown").textContent=[h,m,s].map(x=>String(x).padStart(2,"0")).join(":")}
async function loadDashboard(){await getFajr();tick=setInterval(countdown,1000);try{await refreshStats();await refreshHistory();await refreshLeaders()}catch(e){console.warn(e)}}
async function refreshStats(){const s=await api(`/stats?scope=${prayerScope}`);$("totalCount").textContent=s.total||0;for(const k of ["mosque","group","alone","qada"])$(k+"Count").textContent=s.counts?.[k]||0;const max=Math.max(1,...Object.values(s.counts||{}));$("bars").innerHTML=Object.entries(names).map(([k,n])=>`<div class="column"><b>${s.counts?.[k]||0}</b><div class="column-track"><div class="column-fill" style="height:${100*(s.counts?.[k]||0)/max}%"></div></div><span>${n}</span></div>`).join("")}
document.querySelectorAll(".choice").forEach(b=>b.onclick=async()=>{if(!user)return;try{const d=await api("/prayer",{method:"POST",body:JSON.stringify({kind:b.dataset.prayer,date:(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`})()})});$("recordMsg").textContent=`تم تسجيل ${names[b.dataset.prayer]} (${points[b.dataset.prayer]>0?"+":""}${points[b.dataset.prayer]} نقطة).`;await refreshStats();await refreshHistory();await refreshLeaders()}catch(e){$("recordMsg").textContent=e.message}});
$("scope").onchange=()=>{prayerScope=$("scope").value;refreshStats()};
document.querySelectorAll("[data-rank]").forEach(b=>b.onclick=()=>{rankScope=b.dataset.rank;document.querySelectorAll("[data-rank]").forEach(x=>x.classList.toggle("active",x===b));refreshLeaders()});
async function refreshLeaders(){const d=await api(`/leaderboard?scope=${rankScope}`);const rows=d.rows||[];$("leaders").innerHTML=rows.map((r,i)=>`<div class="leader"><span class="medal">${["🥇","🥈","🥉"][i]}</span><img src="${r.photo||"./app-icon-192.png"}" alt=""><div class="who"><b>${escapeHtml(r.name||"")}</b><small>المركز ${r.rank}</small></div><b>${r.score} نقطة</b></div>`).join("")||'<p class="muted">لا توجد نتائج مكتملة للعرض بعد.</p>'}
async function refreshHistory(){const d=await api("/history");$("historyList").innerHTML=(d.rows||[]).map(r=>`<div class="historyitem"><span>${r.date}</span><b>${names[r.kind]} · ${points[r.kind]>0?"+":""}${points[r.kind]}</b></div>`).join("")||'<p class="muted">لا توجد سجلات بعد.</p>'}
$("refresh").onclick=()=>{refreshHistory();refreshStats();refreshLeaders()};
document.querySelectorAll("[data-awake]").forEach(b=>b.onclick=()=>{localStorage.setItem("awake-"+new Date().toDateString(),"1");document.querySelectorAll("[data-awake]").forEach(x=>x.disabled=true);if(window.Capacitor?.isNativePlatform?.())window.Capacitor.Plugins.Alarm?.cancelToday?.();b.textContent="تم الاستيقاظ"});
function showNotificationSettings(){const b=$("notificationSettings");if(b)b.classList.toggle("hidden",!("Notification"in window)||Notification.permission!=="denied");}
$("enableAlarms").onclick=async()=>{try{if(window.Capacitor?.isNativePlatform?.()){await window.Capacitor.Plugins.Alarm.schedule({fajr:fajrDate?.toISOString(),offsets:[0,15,20,40]});$("enableAlarms").textContent="تم تفعيل منبهات الفجر"}else if("Notification"in window){const p=await Notification.requestPermission();$("enableAlarms").textContent=p==="granted"?"سُمح بالإشعارات (المنبهات الدقيقة تتطلب Android)":"لم يتم السماح بالإشعارات";showNotificationSettings();}}catch(e){alert("تعذر التفعيل: "+e.message)}};
if($("notificationSettings"))$("notificationSettings").onclick=()=>{const url=`chrome://settings/content/siteDetails?site=${encodeURIComponent(location.origin)}`;if(/Android/i.test(navigator.userAgent)){location.href=url;}else{alert("افتح إعدادات الموقع من رمز القفل بجوار عنوان الموقع، ثم الإشعارات واختر سماح.");}};
showNotificationSettings();
function escapeHtml(s){return String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
const themePrices={ivory:0,purple:10,green:15,blue:30,copper:20};
const themeTitles={ivory:"العاجي الأندلسي",purple:"البنفسجي الملكي",green:"الأخضر الراقي",blue:"الأزرق السماوي",copper:"الليالي النحاسية"};
function applyTheme(t){if(!themePrices.hasOwnProperty(t))t="ivory";document.body.dataset.theme=t;localStorage.setItem("rijalTheme",t);document.querySelectorAll("[data-theme-choice]").forEach(b=>b.classList.toggle("active",b.dataset.themeChoice===t));}
async function chooseTheme(t){if(!user)return;const password=prompt("أدخل كلمة مرور الثيم:");if(password===null)return;if(password!=="QWERTY"){alert("كلمة مرور الثيم غير صحيحة.");return;}applyTheme(t);alert(`تم تفعيل ${themeTitles[t]}.`)}
document.querySelectorAll("[data-theme-choice]").forEach(b=>b.addEventListener("click",()=>chooseTheme(b.dataset.themeChoice)));
applyTheme(localStorage.getItem("rijalTheme")||"ivory");
if("serviceWorker"in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});
if(localStorage.token){api("/me").then(d=>{user=d.user;showApp()}).catch(()=>localDemoLogin())}else localDemoLogin();
const prayerToggle=$("showPrayerChoices");if(prayerToggle)prayerToggle.onclick=()=>{$("prayerChoices").classList.toggle("hidden");prayerToggle.textContent=$("prayerChoices").classList.contains("hidden")?"أنا صليت فين؟":"إخفاء اختيارات الصلاة"};
