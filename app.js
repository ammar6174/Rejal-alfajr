const API_BASE="";const $=id=>document.getElementById(id);let mode="register",user=null,prayerScope="all",rankScope="week",fajrDate=null,tick=null;
const names={mosque:"المسجد",group:"جماعة",alone:"منفرد",qada:"قضاء"},points={mosque:5,group:4,alone:2,qada:-1};
const batchName=b=>b==="other"?"دفعة أخرى":`الدفعة ${b}`;
function setMode(m){mode=m;document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x.dataset.mode===m));["batchLabelInput","typeLabel","hideLabel"].forEach(id=>$(id).classList.toggle("hidden",m==="login"));$("photoLabel").classList.toggle("hidden",m==="login");$("authSubmit").textContent=m==="login"?"دخول":"إنشاء حساب"}
document.querySelectorAll(".tab").forEach(x=>x.onclick=()=>setMode(x.dataset.mode));
$("accountType").onchange=()=>$("batchLabelInput").classList.toggle("hidden",$("accountType").value!=="batch");
async function api(path,opts={}){const r=await fetch(API_BASE+"/api"+path,{...opts,headers:{"Content-Type":"application/json",...(opts.headers||{}),"Authorization":localStorage.token?`Bearer ${localStorage.token}`:""}});let d={};try{d=await r.json()}catch{}if(!r.ok)throw Error(d.error||"تعذر الاتصال بالخادم");return d}
function showApp(){$("auth").classList.add("hidden");$("app").classList.remove("hidden");$("logout").classList.remove("hidden");$("creatorAdminOpen").classList.remove("hidden");$("myAccountOpen").classList.remove("hidden");$("hello").textContent=user.name||"مشارك مجهول";$("batchLabel").textContent=user.account_type==="batch"?batchName(user.batch):({teacher:"المعلمون",anonymous:"مشارك مجهول",outside:"من خارج المدرسة",parent:"الأهل"}[user.account_type]||batchName(user.batch));$("avatar").src=user.photo||"./app-icon.png";loadMyPoints();loadDashboard()}
$("authForm").onsubmit=async e=>{e.preventDefault();$("authMsg").textContent="";try{const photoFile=$("photo").files[0];let photo="";if(photoFile){if(photoFile.size>500000)throw Error("حجم الصورة يجب ألا يتجاوز 500 كيلوبايت");photo=await new Promise((res,rej)=>{let r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(photoFile)})}const payload={name:$("name").value.trim(),batch:$("batch").value,account_type:$("accountType").value,hide_name:$("hideName").checked,password:$("password").value,photo};const d=await api(mode==="register"?"/register":"/login",{method:"POST",body:JSON.stringify(payload)});localStorage.token=d.token;user=d.user;showApp()}catch(err){$("authMsg").textContent=err.message}};
$("logout").onclick=()=>{localStorage.removeItem("token");user=null;$("creatorAdminOpen").classList.add("hidden");$("myAccountOpen").classList.add("hidden");$("myAccountPanel").classList.add("hidden");$("creatorAdminPanel").classList.add("hidden");creatorSecret="";$("creatorAdminSecret").value="";$("app").classList.add("hidden");$("auth").classList.remove("hidden");$("logout").classList.add("hidden")};
async function loadMyPoints(){try{const d=await api("/my-points");$("myPoints").textContent=Number(d.points)||0;}catch(e){$("myPoints").textContent="—";console.warn("تعذر تحميل رصيد النقاط",e)}}
if($("refreshPoints"))$("refreshPoints").onclick=loadMyPoints;
async function getFajr(){try{const d=await fetch("https://api.aladhan.com/v1/timingsByCity?city=Cairo&country=Egypt&method=5").then(r=>r.json()),t=d.data.timings.Fajr,[h,m]=t.split(":").map(Number);fajrDate=new Date();fajrDate.setHours(h,m,0,0);$("fajrTime").textContent=t;countdown()}catch{$("fajrTime").textContent="غير متاح"}}
function countdown(){if(!fajrDate)return;const now=new Date();let diff=fajrDate-now;if(diff<0)diff+=86400000;const h=Math.floor(diff/3600000),m=Math.floor(diff%3600000/60000),s=Math.floor(diff%60000/1000);$("countdown").textContent=[h,m,s].map(x=>String(x).padStart(2,"0")).join(":")}
async function loadDashboard(){await getFajr();if(tick)clearInterval(tick);tick=setInterval(countdown,1000);try{await refreshStats();await refreshHistory();await refreshLeaders()}catch(e){console.warn(e)}}
async function refreshStats(){const batch=$("batchScope").value||user?.batch||"1",s=await api(`/stats?scope=${encodeURIComponent(prayerScope)}&batch=${encodeURIComponent(batch)}`);$("totalCount").textContent=s.total||0;for(const k of Object.keys(names))$(k+"Count").textContent=s.counts?.[k]||0;const max=Math.max(1,...Object.values(s.counts||{}));$("bars").innerHTML=Object.entries(names).map(([k,n])=>`<div class="column"><b>${s.counts?.[k]||0}</b><div class="column-track"><div class="column-fill ${k}" style="height:${100*(s.counts?.[k]||0)/max}%"></div></div><span>${n}</span><small>${s.percentages?.[k]||0}%</small></div>`).join("")}
$("scope").onchange=()=>{prayerScope=$("scope").value;$("batchScopeWrap").classList.toggle("hidden",prayerScope!=="batch");refreshStats()};$("batchScope").onchange=refreshStats;
document.querySelectorAll(".choice").forEach(b=>b.onclick=async()=>{if(!user)return;try{const d=await api("/prayer",{method:"POST",body:JSON.stringify({kind:b.dataset.prayer,date:(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`})()})});$("recordMsg").textContent=`تم تسجيل ${names[b.dataset.prayer]} (${points[b.dataset.prayer]>0?"+":""}${points[b.dataset.prayer]} نقطة).`;await refreshStats();await refreshHistory();await refreshLeaders();await loadMyPoints()}catch(e){$("recordMsg").textContent=e.message}});
document.querySelectorAll("[data-rank]").forEach(b=>b.onclick=()=>{rankScope=b.dataset.rank;document.querySelectorAll("[data-rank]").forEach(x=>x.classList.toggle("active",x===b));refreshLeaders()});
function escapeHtml(s){return String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
async function refreshLeaders(){const d=await api(`/leaderboard?scope=${rankScope}`),rows=d.rows||[];$("leaders").innerHTML=rows.map((r,i)=>`<div class="leader"><span class="medal">${["🥇","🥈","🥉"][i]}</span><img src="${r.photo||"./app-icon-192.png"}" alt=""><div class="who"><b>${escapeHtml(r.name)}</b><small>المركز ${r.rank}</small></div><b>${r.score} نقطة</b></div>`).join("")||'<p class="muted">لا توجد نتائج مكتملة للعرض بعد.</p>'}
async function refreshHistory(){const d=await api("/history");$("historyList").innerHTML=(d.rows||[]).map(r=>`<div class="historyitem"><span>${r.date}</span><b>${names[r.kind]} · ${points[r.kind]>0?"+":""}${points[r.kind]}</b></div>`).join("")||'<p class="muted">لا توجد سجلات بعد.</p>'}
$("refresh").onclick=()=>{refreshHistory();refreshStats();refreshLeaders()};
document.querySelectorAll("[data-awake]").forEach(b=>b.onclick=()=>{localStorage.setItem("awake-"+new Date().toDateString(),"1");document.querySelectorAll("[data-awake]").forEach(x=>x.disabled=true);if(window.Capacitor?.isNativePlatform?.())window.Capacitor.Plugins.Alarm?.cancelToday?.();b.textContent="تم الاستيقاظ"});
function showNotificationSettings(){const b=$("notificationSettings");if(b)b.classList.toggle("hidden",!("Notification"in window)||Notification.permission!=="denied")}
$("enableAlarms").onclick=async()=>{try{if(window.Capacitor?.isNativePlatform?.()){await window.Capacitor.Plugins.Alarm.schedule({fajr:fajrDate?.toISOString(),offsets:[0,15,20,40]});$("enableAlarms").textContent="تم تفعيل منبهات الفجر"}else if("Notification"in window){const p=await Notification.requestPermission();$("enableAlarms").textContent=p==="granted"?"سُمح بالإشعارات (المنبهات الدقيقة تتطلب Android)":"لم يتم السماح بالإشعارات";showNotificationSettings()}}catch(e){alert("تعذر التفعيل: "+e.message)}};
if($("notificationSettings"))$("notificationSettings").onclick=()=>alert("افتح إعدادات الموقع من رمز القفل بجوار عنوان الموقع، ثم الإشعارات واختر سماح.");showNotificationSettings();
const themePrices={ivory:0,purple:10,green:15,blue:30,copper:20},themeTitles={ivory:"العاجي الأندلسي",purple:"البنفسجي الملكي",green:"الأخضر الراقي",blue:"الأزرق السماوي",copper:"الليالي النحاسية"};function applyTheme(t){if(!themePrices.hasOwnProperty(t))t="ivory";document.body.dataset.theme=t;localStorage.setItem("rijalTheme",t);document.querySelectorAll("[data-theme-choice]").forEach(b=>b.classList.toggle("active",b.dataset.themeChoice===t))}async function chooseTheme(t){if(!user)return;try{const balanceData=await api("/my-points");const balance=Number(balanceData.points)||0;const price=Number(themePrices[t]);if(!Number.isFinite(price))return;if(price>0&&balance<price){const password=prompt("هذا الثيم غير متاح بنقاطك الحالية. أدخل كلمة مرور الثيم لفتحه:");if(password===null)return;if(password!=="QWERTY"){alert("كلمة مرور الثيم غير صحيحة.");return}}applyTheme(t);alert(`تم تفعيل ${themeTitles[t]}.`)}catch(e){alert("تعذر التحقق من رصيد النقاط: "+e.message)}}document.querySelectorAll("[data-theme-choice]").forEach(b=>b.addEventListener("click",()=>chooseTheme(b.dataset.themeChoice)));applyTheme(localStorage.getItem("rijalTheme")||"ivory");
if("serviceWorker"in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});if(localStorage.token){api("/me").then(d=>{user=d.user;showApp()}).catch(()=>{})}
const prayerToggle=$("showPrayerChoices");if(prayerToggle)prayerToggle.onclick=()=>{$("prayerChoices").classList.toggle("hidden");prayerToggle.textContent=$("prayerChoices").classList.contains("hidden")?"أنا صليت فين؟":"إخفاء اختيارات الصلاة"};

// صفحة إدارة الصانع: لا تظهر بيانات الحسابات إلا بعد التحقق من السر على الخادم.
let creatorSecret="",creatorUsers=[];
const creatorPanel=$("creatorAdminPanel");
function openCreatorPage(){
  $("app").classList.add("hidden"); creatorPanel.classList.remove("hidden");
  $("creatorAdminGate").classList.remove("hidden"); $("creatorAdminUsers").classList.add("hidden");
  $("creatorAdminSecret").value=""; $("creatorAdminMsg").textContent=""; creatorSecret="";
}
function closeCreatorPage(){creatorPanel.classList.add("hidden");$("app").classList.remove("hidden");creatorSecret="";creatorUsers=[];}
$("creatorAdminOpen").onclick=openCreatorPage;
$("creatorAdminClose").onclick=closeCreatorPage;
$("creatorAdminBack").onclick=()=>{ $("creatorAdminUsers").classList.add("hidden"); $("creatorAdminGate").classList.remove("hidden"); creatorSecret=""; $("creatorAdminSecret").value=""; };
function encodeAdminSecret(value){return encodeURIComponent(String(value||""))}
async function creatorRequest(path,payload={}){const r=await fetch(API_BASE+"/api"+path,{method:"POST",headers:{"Content-Type":"application/json","X-Admin-Password":encodeAdminSecret(creatorSecret)},body:JSON.stringify(payload)});let d={};try{d=await r.json()}catch{}if(!r.ok)throw Error(d.error||"تعذر تنفيذ طلب الإدارة");return d}
const accountTypeNames={batch:"طالب",teacher:"معلم",anonymous:"مشارك مجهول",outside:"من خارج المدرسة",parent:"الأهل"};
function renderCreatorUsers(){const rawQuery=$("creatorUserSearch").value||"";const q=rawQuery.replace(/[\u200B-\u200F\uFEFF]/g,"").trim().toLocaleLowerCase();const rows=!q?creatorUsers:creatorUsers.filter(x=>[x.name,accountTypeNames[x.account_type]||x.account_type,x.batch].filter(Boolean).join(" ").toLocaleLowerCase().includes(q));$("creatorUsersCount").textContent=`عدد الحسابات: ${creatorUsers.length} · المعروض: ${rows.length}`;$("creatorUsersList").innerHTML=rows.map(x=>`<article class="creator-user"><div class="creator-user-info"><img src="${x.photo?escapeHtml(x.photo):"./app-icon-192.png"}" alt=""><div><b>${escapeHtml(x.name||"مشارك مجهول")}</b><small>${escapeHtml(accountTypeNames[x.account_type]||"طالب")}${x.account_type==="batch"?" · "+escapeHtml(x.batch==="other"?"دفعة أخرى":"الدفعة "+x.batch):""}</small><small>تاريخ التسجيل: ${escapeHtml(x.created_at||"غير متاح")} · سجلات الصلاة: ${x.logs||0}</small></div></div><div class="creator-user-actions"><button class="admin-reset-btn" type="button" data-edit-user="${escapeHtml(x.id)}">تغيير الاسم</button><button class="admin-reset-btn" type="button" data-reset-user="${escapeHtml(x.id)}">تغيير كلمة المرور</button><button class="danger-btn" type="button" data-delete-user="${escapeHtml(x.id)}">حذف الحساب</button></div></article>`).join("")||'<p class="muted">لا توجد حسابات مطابقة.</p>';document.querySelectorAll("[data-delete-user]").forEach(b=>b.onclick=()=>deleteCreatorUser(b.dataset.deleteUser));document.querySelectorAll("[data-reset-user]").forEach(b=>b.onclick=()=>resetCreatorPassword(b.dataset.resetUser));document.querySelectorAll("[data-edit-user]").forEach(b=>b.onclick=()=>renameCreatorUser(b.dataset.editUser));}
async function loadCreatorUsers(){ $("creatorUsersMsg").textContent="جارٍ تحميل الحسابات…";try{const d=await creatorRequest("/admin/users/list");creatorUsers=Array.isArray(d.users)?d.users:[];$("creatorUserSearch").value="";renderCreatorUsers();$("creatorUsersMsg").textContent="تم تحميل الحسابات.";}catch(e){$("creatorUsersMsg").textContent=e.message;}}
$("creatorAdminUnlock").onclick=async()=>{creatorSecret=$("creatorAdminSecret").value;if(!creatorSecret){$("creatorAdminMsg").textContent="أدخل كلمة مرور الصانع أولًا.";return}try{await creatorRequest("/admin/users/list");$("creatorAdminGate").classList.add("hidden");$("creatorAdminUsers").classList.remove("hidden");await loadCreatorUsers();}catch(e){creatorSecret="";$("creatorAdminMsg").textContent=e.message;}};
$("creatorAdminSecret").addEventListener("keydown",e=>{if(e.key==="Enter")$("creatorAdminUnlock").click()});
$("creatorUserSearch").oninput=renderCreatorUsers;
$("creatorUsersRefresh").onclick=loadCreatorUsers;
async function deleteCreatorUser(id){const target=creatorUsers.find(x=>x.id===id);if(!target)return;const label=target.name||"مشارك مجهول";if(!confirm(`هل أنت متأكد من حذف حساب «${label}» نهائيًا؟ سيتم حذف جلساته وسجلات صلاته أيضًا، ولا يمكن التراجع.`))return;try{const d=await creatorRequest("/admin/users/delete",{userId:id});$("creatorUsersMsg").textContent=d.message||"تم حذف الحساب.";await loadCreatorUsers();}catch(e){$("creatorUsersMsg").textContent=e.message;}}
async function renameCreatorUser(id){const target=creatorUsers.find(x=>x.id===id);if(!target)return;const name=prompt(`الاسم الجديد لحساب «${target.name||"مشارك مجهول"}»:`,target.name||"");if(name===null)return;if(!name.trim()){alert("الاسم لا يمكن أن يكون فارغًا.");return}try{const d=await creatorRequest("/admin/users/rename",{userId:id,name:name.trim()});$("creatorUsersMsg").textContent=d.message||"تم تعديل الاسم.";await loadCreatorUsers();}catch(e){$("creatorUsersMsg").textContent=e.message;}}
async function resetCreatorPassword(id){const target=creatorUsers.find(x=>x.id===id);if(!target)return;const password=prompt(`أدخل كلمة المرور الجديدة لحساب «${target.name||"مشارك مجهول"}» (4 أحرف على الأقل):`);if(password===null)return;if(password.length<4){$("creatorUsersMsg").textContent="كلمة المرور الجديدة يجب ألا تقل عن 4 أحرف.";return}if(!confirm(`تأكيد تغيير كلمة مرور «${target.name||"مشارك مجهول"}»؟ سيتم تسجيل خروجه من جميع الأجهزة.`))return;try{const d=await creatorRequest("/admin/users/reset-password",{userId:id,password});$("creatorUsersMsg").textContent=d.message||"تم تغيير كلمة المرور.";await loadCreatorUsers();}catch(e){$("creatorUsersMsg").textContent=e.message;}}



function openMyAccount(){if(!user)return;$("app").classList.add("hidden");$("creatorAdminPanel").classList.add("hidden");$("myAccountPanel").classList.remove("hidden");$("editName").value=user.name||"";$("editAccountType").value=user.account_type||"batch";$("editBatch").value=user.batch||"other";$("editBatchWrap").classList.toggle("hidden",user.account_type!=="batch");$("editHideName").checked=!!user.hide_name;$("editPassword").value="";$("editPhoto").value="";$("myAccountMsg").textContent="";}
$("myAccountOpen").onclick=openMyAccount;$("myAccountClose").onclick=()=>{$("myAccountPanel").classList.add("hidden");$("app").classList.remove("hidden");};$("editAccountType").onchange=()=>{$("editBatchWrap").classList.toggle("hidden",$("editAccountType").value!=="batch");};
$("myAccountForm").onsubmit=async e=>{e.preventDefault();try{const f=$("editPhoto").files[0];let photo=user.photo||"";if(f){if(f.size>500000)throw Error("حجم الصورة يجب ألا يتجاوز 500 كيلوبايت");photo=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(f)})}const d=await api("/me/update",{method:"POST",body:JSON.stringify({name:$("editName").value.trim(),account_type:$("editAccountType").value,batch:$("editBatch").value,hide_name:$("editHideName").checked,photo,password:$("editPassword").value})});user=d.user;$("myAccountMsg").textContent="تم حفظ بيانات حسابك.";$("myAccountPanel").classList.add("hidden");showApp();}catch(err){$("myAccountMsg").textContent=err.message;}};
$("deleteMyAccount").onclick=async()=>{if(!confirm("هل أنت متأكد من حذف حسابك نهائيًا؟ سيتم حذف سجلات صلاتك وجلساتك ولا يمكن التراجع."))return;if(prompt("اكتب احذف للتأكيد:")!=="احذف")return;try{await api("/me/delete",{method:"POST",body:"{}"});localStorage.removeItem("token");user=null;$("myAccountPanel").classList.add("hidden");$("app").classList.add("hidden");$("auth").classList.remove("hidden");$("logout").classList.add("hidden");$("myAccountOpen").classList.add("hidden");$("creatorAdminOpen").classList.add("hidden");alert("تم حذف حسابك نهائيًا.");}catch(err){$("myAccountMsg").textContent=err.message;}};

// مكتبة متين: استماع للتلاوات فقط، دون نظام تسميع أو تسجيل للحفظ.
const reciterSelect=$("reciterSelect"),surahSelect=$("surahSelect"),quranAudio=$("quranAudio");
let recitersData=[],surahsData=[];
async function loadRecitationLibrary(){
  if(!reciterSelect||!surahSelect)return;
  try{
    const [recitersResponse,surahsResponse]=await Promise.all([
      fetch("https://mp3quran.net/api/v3/reciters?language=ar"),
      fetch("https://mp3quran.net/api/v3/suwar")
    ]);
    if(!recitersResponse.ok||!surahsResponse.ok)throw Error("تعذر تحميل مكتبة التلاوات.");
    const recitersJson=await recitersResponse.json(),surahsJson=await surahsResponse.json();
    recitersData=(recitersJson.reciters||[]).flatMap(r=>(r.moshaf||[]).filter(m=>m.server).map(m=>({name:r.name,moshaf:m})));
    surahsData=surahsJson.suwar||surahsJson.surahs||[];
    reciterSelect.innerHTML=recitersData.map((r,i)=>`<option value="${i}">${escapeHtml(r.name)}${r.moshaf.name?" — "+escapeHtml(r.moshaf.name):""}</option>`).join("");
    surahSelect.innerHTML=surahsData.map(s=>`<option value="${Number(s.id)}">${escapeHtml(s.name)}</option>`).join("");
    if(!recitersData.length||!surahsData.length)throw Error("لم تصل بيانات القراء أو السور.");
    $("recitationMsg").textContent="اختر القارئ والسورة ثم اضغط استمع الآن.";
  }catch(e){reciterSelect.innerHTML='<option value="">تعذر تحميل القراء</option>';$ ("recitationMsg").textContent=e.message;}
}
function playSelectedSurah(){
  const reciter=recitersData[Number(reciterSelect.value)];
  const surah=Number(surahSelect.value);
  if(!reciter||!surah){$("recitationMsg").textContent="اختر القارئ والسورة أولًا.";return;}
  const allowed=String(reciter.moshaf.surah_list||"").split(",").map(Number);
  if(allowed.length>1&&!allowed.includes(surah)){$("recitationMsg").textContent="هذا القارئ لا تتوفر لديه السورة المختارة في هذه الرواية.";return;}
  const base=String(reciter.moshaf.server).replace(/\/$/,"");
  quranAudio.src=`${base}/${String(surah).padStart(3,"0")}.mp3`;
  quranAudio.playbackRate=Number($("playbackSpeed").value||1);
  quranAudio.load();
  quranAudio.play().then(()=>$("recitationMsg").textContent=`تستمع الآن إلى سورة ${surahSelect.options[surahSelect.selectedIndex].text} بصوت ${reciter.name}.`).catch(()=>$("recitationMsg").textContent="تعذر بدء التشغيل. اضغط زر التشغيل في مشغل الصوت.");
}
if($("playRecitation"))$("playRecitation").onclick=playSelectedSurah;
if($("playbackSpeed"))$("playbackSpeed").onchange=()=>{if(quranAudio)quranAudio.playbackRate=Number($("playbackSpeed").value)};
if(quranAudio)quranAudio.onended=()=>{if($("repeatSurah")?.checked){quranAudio.currentTime=0;quranAudio.play().catch(()=>{})}};
let recitationLibraryLoaded=false;
function toggleRecitation(forceOpen){
  const panel=$("matinSection"),button=$("toggleMatin");
  if(!panel||!button)return;
  const open=typeof forceOpen==="boolean"?forceOpen:panel.classList.contains("hidden");
  panel.classList.toggle("hidden",!open);
  button.setAttribute("aria-expanded",String(open));
  button.textContent=open?"إغلاق التلاوة":"التلاوة";
  if(open&&!recitationLibraryLoaded){recitationLibraryLoaded=true;loadRecitationLibrary();}
  if(!open&&quranAudio&&!quranAudio.paused)quranAudio.pause();
}
if($("toggleMatin"))$("toggleMatin").onclick=()=>toggleRecitation();
if($("closeMatin"))$("closeMatin").onclick=()=>toggleRecitation(false);
