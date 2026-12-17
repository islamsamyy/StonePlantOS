import type { TenantLimits } from "./quotas";

export type PlanId = "starter" | "pro" | "enterprise";

export interface PlanDefinition {
  id: PlanId;
  name: string;
  nameAr: string;
  priceMonthlyUsd: number;
  description: string;
  descriptionAr: string;
  limits: TenantLimits;
  features: string[];
  featuresAr: string[];
  stripePriceEnvKey?: string;
}

export const SAAS_PLANS: Record<PlanId, PlanDefinition> = {
  starter: {
    id: "starter",
    name: "Starter",
    nameAr: "البداية (Starter)",
    priceMonthlyUsd: 0,
    description: "For small workshops getting started with multi-wire tracking.",
    descriptionAr: "للورش والمصانع الصغيرة لبدء متابعة ماكينات المنشار.",
    limits: { max_machines: 2, max_users: 5 },
    features: [
      "Up to 2 multi-wire saw machines",
      "Up to 5 team members",
      "CSV & live telemetry ingestion",
      "Standard KPIs & shift reports",
    ],
    featuresAr: [
      "حتى ماكينتي منشار (2 MWS)",
      "حتى 5 مستخدمين",
      "استيراد ملفات CSV والبيانات الحية",
      "مؤشرات الأداء وتقارير الورديات",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    nameAr: "الاحترافية (Pro)",
    priceMonthlyUsd: 99,
    description: "For growing marble & granite plants running multiple lines.",
    descriptionAr: "لمصانع الرخام والجرانيت المتوسطة متعددة الخطوط.",
    limits: { max_machines: 10, max_users: 25 },
    features: [
      "Up to 10 multi-wire saw machines",
      "Up to 25 team members",
      "Custom subdomain & white-label branding",
      "AI Plant Analyst & Wire Break Guard",
    ],
    featuresAr: [
      "حتى 10 ماكينات منشار",
      "حتى 25 مستخدماً",
      "رابط فرعي خاص وهوية بصرية كاملة",
      "محلل الذكاء الاصطناعي وحماية انقطاع السلك",
    ],
    stripePriceEnvKey: "STRIPE_PRICE_PRO",
  },
  enterprise: {
    id: "enterprise",
    name: "Enterprise",
    nameAr: "المؤسسات (Enterprise)",
    priceMonthlyUsd: 299,
    description: "For industrial groups with multi-plant operations & custom domains.",
    descriptionAr: "للمجموعات الصناعية الكبرى مع دومين خاص ودعم مخصص.",
    limits: { max_machines: 100, max_users: 100 },
    features: [
      "Up to 100 multi-wire saw machines",
      "Up to 100 team members",
      "Custom domain + dedicated ingest API keys",
      "Priority SLA & multi-plant analytics",
    ],
    featuresAr: [
      "حتى 100 ماكينة منشار",
      "حتى 100 مستخدم",
      "دومين خاص ومفاتيح ربط مستقلة",
      "أولوية دعم وتحليلات متعددة المصانع",
    ],
    stripePriceEnvKey: "STRIPE_PRICE_ENTERPRISE",
  },
};

export function getPlanDefinition(plan: string | null | undefined): PlanDefinition {
  if (plan === "pro" || plan === "enterprise" || plan === "starter") {
    return SAAS_PLANS[plan];
  }
  return SAAS_PLANS.starter;
}
