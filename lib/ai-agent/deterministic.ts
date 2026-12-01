import type {
  AiProviderKind,
  EvidenceBlock,
  MemoryCategory,
  ToolCallLog,
} from "./types";
import {
  type AiToolContext,
  type ToolExecutionResult,
  getCostingAndMargins,
  getDowntimeAndStops,
  getExecutiveOverview,
  getMachineHealthAndEnergy,
  getOperatorPerformance,
  getOrdersAndInventory,
  getRollerGrooveStatus,
  getStoneAndBlockAnalytics,
  getWirePerformance,
  saveFactoryMemory,
  searchFactoryMemory,
} from "./tools";

export type AgentIntent =
  | "overview"
  | "costing"
  | "wires"
  | "grooves"
  | "downtime"
  | "stones"
  | "orders"
  | "health"
  | "operators"
  | "memory";

export interface AgentTurnOutput {
  content: string;
  mode: "llm" | "deterministic";
  provider: AiProviderKind;
  toolCalls: ToolCallLog[];
  evidence: EvidenceBlock[];
  suggestedFollowUps: string[];
  fallbackNotice?: string;
}

export interface ParsedIntent {
  locale: "en" | "ar";
  intents: AgentIntent[];
  daysOverride: number | null;
  memorySavePayload: {
    title: string;
    content: string;
    category: MemoryCategory;
  } | null;
}

const ARABIC_RE = /[\u0600-\u06FF]/;

function inferMemoryCategory(text: string): MemoryCategory {
  const t = text.toLowerCase();
  if (/(wire|bead|spool|سلك|أسلاك|خرز)/i.test(t)) return "wire";
  if (/(groove|drum|roller|رولر|أخدود|أخاديد|أسطوان)/i.test(t)) return "groove";
  if (/(stone|marble|granite|block|slab|حجر|رخام|جرانيت|كتل|ألواح)/i.test(t))
    return "stone";
  if (/(cost|margin|profit|price|تكلف|ربح|هامش|سعر)/i.test(t)) return "costing";
  if (/(downtime|stop|idle|عطل|توقف|أعطال)/i.test(t)) return "downtime";
  if (/(motor|temp|bearing|energy|kwh|محرك|حرارة|طاقة|كهرباء|صيانة)/i.test(t))
    return "machine";
  if (/(order|customer|stock|inventory|طلب|عميل|مخزون)/i.test(t)) return "order";
  if (/(operator|shift|مشغل|وردية|فني)/i.test(t)) return "shift";
  return "general";
}

function extractDaysOverride(text: string): number | null {
  const lower = text.toLowerCase();
  const explicit = lower.match(/(?:last|past|آخر)\s+(\d{1,3})\s*(?:d|day|days|يوم|أيام)/i);
  if (explicit) {
    const n = Number(explicit[1]);
    if (Number.isFinite(n) && n >= 1 && n <= 3650) return n;
  }
  if (/(today|اليوم)/i.test(lower)) return 1;
  if (/(this week|last week|7 days|7d|أسبوع|اسبوع)/i.test(lower)) return 7;
  if (/(this month|last month|30 days|30d|شهر)/i.test(lower)) return 30;
  if (/(quarter|90 days|90d|ربع)/i.test(lower)) return 90;
  if (/(all time|overall|كل الفترات|منذ البداية)/i.test(lower)) return 3650;
  return null;
}

export function detectIntentAndParams(
  message: string,
  fallbackLocale: "en" | "ar" = "en"
): ParsedIntent {
  const trimmed = message.trim();
  const locale: "en" | "ar" = ARABIC_RE.test(trimmed) ? "ar" : fallbackLocale;
  const daysOverride = extractDaysOverride(trimmed);

  // Check explicit memory-save commands (EN / AR)
  const memMatch = trimmed.match(
    /^(?:remember|save note|save memory|note to memory|تذكر|احفظ ملاحظة|احفظ في الذاكرة)\s*[:：\-]?\s*(.+)$/i
  );
  if (memMatch && memMatch[1].trim().length >= 2) {
    const body = memMatch[1].trim();
    const title =
      body.length > 64 ? `${body.slice(0, 61).trimEnd()}...` : body;
    return {
      locale,
      intents: ["memory"],
      daysOverride,
      memorySavePayload: {
        title,
        content: body,
        category: inferMemoryCategory(body),
      },
    };
  }

  const lower = trimmed.toLowerCase();
  const intents: AgentIntent[] = [];

  if (/(cost|margin|profit|revenue|expense|تكلف|تكاليف|هامش|ربح|إيراد|سعر)/i.test(lower)) {
    intents.push("costing");
  }
  if (/(wire|spool|bead|diamond|سلك|أسلاك|اسلاك|خرز|ماسي)/i.test(lower)) {
    intents.push("wires");
  }
  if (/(groove|drum|roller|polyurethane|regroove|أخدود|أخاديد|اخاديد|رولر|أسطوان|تخديد)/i.test(lower)) {
    intents.push("grooves");
  }
  if (/(downtime|stop|idle|gap|failure|توقف|أعطال|اعطال|فواصل|عطل)/i.test(lower)) {
    intents.push("downtime");
  }
  if (/(stone|marble|granite|block|yard|slab|حجر|أحجار|احجار|رخام|جرانيت|كتل|ساحة|ألواح)/i.test(lower)) {
    intents.push("stones");
  }
  if (/(order|customer|deliver|inventory|stock|spare|طلب|طلبات|عميل|عملاء|مخزون|مستودع)/i.test(lower)) {
    intents.push("orders");
  }
  if (/(health|energy|power|kwh|motor|temp|bearing|maintenance|work order|طاقة|كهرباء|محرك|حرارة|صحة|صيانة)/i.test(lower)) {
    intents.push("health");
  }
  if (/(operator|shift|crew|staff|مشغل|مشغلين|وردية|ورديات|فني)/i.test(lower)) {
    intents.push("operators");
  }
  if (/(memory|notes|remembered|pinned|ذاكرة|الذاكرة|ملاحظات|المحفوظ)/i.test(lower)) {
    intents.push("memory");
  }
  if (/(overview|summary|kpi|alert|executive|dashboard|ملخص|تنفيذي|مؤشرات|تنبيه|تنبيهات|تقرير)/i.test(lower)) {
    if (!intents.includes("overview")) intents.unshift("overview");
  }

  if (intents.length === 0) {
    intents.push("overview");
  }

  return {
    locale,
    intents: intents.slice(0, 3),
    daysOverride,
    memorySavePayload: null,
  };
}

function summarizeToolResult(
  res: ToolExecutionResult,
  locale: "en" | "ar"
): string {
  const s = res.summary;
  const isAr = locale === "ar";

  switch (res.toolName) {
    case "get_executive_overview":
      if ((s.operationsCount as number) === 0) {
        return isAr
          ? `**ملخص الإنتاج:** لا توجد عمليات مسجلة في الفترة المحددة. درجة جودة البيانات: **${s.dataQualityScorePct}%**، التنبيهات النشطة: **${s.totalAlerts}**.`
          : `**Executive Overview:** No operations recorded in the selected window. Data quality score is **${s.dataQualityScorePct}%** with **${s.totalAlerts}** active alerts.`;
      }
      return isAr
        ? `**ملخص الإنتاج (${s.days} يوم):** تم تنفيذ **${s.operationsCount}** عملية بإجمالي **${s.totalAreaM2} م²** (${s.totalSlabs} لوح) بمعدل **${s.avgRateM2H} م²/ساعة** ونسبة تشغيل **${s.utilizationPct}%**. متوسط استهلاك السلك **${s.avgWirePerM2} م/م²**، الطاقة **${s.avgKwhPerM2} ك.و.س/م²**، والتنبيهات الحرجة **${s.criticalAlerts}** من أصل **${s.totalAlerts}**.`
        : `**Executive Overview (${s.days}d):** **${s.operationsCount}** operations produced **${s.totalAreaM2} m²** (${s.totalSlabs} slabs) at **${s.avgRateM2H} m²/h** with **${s.utilizationPct}%** utilization. Average wire wear is **${s.avgWirePerM2} m/m²**, energy intensity **${s.avgKwhPerM2} kWh/m²**, with **${s.criticalAlerts}** critical alerts out of **${s.totalAlerts}**.`;

    case "get_costing_and_margins":
      return isAr
        ? `**التكاليف والهوامش:** عبر **${s.operationsCount}** عملية، بلغ متوسط التكلفة **${s.avgCostPerM2}/م²** وهامش الربح الإجمالي **${s.marginPct}%** (حصة السلك **${s.wireCostSharePct}%** والكهرباء **${s.powerCostSharePct}%** من التكلفة).`
        : `**Costing & Margins:** Across **${s.operationsCount}** operations, average unit cost is **${s.avgCostPerM2}/m²** with a **${s.marginPct}%** gross margin (wire accounts for **${s.wireCostSharePct}%** and power **${s.powerCostSharePct}%** of total cost).`;

    case "get_wire_performance":
      return isAr
        ? `**أسلاك الماس:** يوجد **${s.activeWires}** سلك نشط من أصل **${s.totalWires}** بمتوسط استهلاك **${s.avgWearMPerM2} م/م²**. عدد الأسلاك القريبة من الحد الأدنى لقطر الخرزة: **${s.nearEndOfLifeCount}**.`
        : `**Diamond Wires:** **${s.activeWires}** active spools out of **${s.totalWires}** tracked, averaging **${s.avgWearMPerM2} m/m²**. Spools near minimum bead diameter: **${s.nearEndOfLifeCount}**.`;

    case "get_roller_groove_status":
      return isAr
        ? `**أسطوانات وأخاديد الرولر:** **${s.mountedDrums}** أسطوانة مركبة من أصل **${s.totalDrums}**، مع **${s.wornOrNearLimitSets}** مجموعة أخاديد وصلت إلى 85% أو أكثر من عمرها.`
        : `**Roller Drums & Grooves:** **${s.mountedDrums}** mounted drums out of **${s.totalDrums}**, with **${s.wornOrNearLimitSets}** groove sets at or above 85% wear.`;

    case "get_downtime_and_stops":
      return isAr
        ? `**الأعطال والتوقفات:** إجمالي وقت التوقف **${s.totalDowntimeHours} ساعة** (منها **${s.interCutGapHours} ساعة** بين العمليات و**${s.inOpStopHours} ساعة** توقفات أثناء النشر).`
        : `**Downtime & Stops:** Total downtime is **${s.totalDowntimeHours}h** (**${s.interCutGapHours}h** inter-cut gaps + **${s.inOpStopHours}h** in-operation stops).`;

    case "get_stone_and_block_analytics":
      return isAr
        ? `**الأحجار وساحة الكتل:** تم تحليل **${s.stoneTypesCount}** نوع حجر؛ يوجد **${s.rawBlocksInYard}** كتلة خام في الساحة و**${s.availableSlabsM2} م²** ألواح متاحة.`
        : `**Stones & Block Yard:** **${s.stoneTypesCount}** stone types tracked; **${s.rawBlocksInYard}** raw blocks in yard and **${s.availableSlabsM2} m²** of available slab stock.`;

    case "get_orders_and_inventory":
      return isAr
        ? `**الطلبات والمخزون:** يوجد **${s.openOrders}** طلب مفتوح (**${s.overdueOrders}** متأخر)، و**${s.lowStockCount}** صنف مخزون عند أو تحت حد إعادة الطلب.`
        : `**Orders & Inventory:** **${s.openOrders}** open orders (**${s.overdueOrders}** overdue) and **${s.lowStockCount}** inventory items at or below reorder level.`;

    case "get_machine_health_and_energy":
      return isAr
        ? `**صحة الماكينة والطاقة:** أقصى حرارة محرك مسجلة **${s.peakMotorTempC} °C**، كثافة الطاقة **${s.kwhPerM2} ك.و.س/م²**، وعدد أوامر الصيانة المفتوحة **${s.openWorkOrders}**.`
        : `**Machine Health & Energy:** Peak motor temperature **${s.peakMotorTempC} °C**, energy intensity **${s.kwhPerM2} kWh/m²**, and **${s.openWorkOrders}** open maintenance work orders.`;

    case "get_operator_performance":
      return isAr
        ? `**أداء المشغلين:** تم استعراض بيانات **${s.operatorsCount}** مشغل في الجدول المرفق.`
        : `**Operator Performance:** Ranked **${s.operatorsCount}** operators by output, cut rate, and idle time below.`;

    case "search_factory_memory":
      if (res.memoryWarning) {
        return isAr
          ? `**ذاكرة المصنع:** يرجى تطبيق الترحيل \`019_ai_agent_memory.sql\` في Supabase لتفعيل الذاكرة الدائمة.`
          : `**Factory Memory:** ${res.memoryWarning}`;
      }
      return isAr
        ? `**ذاكرة المصنع:** تم العثور على **${s.count}** ملاحظة محفوظة في Supabase.`
        : `**Factory Memory:** Found **${s.count}** saved memory note(s) in Supabase.`;

    case "save_factory_memory":
      if (res.memoryWarning || !s.saved) {
        return isAr
          ? `تعذر حفظ الملاحظة في Supabase: ${res.memoryWarning ?? s.error ?? "تحقق من الترحيل 019"}`
          : `Could not save memory note: ${res.memoryWarning ?? s.error ?? "check migration 019"}`;
      }
      return isAr
        ? `تم حفظ الملاحظة بنجاح في **ذاكرة المصنع (Supabase)** وستظهر تلقائياً في التحليلات القادمة.`
        : `Saved to **Supabase Factory Memory**. I will automatically recall this note in future analyses.`;

    default:
      return "";
  }
}

function buildFollowUps(intents: AgentIntent[], locale: "en" | "ar"): string[] {
  const isAr = locale === "ar";
  if (intents.includes("costing")) {
    return isAr
      ? [
          "ما هي أعلى الأسلاك استهلاكاً؟",
          "حلل أسباب التوقف آخر 30 يوم",
          "اعرض أداء الأحجار وساحة الكتل",
        ]
      : [
          "Which wire spools have the highest wear?",
          "Break down downtime causes over the last 30 days",
          "Show stone productivity & block yard stock",
        ];
  }
  if (intents.includes("wires") || intents.includes("grooves")) {
    return isAr
      ? [
          "اعرض التكاليف وهامش الربح آخر 30 يوم",
          "ما حالة أسطوانات وأخاديد الرولر؟",
          "تذكر: راجع سلك النشر قبل الوردية القادمة",
        ]
      : [
          "Show costing & gross margins for last 30 days",
          "Check roller drum & groove health",
          "Show machine health and open work orders",
        ];
  }
  return isAr
    ? [
        "ما هي تكلفة المتر وهامش الربح آخر 30 يوم؟",
        "ما هي أبرز أسباب التوقفات؟",
        "اعرض حالة الطلبات المفتوحة والمخزون المنخفض",
      ]
    : [
        "What is our cost per m² and gross margin over the last 30 days?",
        "What are the top downtime causes?",
        "Show open orders and low-stock consumables",
      ];
}

export async function runDeterministicAnalyst(
  ctx: AiToolContext,
  message: string,
  sourceConversationId?: string | null
): Promise<AgentTurnOutput> {
  const parsed = detectIntentAndParams(message, ctx.locale);
  const effectiveCtx: AiToolContext = {
    ...ctx,
    locale: parsed.locale,
    days: parsed.daysOverride ?? ctx.days,
  };

  if (parsed.memorySavePayload) {
    const res = await saveFactoryMemory(effectiveCtx, {
      ...parsed.memorySavePayload,
      sourceConversationId: sourceConversationId ?? null,
    });
    return {
      content: summarizeToolResult(res, effectiveCtx.locale),
      mode: "deterministic",
      provider: "deterministic",
      toolCalls: [{ name: res.toolName, args: parsed.memorySavePayload }],
      evidence: res.evidence,
      suggestedFollowUps: buildFollowUps(["memory"], effectiveCtx.locale),
    };
  }

  const runners: Record<AgentIntent, () => Promise<ToolExecutionResult>> = {
    overview: () => getExecutiveOverview(effectiveCtx),
    costing: () => getCostingAndMargins(effectiveCtx),
    wires: () => getWirePerformance(effectiveCtx),
    grooves: () => getRollerGrooveStatus(effectiveCtx),
    downtime: () => getDowntimeAndStops(effectiveCtx),
    stones: () => getStoneAndBlockAnalytics(effectiveCtx),
    orders: () => getOrdersAndInventory(effectiveCtx),
    health: () => getMachineHealthAndEnergy(effectiveCtx),
    operators: () => getOperatorPerformance(effectiveCtx),
    memory: () => searchFactoryMemory(effectiveCtx, message),
  };

  const results = await Promise.all(parsed.intents.map((intent) => runners[intent]()));
  const sections = results
    .map((r) => summarizeToolResult(r, effectiveCtx.locale))
    .filter(Boolean);
  const evidence = results.flatMap((r) => r.evidence);
  const toolCalls: ToolCallLog[] = results.map((r) => ({
    name: r.toolName,
    args: { days: effectiveCtx.days, machineCode: effectiveCtx.machineCode ?? null },
  }));

  return {
    content: sections.join("\n\n"),
    mode: "deterministic",
    provider: "deterministic",
    toolCalls,
    evidence,
    suggestedFollowUps: buildFollowUps(parsed.intents, effectiveCtx.locale),
  };
}
