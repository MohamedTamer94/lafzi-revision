# مراجعة أخطاء اللفظي · Lafzi Mistakes Review

إضافة متصفح (Firefox / Chrome) تلتقط أسئلتك **الخاطئة** تلقائياً بعد كل اختبار على منصة `hadafak-ehab.com` أو من صفحة نتيجة نماذج Google المصحّحة (Google Forms)، وتعيدها عليك بنظام **التكرار المتباعد** (لايتنر) حتى تثبت.

A browser extension that automatically captures the questions you got wrong after each quiz on `hadafak-ehab.com` or from a graded Google Forms results page, and brings them back with spaced repetition. All data stays in your browser.

> مشروع مستقل وغير تابع للمنصة التعليمية. · Independent project, not affiliated with the learning platform.

## المميزات
- التقاط تلقائي للأسئلة الخاطئة (اختيار من متعدد وفقرات) مع الاختيارات والإجابة الصحيحة وإجابتك.
- مراجعة بالتكرار المتباعد: ١ ← ٢ يوم، ثم يصبح السؤال متقناً بعد ٣ إجابات صحيحة متتالية ويخرج من المراجعة اليومية، ويعود مرة أخيرة قبل اختبارك بيومين (أو بعد ١٤ يوماً إن لم تحدد تاريخاً).
- تدرّب حسب النوع (تناظر، إكمال جمل، استيعاب…) أو حسب اختبار محدد.
- ملاحظات، بحث، فلاتر، إحصاءات، نسخ احتياطي (JSON)، مظهر فاتح/داكن.
- خصوصية كاملة: لا خوادم ولا تتبع ولا اتصال بالشبكة. [سياسة الخصوصية](https://mohamedtamer94.github.io/lafzi-revision/privacy.html)

## التثبيت
- **Firefox:** من متجر إضافات موزيلا (قريباً)، أو من ملف `.xpi` في صفحة [Releases](https://github.com/MohamedTamer94/lafzi-revision/releases).
- **Chrome / Edge:** حمّل `lafzi-revision-chrome.zip` من Releases وفكّ الضغط، ثم افتح `chrome://extensions` وفعّل «وضع المطوّر» واختر «تحميل إضافة غير مضغوطة».

## البناء
```bash
./build.sh   # ينتج dist/firefox و dist/chrome وملفات zip
```
بدون أي اعتماديات. الكود في `src/` وملفات الـ manifest في `manifests/`.

للتجربة في Firefox: `about:debugging#/runtime/this-firefox` ← Load Temporary Add-on ← `dist/firefox/manifest.json`.

## البنية
| الملف | الدور |
|---|---|
| `src/extract.js` | قراءة صفحة نتيجة الاختبار واستخراج الأسئلة الخاطئة |
| `src/auto.js` | التشغيل التلقائي على الصفحة وإظهار رسالة الالتقاط |
| `src/shared.js` | التخزين والتكرار المتباعد |
| `src/review.*` | واجهة المراجعة والمكتبة والإعدادات |
| `src/popup.*` | نافذة الأيقونة |

إذا غيّرت المنصة تصميم صفحة النتيجة فقد يلزم تعديل `src/extract.js`. المساهمات مرحّب بها عبر Issues أو Pull Requests.

## الرخصة
MIT
