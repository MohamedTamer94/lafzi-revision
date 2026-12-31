# Store listing & release checklist

## Name
مراجعة أخطاء اللفظي — Lafzi Mistakes Review

## Short description (≤132 chars)
يلتقط أسئلتك الخاطئة تلقائياً بعد كل اختبار ويعيدها عليك بالتكرار المتباعد.

## Full description (AR)
هل تحل اختبارات اللفظي ثم تنسى الأسئلة التي أخطأت فيها؟

- التقاط تلقائي: بعد تسليم أي اختبار على المنصة أو فتح نتيجتك في نموذج Google مصحّح تُحفظ أسئلتك الخاطئة مع الاختيارات والإجابة الصحيحة. بلا نسخ ولا لصق.
- مراجعة ذكية: تعود إليك الأسئلة بعد يوم ثم يومين، وبعد ٣ إجابات صحيحة متتالية يصبح السؤال متقناً ويخرج من المراجعة اليومية ليعود مرة أخيرة قبل اختبارك بيومين.
- تدرّب حسب النوع: تناظر لفظي، إكمال جمل، خطأ سياقي، استيعاب المقروء… أو حسب اختبار محدد.
- ملاحظات لكل سؤال، بحث، فلاتر، وإحصاءات تقدّمك.
- خصوصية كاملة: كل بياناتك تبقى في متصفحك، ولا نجمع أي شيء.

مشروع مستقل وغير تابع للمنصة التعليمية. يعمل على hadafak-ehab.com وصفحات نتائج نماذج Google فقط.

## Permission justification (for reviewers)
- host access `*://hadafak-ehab.com/*`: content script reads the quiz result page to extract the user's wrong questions.
- host access `*://docs.google.com/forms/*`: content script reads a graded Google Forms results page (only when scores are shown) to extract the user's wrong questions. Nothing is sent anywhere.
- `storage`: saves questions/settings locally. No remote code, no network requests, no analytics.

## Before publishing
- [ ] Test on real quizzes in Firefox AND Chrome (both layouts: MCQ + PARAGRAPH, several courses).
- [ ] Screenshots (1280x800): dashboard, review card, library, settings, the green capture toast.
- [ ] Host privacy.html at a public URL (e.g. GitHub Pages) – the stores ask for a URL.
- [ ] Firefox: submit dist/lafzi-revision-firefox.zip at addons.mozilla.org (free). Needs the source zip if any build step is used (none here: src/ + manifests/ + build.sh).
- [ ] Chrome: Web Store developer account (one-time ~5 USD), upload dist/lafzi-revision-chrome.zip.
- [ ] Bump `version` in manifests/*.json for every update, then `./build.sh`.
