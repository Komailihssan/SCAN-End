const S = {
  app: ['Scan ENG', 'سكان إنج'],
  tagline: ['Pro diagnostics in your pocket', 'فحص احترافي في جيبك'],
  nav_home: ['Home', 'الرئيسية'], nav_dtc: ['Faults', 'الأعطال'], nav_live: ['Live', 'مباشر'],
  nav_modules: ['Modules', 'الوحدات'], nav_more: ['More', 'المزيد'],
  connect: ['Connect adapter', 'اتصال بالقطعة'], disconnect: ['Disconnect', 'قطع الاتصال'],
  connected: ['Connected', 'متصل'], not_connected: ['Not connected', 'غير متصل'],
  connecting: ['Connecting…', 'جاري الاتصال…'], scanning_ble: ['Searching for adapters…', 'جاري البحث عن القطع…'],
  demo: ['Try demo car', 'جرّب سيارة تجريبية'], demo_badge: ['DEMO', 'تجريبي'],
  pick_device: ['Choose your OBD adapter', 'اختر قطعة الفحص'],
  ble_hint: ['Plug the adapter into the OBD port under the dashboard, turn the ignition ON, then search.', 'ركّب القطعة في منفذ OBD تحت الطبلون، شغّل السويتش (ON)، وبعدها ابحث.'],
  search: ['Search', 'بحث'], no_devices: ['No adapters found yet', 'ما لقينا قطع للحين'],
  unnamed: ['Unnamed device', 'جهاز بدون اسم'],
  err_no_vehicle: ['Adapter connected, but the car did not answer. Turn the ignition ON and try again.', 'القطعة متصلة لكن السيارة ما ردّت. شغّل السويتش وحاول مرة ثانية.'],
  err_proprietary: ['This adapter does not speak the standard ELM327 language — it is locked to its maker’s app. Use an ELM327 BLE adapter (e.g. Vgate iCar Pro BLE, OBDLink CX).', 'هذي القطعة ما تتكلم لغة ELM327 القياسية — مقفولة على تطبيق الشركة المصنّعة. استخدم قطعة ELM327 بلوتوث BLE (مثل Vgate iCar Pro BLE أو OBDLink CX).'],
  err_no_service: ['No serial service found on this device.', 'ما لقينا خدمة اتصال تسلسلي في هذا الجهاز.'],
  err_ble: ['Bluetooth is off or permission was denied.', 'البلوتوث مقفل أو ما تم السماح بالصلاحية.'],
  err_generic: ['Something went wrong', 'صار خطأ'],
  vehicle: ['Vehicle', 'السيارة'], vin: ['VIN', 'رقم الهيكل'], protocol: ['Protocol', 'البروتوكول'],
  adapter: ['Adapter', 'القطعة'], battery: ['Battery', 'البطارية'],
  quick_scan: ['Full system scan', 'فحص شامل لكل الأنظمة'], quick_scan_sub: ['Engine, transmission, ABS, airbag, body…', 'المكينة، الجير، ABS، الإيرباق، البودي…'],
  read_codes: ['Read fault codes', 'قراءة الأعطال'], live_data: ['Live data', 'البيانات المباشرة'],
  readiness: ['Emission readiness', 'جاهزية الفحص الدوري'], report: ['Report', 'التقرير'],
  health: ['Health', 'الصحة'], health_good: ['Looks healthy', 'السيارة سليمة'],
  health_warn: ['Needs attention', 'تحتاج انتباه'], health_bad: ['Check engine', 'افحص المكينة'],
  mil_on: ['Check-engine light ON', 'لمبة المكينة شغّالة'], mil_off: ['Check-engine light OFF', 'لمبة المكينة طافية'],
  codes_stored: ['Stored', 'مخزّنة'], codes_pending: ['Pending', 'معلّقة'], codes_permanent: ['Permanent', 'دائمة'],
  no_codes: ['No fault codes 👌', 'ما فيه أعطال 👌'], clear_codes: ['Clear codes', 'مسح الأعطال'],
  clear_confirm: ['Clear fault codes and turn off the check-engine light? Readiness monitors will reset. Do this only after the fault is fixed.', 'تبي تمسح الأعطال وتطفي لمبة المكينة؟ الجاهزية للفحص الدوري بتنعاد من الصفر. سوّها بعد إصلاح العطل فقط.'],
  clear_engine_off: ['Engine must be OFF (ignition ON).', 'لازم المكينة طافية والسويتش ON.'],
  cleared: ['Codes cleared', 'تم مسح الأعطال'], clear_failed: ['Clear failed', 'فشل المسح'],
  cancel: ['Cancel', 'إلغاء'], confirm: ['Confirm', 'تأكيد'], close: ['Close', 'إغلاق'],
  ecu: ['Module', 'الوحدة'], freeze_frame: ['Freeze frame', 'لقطة لحظة العطل'],
  triggered_by: ['Triggered by', 'سببها'], sev_high: ['Serious', 'خطير'], sev_med: ['Moderate', 'متوسط'], sev_low: ['Minor', 'بسيط'],
  search_web: ['Search', 'ابحث'], refresh: ['Refresh', 'تحديث'],
  modules_title: ['All modules', 'كل الوحدات'], start_scan: ['Start scan', 'ابدأ الفحص'],
  deep_sweep: ['Deep sweep (0x700–0x7EF)', 'مسح عميق (0x700–0x7EF)'],
  deep_sweep_sub: ['Finds modules with non-standard addresses. Takes ~3 minutes.', 'يلقى الوحدات اللي عناوينها غير معروفة. ياخذ حوالي 3 دقائق.'],
  scanning: ['Scanning', 'جاري الفحص'], found_modules: ['modules answered', 'وحدة ردّت'],
  module_ok: ['OK', 'سليمة'], module_faults: ['faults', 'أعطال'], module_no_uds: ['Answers, no UDS fault list', 'ترد لكن ما تدعم قائمة أعطال UDS'],
  can_only: ['Module scan needs a CAN vehicle (2008+).', 'فحص الوحدات يحتاج سيارة CAN (2008 وأحدث).'],
  active: ['Active', 'نشط'], confirmed: ['Confirmed', 'مؤكد'], history: ['History', 'سابق'],
  live_pick: ['Choose sensors', 'اختر الحساسات'], live_pause: ['Pause', 'إيقاف مؤقت'], live_resume: ['Resume', 'استئناف'],
  live_unsupported: ['Not supported by this car', 'غير مدعوم في هذي السيارة'], record: ['Record', 'تسجيل'], stop: ['Stop', 'إيقاف'],
  saved: ['Saved', 'تم الحفظ'],
  mon_complete: ['Ready', 'جاهز'], mon_incomplete: ['Not ready', 'غير جاهز'],
  more_reports: ['Saved reports', 'التقارير المحفوظة'], more_terminal: ['Terminal (advanced)', 'الطرفية (متقدم)'],
  more_settings: ['Settings', 'الإعدادات'], more_about: ['About', 'عن التطبيق'], more_adapter_info: ['Adapter inspector', 'فاحص القطعة'],
  new_report: ['Create report', 'إنشاء تقرير'], share: ['Share', 'مشاركة'], delete: ['Delete', 'حذف'], no_reports: ['No reports yet', 'ما فيه تقارير للحين'],
  language: ['Language', 'اللغة'], lang_auto: ['Phone language', 'لغة الجوال'], units: ['Units', 'الوحدات'],
  metric: ['Metric', 'متري'], imperial: ['Imperial', 'إمبريالي'],
  send: ['Send', 'إرسال'], terminal_hint: ['Type an AT or OBD command, e.g. ATRV or 010C', 'اكتب أمر AT أو OBD، مثل ATRV أو 010C'],
  need_connect: ['Connect to your car first', 'اتصل بسيارتك أول'],
  about_body: ['Scan ENG reads standard OBD-II and UDS diagnostics through any ELM327-compatible Bluetooth LE adapter. Module names follow common addressing and may differ on your car. Special functions (DPF, EPB, key coding) need manufacturer security access and are not included.', 'سكان إنج يقرأ تشخيص OBD-II وUDS القياسي عن طريق أي قطعة بلوتوث BLE متوافقة مع ELM327. أسماء الوحدات حسب العناوين الشائعة وممكن تختلف في سيارتك. الوظائف الخاصة (DPF، فرامل اليد، برمجة المفاتيح) تحتاج صلاحية أمان من الشركة المصنّعة وما هي ضمن التطبيق.'],
  inspector_hint: ['Shows the raw Bluetooth services and bytes of the connected adapter — useful to check whether a dongle is ELM327 compatible.', 'يعرض خدمات البلوتوث والبايتات الخام للقطعة المتصلة — مفيد تعرف هل القطعة متوافقة مع ELM327.'],
  last_scan: ['Last scan', 'آخر فحص'], codes: ['codes', 'أعطال'], none: ['None', 'لا يوجد'],
  report_title: ['Vehicle health report', 'تقرير صحة السيارة'], generated: ['Generated', 'تاريخ الإنشاء'],
  sensors: ['Sensors snapshot', 'لقطة الحساسات'], km: ['km', 'كم'],
  mod_pcm: ['Engine (PCM)', 'المكينة (PCM)'], mod_tcm: ['Transmission (TCM)', 'الجير (TCM)'], mod_hybrid: ['Hybrid / aux', 'الهايبرد / إضافي'],
  mod_abs: ['Brakes ABS', 'الفرامل ABS'], mod_rcm: ['Airbag (RCM)', 'الإيرباق (RCM)'], mod_bcm: ['Body (BCM)', 'البودي (BCM)'],
  mod_ipc: ['Instrument cluster', 'الطبلون'], mod_hvac: ['Air conditioning', 'المكيف'], mod_pscm: ['Power steering', 'الدركسون الكهربائي'],
  mod_apim: ['Infotainment', 'الشاشة والترفيه'], mod_ipma: ['Front camera', 'الكاميرا الأمامية'], mod_ccm: ['Cruise radar', 'رادار مثبت السرعة'],
  mod_pam: ['Parking aid', 'حساسات الركن'], mod_scme: ['Seat module', 'وحدة المقاعد'], mod_sccm: ['Steering column', 'عمود الدركسون'],
  mod_gwm: ['Gateway', 'البوابة (Gateway)'], mod_tcu: ['Telematics', 'وحدة الاتصال'], mod_ddm: ['Driver door', 'باب السائق'],
  mod_pdm: ['Passenger door', 'باب الراكب'], mod_ffh: ['Aux heater', 'السخان الإضافي'], mod_bms: ['Battery / BMS', 'البطارية BMS'],
  mod_unknown: ['Module', 'وحدة'],
  pid_load: ['Engine load', 'حمل المكينة'], pid_coolant: ['Coolant temp', 'حرارة الماء'], pid_stft1: ['Short fuel trim', 'تصحيح الوقود القصير'],
  pid_ltft1: ['Long fuel trim', 'تصحيح الوقود الطويل'], pid_fuelpress: ['Fuel pressure', 'ضغط الوقود'], pid_map: ['Intake pressure', 'ضغط المشعب'],
  pid_rpm: ['Engine RPM', 'دورات المكينة'], pid_speed: ['Speed', 'السرعة'], pid_timing: ['Ignition timing', 'توقيت الإشعال'],
  pid_iat: ['Intake air temp', 'حرارة هواء السحب'], pid_maf: ['Air flow (MAF)', 'كمية الهواء MAF'], pid_throttle: ['Throttle', 'فتحة البوابة'],
  pid_o2b1s2: ['Rear O2 sensor', 'حساس الأكسجين الخلفي'], pid_runtime: ['Run time', 'مدة التشغيل'], pid_dist_mil: ['Km with MIL on', 'مسافة واللمبة شغالة'],
  pid_fuel: ['Fuel level', 'مستوى الوقود'], pid_dist_clr: ['Km since clear', 'المسافة من آخر مسح'], pid_baro: ['Barometric', 'الضغط الجوي'],
  pid_cat_temp: ['Catalyst temp', 'حرارة الدبة'], pid_ecu_volt: ['ECU voltage', 'جهد الكمبيوتر'], pid_rel_throttle: ['Relative throttle', 'البوابة النسبي'],
  pid_ambient: ['Outside temp', 'حرارة الجو'], pid_pedal: ['Accelerator pedal', 'دعسة البنزين'], pid_cmd_throttle: ['Throttle command', 'أمر البوابة'],
  pid_oil_temp: ['Oil temp', 'حرارة الزيت'], pid_fuel_rate: ['Fuel rate', 'استهلاك الوقود'],
  mon_misfire: ['Misfire', 'التقطيع'], mon_fuel: ['Fuel system', 'نظام الوقود'], mon_components: ['Components', 'المكونات'],
  mon_catalyst: ['Catalyst', 'الدبة'], mon_heated_cat: ['Heated catalyst', 'الدبة المسخّنة'], mon_evap: ['EVAP system', 'نظام EVAP'],
  mon_secondary_air: ['Secondary air', 'الهواء الثانوي'], mon_ac: ['A/C refrigerant', 'غاز المكيف'], mon_o2: ['O2 sensors', 'حساسات الأكسجين'],
  mon_o2_heater: ['O2 heaters', 'سخانات الأكسجين'], mon_egr: ['EGR / VVT', 'EGR / VVT'], mon_nmhc: ['NMHC catalyst', 'محفز NMHC'],
  mon_nox: ['NOx aftertreatment', 'معالجة NOx'], mon_boost: ['Boost pressure', 'ضغط التيربو'], mon_exhaust_gas: ['Exhaust gas sensor', 'حساس العادم'], mon_pm: ['PM filter (DPF)', 'فلتر DPF'],
};

let lang = 'en';
export function detectLang() {
  const saved = localStorage.getItem('se_lang');
  if (saved === 'ar' || saved === 'en') return saved;
  return (navigator.language || 'en').toLowerCase().startsWith('ar') ? 'ar' : 'en';
}
export function setLang(l) {
  lang = l;
  document.documentElement.lang = l;
  document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr';
}
export const getLang = () => lang;
export function t(key) {
  const v = S[key];
  if (!v) return key;
  return v[lang === 'ar' ? 1 : 0];
}
export function fmtNum(n, d = 0) {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return Number(n).toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
}
