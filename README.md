# Scan ENG — سكان إنج

تطبيق فحص سيارات (OBD-II + UDS) يتصل بالبلوتوث BLE مع أي قطعة متوافقة مع ELM327.

## البناء على جهازك (Android Studio)
```
npm install
npm run build:android      # = vite build + cap sync android
```
بعدها افتح مجلد `android` في Android Studio:
- APK: Build → Build APK(s)
- AAB لقوقل بلاي: Build → Generate Signed App Bundle (بمفتاح الرفع حقك)

أو من الطرفية داخل `android`: `gradlew assembleDebug bundleRelease`

## البناء عبر GitHub
ارفع المشروع لمستودع، ويشتغل `.github/workflows/android.yml` تلقائياً، وتلقى الـAPK والـAAB في Actions → Artifacts.
للتوقيع أضف هذي الأسرار في المستودع: `ANDROID_KEYSTORE_BASE64`، `ANDROID_KEYSTORE_PASSWORD`، `ANDROID_KEY_ALIAS`، `ANDROID_KEY_PASSWORD`.

## التجربة بدون سيارة
زر «جرّب سيارة تجريبية» يشغّل سيارة محاكاة (فيها أعطال في المكينة وABS والبودي) عشان تشوف كل الشاشات.

## الاختبارات
`npx vitest run`

## الحدود
- القطع المقفولة على تطبيق شركتها (بروتوكول خاص) ما تشتغل، والتطبيق يكتشفها ويبلّغك.
- أسماء الوحدات حسب العناوين الشائعة، وفيه «مسح عميق» يلقى الوحدات اللي عناوينها غير معروفة.
- الوظائف الخاصة (DPF، EPB، المفاتيح) تحتاج صلاحية أمان من الشركة المصنّعة وما هي ضمن التطبيق.
