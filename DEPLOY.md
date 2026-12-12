# نشر API على Cloudflare
- أنشئ D1 database باسم `rijal-al-fajr-db`.
- نفّذ `schema.sql`:
  `npx wrangler d1 execute rijal-al-fajr-db --remote --file=schema.sql`
  (شغّل الأمر من المجلد الرئيسي للمشروع).
- افتح `wrangler.toml` واستبدل `REPLACE_WITH_YOUR_D1_DATABASE_ID` بمعرّف Database ID الحقيقي من لوحة Cloudflare. لا تترك النص التجريبي كما هو؛ لن ينجح النشر بدونه.
- اسم Worker مضبوط مسبقًا على `rejal-alfajr` ليتطابق مع اسم مشروع Cloudflare.
- انشر: `npx wrangler deploy`.
- ضع رابط Worker في `API_BASE` أعلى `app.js`.

ملاحظة أمنية: هذا إصدار تأسيسي؛ قبل فتح التسجيل العام أضف حدودًا للمحاولات، والتحقق من ملكية الاسم، وتخزين صور الملفات في R2 بدل أعمدة D1، وسياسة خصوصية ونسخًا احتياطيًا.
