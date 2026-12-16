import { AI_AGENT_AR, AI_AGENT_EN } from "./dictionaries/ai-agent";
import { ALERTS_AR, ALERTS_EN } from "./dictionaries/alerts";
import { COMMON_AR, COMMON_EN } from "./dictionaries/common";
import { DASHBOARD_AR, DASHBOARD_EN } from "./dictionaries/dashboard";
import { LOGIN_AR, LOGIN_EN } from "./dictionaries/login";
import { NAV_AR, NAV_EN } from "./dictionaries/nav";
import type { Locale } from "./types";

export { getDir, isLocale, LOCALE_COOKIE, resolveLocale, type Locale } from "./types";

const EN_DICTIONARY = {
  ...COMMON_EN,
  ...NAV_EN,
  ...LOGIN_EN,
  ...ALERTS_EN,
  ...DASHBOARD_EN,
  ...AI_AGENT_EN,
} as const;

export type TranslationKey = keyof typeof EN_DICTIONARY;

const AR_DICTIONARY: Record<TranslationKey, string> = {
  ...COMMON_AR,
  ...NAV_AR,
  ...LOGIN_AR,
  ...ALERTS_AR,
  ...DASHBOARD_AR,
  ...AI_AGENT_AR,
};

export const DICTIONARIES: Record<Locale, Record<TranslationKey, string>> = {
  en: EN_DICTIONARY,
  ar: AR_DICTIONARY,
};

export type Translator = (
  key: TranslationKey,
  vars?: Record<string, string | number>
) => string;

export type BilingualPicker = (en: string, ar: string) => string;

export function createL(locale: Locale): BilingualPicker {
  return (en, ar) => (locale === "ar" ? ar : en);
}

export function createTranslator(locale: Locale): Translator {
  const dict = DICTIONARIES[locale] ?? DICTIONARIES.en;
  return (key, vars) => {
    let text = dict[key] ?? DICTIONARIES.en[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        text = text.replaceAll(`{${k}}`, String(v));
      }
    }
    return text;
  };
}

const ROLE_AR: Record<string, string> = {
  admin: "مدير النظام",
  supervisor: "مشرف إنتاج",
  operator: "مشغل ماكينة",
  accountant: "محاسب",
  viewer: "مراقب",
};

const ROLE_EN: Record<string, string> = {
  admin: "Admin",
  supervisor: "Supervisor",
  operator: "Operator",
  accountant: "Accountant",
  viewer: "Viewer",
};

export function translateRole(role: string, locale: Locale): string {
  const key = role.trim().toLowerCase();
  if (locale === "ar") return ROLE_AR[key] ?? role;
  return ROLE_EN[key] ?? role;
}

const STATUS_AR: Record<string, string> = {
  in_progress: "قيد التنفيذ",
  running: "يعمل الآن",
  active: "نشط",
  completed: "مكتمل",
  complete: "مكتمل",
  done: "منجز",
  aborted: "متوقف / ملغى",
  cancelled: "ملغى",
  canceled: "ملغى",
  pending: "قيد الانتظار",
  draft: "مسودة",
  confirmed: "مؤكد",
  in_production: "قيد الإنتاج",
  qc_pending: "بانتظار فحص الجودة",
  ready: "جاهز",
  dispatched: "تم الشحن",
  delivered: "تم التسليم",
  open: "مفتوح",
  closed: "مغلق",
  resolved: "تمت المعالجة",
  fixed: "تم الإصلاح",
  ignored: "متجاهل",
  retired: "مُحال للتقاعد",
  maintenance: "صيانة",
  worn: "متآكل",
  re_grooving: "إعادة تجويف",
  regrooving: "إعادة تخديد",
  recoating: "إعادة تلبيس بولي يوريثان",
  mounted: "مُركّب على الماكينة",
  spare: "احتياطي",
  standby: "جاهز (احتياطي)",
  overdue: "متأخر",
  due_soon: "مستحق قريباً",
  ok: "سليم",
  healthy: "سليم",
  warning: "تحذير",
  critical: "حرج",
  error: "خطأ",
  check: "فحص",
  info: "معلومة",
  available: "متاح",
  allocated: "مخصص",
  consumed: "مستهلك",
  quarantined: "معزول للجودة",
  reserved: "محجوز",
  sold: "مُباع",
  in_yard: "في الساحة",
  on_saw: "على المنشار",
  in_stock: "في المخزون",
  shipped: "تم الشحن",
  fulfilled: "تم التسليم بالكامل",
  retire: "إحالة للاستبدال",
  inspect: "فحص مطلوب",
  inspection: "فحص مطلوب",
  matched: "مطابق",
  deviated: "منحرف",
  pass: "ناجح",
  fail: "فاشل",
  planned: "مخطط",
  scheduled: "مجدول",
  high: "مرتفع",
  medium: "متوسط",
  low: "منخفض",
};

export function translateStatus(status: string, locale: Locale): string {
  if (!status) return "—";
  if (locale !== "ar") return status;
  const key = status.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return STATUS_AR[key] ?? status;
}

const DOWNTIME_CAT_AR: Record<string, string> = {
  "block loading": "تحميل الكتلة",
  "wire dressing / splice": "تجهيز / لحام السلك",
  "roller groove change": "تغيير مجاري البكرات",
  "preventive maintenance": "صيانة وقائية",
  "power outage": "انقطاع الكهرباء",
  "shift handover": "تسليم الوردية",
  "holiday / off-shift": "عطلة / خارج الوردية",
  unclassified: "غير مصنف",
  "wire break / splice": "انقطاع / لحام السلك",
  "spool change": "تغيير بكر",
  "wire tension / slip": "شد السلك / انزلاق",
  "tension / sensor check": "فحص الشد / الحساس",
  "operator inspection": "فحص المشغل",
  "machine adjustment": "ضبط الماكينة",
  "coolant / water": "المياه / التبريد",
  maintenance: "صيانة",
  "block shift / clamping": "تحرك الكتلة / التثبيت",
  "water / coolant": "المياه / التبريد",
  "reinforcement / coolant inserts": "التدعيم / إدخال حشوات التبريد",
  "mechanical / roller": "ميكانيكي / بكرات",
  "electrical / drive": "كهربائي / محركات",
  "operator pause": "إيقاف المشغل",
  other: "أخرى",
};

export function translateDowntimeCategory(
  category: string,
  locale: Locale
): string {
  if (!category) return "—";
  if (locale !== "ar") return category;
  return DOWNTIME_CAT_AR[category.trim().toLowerCase()] ?? category;
}

const INVENTORY_CAT_AR: Record<string, string> = {
  diamond_wire: "سلك ماسي",
  guide_rollers: "بكرات التوجيه",
  diamond_beads: "خرز ماسي",
  coolant: "مواد التبريد",
  spares: "قطع غيار",
  resin_epoxy: "ريزن وإيبوكسي",
  fiber_mesh: "شبك فايبر",
  polishing_abrasives: "أحجار ومواد تلميع",
  cutting_blades: "أسطوانات وديسكات قص",
  consumables: "مستهلكات",
  lubricants: "زيوت وشحوم",
  electrical: "قطع كهربائية",
};

export function translateInventoryCategory(
  category: string,
  locale: Locale
): string {
  if (!category) return "—";
  if (locale !== "ar") return category;
  return INVENTORY_CAT_AR[category.trim().toLowerCase()] ?? category;
}

const CONDITION_AR: Record<string, string> = {
  good: "جيد",
  "needs inspection": "يحتاج فحص",
  "worn / attention": "متآكل / يحتاج انتباه",
  "critical / fault": "حرج / عطل",
  new: "جديد",
  fair: "مقبول",
  poor: "ضعيف",
};

export function translateCondition(condition: string, locale: Locale): string {
  if (!condition) return "—";
  if (locale !== "ar") return condition;
  return CONDITION_AR[condition.trim().toLowerCase()] ?? condition;
}

const DAYS_EN = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const DAYS_AR = [
  "الأحد",
  "الإثنين",
  "الثلاثاء",
  "الأربعاء",
  "الخميس",
  "الجمعة",
  "السبت",
];

export function translateDayOfWeek(dow: number, locale: Locale): string {
  const idx = ((Math.trunc(dow) % 7) + 7) % 7;
  return locale === "ar" ? DAYS_AR[idx] : DAYS_EN[idx];
}
