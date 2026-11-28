"use client";

import {
  formatMoney,
  type MachineRecord,
  type PlatformConfig,
} from "@/lib/platform-config";
import { useLocale } from "@/app/components/LocaleProvider";
import {
  deleteStoneCostInputAction,
  updateErpConfigAction,
  updateLookupsConfigAction,
  upsertCostInputAction,
} from "../actions";
import {
  ActionStatusBanner,
  INPUT_CLS,
  LABEL_CLS,
  SaveButton,
  SettingsSectionCard,
  useSettingsAction,
} from "../components/SettingsFormFeedback";

export interface CostInputRow {
  id: number;
  stone_id: number | null;
  wire_price_per_m: number;
  electricity_price_per_kwh: number;
  labour_rate_per_h: number;
  depreciation_per_h: number;
  selling_price_per_m2: number;
}

export interface StoneOption {
  id: number;
  name: string;
}

function DeleteCostOverrideBtn({ id }: { id: number }) {
  const { formAction, isPending } = useSettingsAction(deleteStoneCostInputAction);
  const { l } = useLocale();
  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={isPending}
        className="px-2 py-1 rounded border border-error/40 text-error hover:bg-error/10 text-[10px] font-bold uppercase cursor-pointer"
      >
        {isPending ? "..." : l("Remove", "إزالة")}
      </button>
    </form>
  );
}

export function ErpCostingTab({
  config,
  machines,
  costInputs,
  stones,
  canManageErp,
  canManageCosting,
}: {
  config: PlatformConfig;
  machines: MachineRecord[];
  costInputs: CostInputRow[];
  stones: StoneOption[];
  canManageErp: boolean;
  canManageCosting: boolean;
}) {
  const erpAction = useSettingsAction(updateErpConfigAction);
  const globalCostAction = useSettingsAction(upsertCostInputAction);
  const stoneCostAction = useSettingsAction(upsertCostInputAction);
  const { l } = useLocale();

  const erp = config.erp_config;
  const loc = config.localization_config;
  const globalCost = costInputs.find((c) => c.stone_id === null);
  const stoneOverrides = costInputs.filter((c) => c.stone_id !== null);
  const stoneMap = new Map(stones.map((s) => [s.id, s.name]));

  return (
    <div className="space-y-space-md">
      {/* ERP Operational Rules */}
      <form action={erpAction.formAction}>
        <SettingsSectionCard
          icon="tune"
          title={l("ERP Operational Rules & Document Numbering", "قواعد تشغيل ERP وترقيم المستندات")}
          subtitle={l(
            "Default saw, document prefixes, standard slab thickness, CSV upload limits, live polling, and workflow enforcement toggles.",
            "المنشار الافتراضي وبادئات المستندات وسُمك اللوح القياسي وحدود رفع CSV ومعدل التحديث المباشر وخيارات ضبط سير العمل."
          )}
          rightSlot={
            canManageErp && (
              <SaveButton pending={erpAction.isPending} label={l("Save ERP Rules", "حفظ قواعد ERP")} />
            )
          }
        >
          <ActionStatusBanner state={erpAction.state} />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className={LABEL_CLS}>{l("Default Machine Code", "رمز الماكينة الافتراضي")}</label>
              <select
                name="default_machine_code"
                defaultValue={erp.default_machine_code}
                disabled={!canManageErp}
                className={`${INPUT_CLS} font-mono`}
              >
                {machines.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code} — {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Sales Order Prefix", "بادئة طلب البيع")}</label>
              <input
                type="text"
                name="order_prefix"
                defaultValue={erp.order_prefix}
                disabled={!canManageErp}
                dir="ltr"
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Work Order Prefix", "بادئة أمر العمل")}</label>
              <input
                type="text"
                name="work_order_prefix"
                defaultValue={erp.work_order_prefix}
                disabled={!canManageErp}
                dir="ltr"
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Default Slab Thickness (mm)", "سُمك اللوح الافتراضي (mm)")}</label>
              <input
                type="number"
                step="1"
                name="default_slab_thickness_mm"
                defaultValue={erp.default_slab_thickness_mm}
                disabled={!canManageErp}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Max CSV Upload Size (MB)", "الحد الأقصى لرفع CSV (MB)")}</label>
              <input
                type="number"
                min={1}
                max={100}
                name="csv_max_upload_mb"
                defaultValue={erp.csv_max_upload_mb}
                disabled={!canManageErp}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Live Jobs Refresh Interval (sec)", "فاصل تحديث التشغيل المباشر (ثانية)")}</label>
              <input
                type="number"
                min={5}
                max={300}
                name="live_poll_interval_sec"
                defaultValue={erp.live_poll_interval_sec}
                disabled={!canManageErp}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <label className="flex items-start gap-2 p-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60 cursor-pointer">
                <input
                  type="checkbox"
                  name="auto_deduct_wire_inventory"
                  defaultChecked={erp.auto_deduct_wire_inventory}
                  disabled={!canManageErp}
                  className="mt-0.5 accent-secondary"
                />
                <div>
                  <div className="text-xs font-semibold text-on-surface">
                    {l("Auto-Deduct Wire Inventory", "خصم مخزون السلك تلقائياً")}
                  </div>
                  <div className="text-[11px] text-outline">
                    {l("Flag wire usage for stock movement sync", "تعليم استهلاك السلك لمزامنة حركة المخزون")}
                  </div>
                </div>
              </label>
              <label className="flex items-start gap-2 p-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60 cursor-pointer">
                <input
                  type="checkbox"
                  name="require_qc_before_fulfill"
                  defaultChecked={erp.require_qc_before_fulfill}
                  disabled={!canManageErp}
                  className="mt-0.5 accent-secondary"
                />
                <div>
                  <div className="text-xs font-semibold text-on-surface">
                    {l("Require QC Before Fulfilling", "اشتراط فحص الجودة قبل الإغلاق")}
                  </div>
                  <div className="text-[11px] text-outline">
                    {l("Enforce quality inspection before closing orders", "فرض فحص الجودة قبل تسليم وإغلاق الطلبات")}
                  </div>
                </div>
              </label>
            </div>
          </div>

          {/* Fallback baseline rates stored inside settings.erp_config */}
          <input type="hidden" name="default_wire_price_per_m" value={globalCost?.wire_price_per_m ?? erp.default_wire_price_per_m} />
          <input type="hidden" name="default_electricity_price_per_kwh" value={globalCost?.electricity_price_per_kwh ?? erp.default_electricity_price_per_kwh} />
          <input type="hidden" name="default_labour_rate_per_h" value={globalCost?.labour_rate_per_h ?? erp.default_labour_rate_per_h} />
          <input type="hidden" name="default_depreciation_per_h" value={globalCost?.depreciation_per_h ?? erp.default_depreciation_per_h} />
          <input type="hidden" name="default_selling_price_per_m2" value={globalCost?.selling_price_per_m2 ?? erp.default_selling_price_per_m2} />
        </SettingsSectionCard>
      </form>

      {/* Global Cost Inputs */}
      <form action={globalCostAction.formAction}>
        <SettingsSectionCard
          icon="request_quote"
          title={l(
            `Global Unit Costing Rates (${loc.currency_code} — cost_inputs)`,
            `أسعار التكاليف العامة للوحدة (${loc.currency_code} — cost_inputs)`
          )}
          subtitle={l(
            "Plant-wide default rates feeding operation_cost_kpis, Energy, and Wires pages.",
            "الأسعار الافتراضية على مستوى المصنع التي تغذي حسابات التكلفة والطاقة والأسلاك."
          )}
          rightSlot={
            canManageCosting && (
              <SaveButton pending={globalCostAction.isPending} label={l("Save Global Rates", "حفظ الأسعار العامة")} />
            )
          }
        >
          <ActionStatusBanner state={globalCostAction.state} />
          <input type="hidden" name="stone_id" value="" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 font-mono">
            <div>
              <label className={LABEL_CLS}>{l(`Wire (${loc.currency_symbol}/m)`, `السلك (${loc.currency_symbol}/m)`)}</label>
              <input
                type="number"
                step="0.01"
                name="wire_price_per_m"
                defaultValue={globalCost?.wire_price_per_m ?? erp.default_wire_price_per_m}
                disabled={!canManageCosting}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l(`Electricity (${loc.currency_symbol}/kWh)`, `الكهرباء (${loc.currency_symbol}/kWh)`)}</label>
              <input
                type="number"
                step="0.001"
                name="electricity_price_per_kwh"
                defaultValue={globalCost?.electricity_price_per_kwh ?? erp.default_electricity_price_per_kwh}
                disabled={!canManageCosting}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l(`Labour (${loc.currency_symbol}/h)`, `العمالة (${loc.currency_symbol}/h)`)}</label>
              <input
                type="number"
                step="0.1"
                name="labour_rate_per_h"
                defaultValue={globalCost?.labour_rate_per_h ?? erp.default_labour_rate_per_h}
                disabled={!canManageCosting}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l(`Depreciation (${loc.currency_symbol}/h)`, `الإهلاك (${loc.currency_symbol}/h)`)}</label>
              <input
                type="number"
                step="0.1"
                name="depreciation_per_h"
                defaultValue={globalCost?.depreciation_per_h ?? erp.default_depreciation_per_h}
                disabled={!canManageCosting}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l(`Selling (${loc.currency_symbol}/m²)`, `البيع (${loc.currency_symbol}/m²)`)}</label>
              <input
                type="number"
                step="0.1"
                name="selling_price_per_m2"
                defaultValue={globalCost?.selling_price_per_m2 ?? erp.default_selling_price_per_m2}
                disabled={!canManageCosting}
                className={INPUT_CLS}
              />
            </div>
          </div>
        </SettingsSectionCard>
      </form>

      {/* Per-Stone Costing Overrides Matrix */}
      <SettingsSectionCard
        icon="view_in_ar"
        title={l("Per-Stone Costing & Selling Price Overrides", "تخصيص التكلفة وسعر البيع حسب نوع الرخام")}
        subtitle={l(
          "Override wire wear cost, tariff, or target selling price for specific marble/granite varieties (area-weighted automatically in operation_cost_kpis).",
          "خصّص تكلفة تآكل السلك أو تعريفة الكهرباء أو سعر البيع المستهدف لأصناف معينة من الرخام/الجرانيت (يُحسب المرجّح بالمساحة تلقائياً)."
        )}
      >
        <ActionStatusBanner state={stoneCostAction.state} />

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
          <table className="w-full text-start border-collapse text-xs font-mono">
            <thead>
              <tr className="bg-surface-container-low text-outline text-[10px] uppercase tracking-wider h-9">
                <th className="px-3 py-2">{l("Stone Type", "نوع الرخام")}</th>
                <th className="px-3 py-2 text-end">{l("Wire / m", "السلك / m")}</th>
                <th className="px-3 py-2 text-end">{l("Power / kWh", "الطاقة / kWh")}</th>
                <th className="px-3 py-2 text-end">{l("Labour / h", "العمالة / h")}</th>
                <th className="px-3 py-2 text-end">{l("Depr. / h", "الإهلاك / h")}</th>
                <th className="px-3 py-2 text-end">{l("Selling / m²", "البيع / m²")}</th>
                {canManageCosting && <th className="px-3 py-2 text-end">{l("Action", "إجراء")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40">
              {stoneOverrides.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-4 text-center text-outline">
                    {l(
                      "No per-stone overrides configured. All stones currently inherit the global rates above.",
                      "لا توجد تخصيصات حسب نوع الرخام. تعتمد جميع الأصناف حالياً الأسعار العامة أعلاه."
                    )}
                  </td>
                </tr>
              ) : (
                stoneOverrides.map((row) => (
                  <tr key={row.id}>
                    <td className="px-3 py-2.5 font-sans font-semibold text-on-surface">
                      {row.stone_id ? stoneMap.get(row.stone_id) ?? l(`Stone #${row.stone_id}`, `رخام #${row.stone_id}`) : l("Global", "عام")}
                    </td>
                    <td className="px-3 py-2.5 text-end">{formatMoney(row.wire_price_per_m, loc)}</td>
                    <td className="px-3 py-2.5 text-end">{formatMoney(row.electricity_price_per_kwh, loc, { decimals: 3 })}</td>
                    <td className="px-3 py-2.5 text-end">{formatMoney(row.labour_rate_per_h, loc)}</td>
                    <td className="px-3 py-2.5 text-end">{formatMoney(row.depreciation_per_h, loc)}</td>
                    <td className="px-3 py-2.5 text-end text-tertiary font-bold">{formatMoney(row.selling_price_per_m2, loc)}</td>
                    {canManageCosting && (
                      <td className="px-3 py-2.5 text-end">
                        <DeleteCostOverrideBtn id={row.id} />
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {canManageCosting && stones.length > 0 && (
          <form
            action={stoneCostAction.formAction}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5 p-3.5 rounded-xl bg-surface-container-lowest border border-outline-variant/60 items-end font-mono"
          >
            <div>
              <label className={LABEL_CLS}>{l("Stone *", "نوع الرخام *")}</label>
              <select name="stone_id" required className={INPUT_CLS}>
                <option value="">{l("Select Stone...", "اختر نوع الرخام...")}</option>
                {stones.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Wire / m", "السلك / m")}</label>
              <input type="number" step="0.01" name="wire_price_per_m" required defaultValue={globalCost?.wire_price_per_m ?? erp.default_wire_price_per_m} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("kWh Rate", "سعر kWh")}</label>
              <input type="number" step="0.001" name="electricity_price_per_kwh" required defaultValue={globalCost?.electricity_price_per_kwh ?? erp.default_electricity_price_per_kwh} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Labour / h", "العمالة / h")}</label>
              <input type="number" step="0.1" name="labour_rate_per_h" required defaultValue={globalCost?.labour_rate_per_h ?? erp.default_labour_rate_per_h} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Depr. / h", "الإهلاك / h")}</label>
              <input type="number" step="0.1" name="depreciation_per_h" required defaultValue={globalCost?.depreciation_per_h ?? erp.default_depreciation_per_h} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Selling / m²", "البيع / m²")}</label>
              <input type="number" step="0.1" name="selling_price_per_m2" required defaultValue={globalCost?.selling_price_per_m2 ?? erp.default_selling_price_per_m2} className={INPUT_CLS} />
            </div>
            <div className="flex justify-end">
              <SaveButton pending={stoneCostAction.isPending} label={l("Upsert", "حفظ")} icon="add" />
            </div>
          </form>
        )}
      </SettingsSectionCard>
    </div>
  );
}

export function LookupsTab({
  config,
  canManage,
}: {
  config: PlatformConfig;
  canManage: boolean;
}) {
  const { state, formAction, isPending } = useSettingsAction(
    updateLookupsConfigAction
  );
  const { l } = useLocale();

  const lookups = config.lookups_config;

  return (
    <form action={formAction} className="space-y-space-md">
      <SettingsSectionCard
        icon="list_alt"
        title={l("Controlled Dropdown Dictionaries & Categories", "قواميس وفئات القوائم المنسدلة")}
        subtitle={l(
          "Edit selectable dropdown lists across Downtime, Operations, Inventory, and Shift Logs without code changes. Enter one item per line.",
          "عدّل القوائم المنسدلة القابلة للاختيار في التوقفات والعمليات والمخزون وسجلات الورديات دون تعديل الكود. أدخل عنصراً واحداً في كل سطر."
        )}
        rightSlot={
          canManage && <SaveButton pending={isPending} label={l("Save Dictionaries", "حفظ القواميس")} />
        }
      >
        <ActionStatusBanner state={state} />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className={LABEL_CLS}>
              {l(
                `Inter-Op Downtime Categories (${lookups.downtime_categories.length})`,
                `فئات التوقف بين العمليات (${lookups.downtime_categories.length})`
              )}
            </label>
            <textarea
              name="downtime_categories"
              rows={8}
              defaultValue={lookups.downtime_categories.join("\n")}
              disabled={!canManage}
              className={`${INPUT_CLS} font-mono leading-relaxed`}
            />
            <span className="text-[11px] text-outline block mt-1">
              {l(
                "Used in Downtime Gap Classification (/dashboard/downtime)",
                "تُستخدم في تصنيف فجوات التوقف (/dashboard/downtime)"
              )}
            </span>
          </div>

          <div>
            <label className={LABEL_CLS}>
              {l(
                `In-Operation Stop Categories (${lookups.in_op_stop_categories.length})`,
                `فئات التوقف أثناء العملية (${lookups.in_op_stop_categories.length})`
              )}
            </label>
            <textarea
              name="in_op_stop_categories"
              rows={8}
              defaultValue={lookups.in_op_stop_categories.join("\n")}
              disabled={!canManage}
              className={`${INPUT_CLS} font-mono leading-relaxed`}
            />
            <span className="text-[11px] text-outline block mt-1">
              {l(
                "Used when tagging mid-cut velocity=0 stops",
                "تُستخدم عند تصنيف توقفات منتصف النشر (السرعة = 0)"
              )}
            </span>
          </div>

          <div>
            <label className={LABEL_CLS}>
              {l(
                `Inventory SKU Categories (${lookups.inventory_categories.length})`,
                `فئات أصناف المخزون (${lookups.inventory_categories.length})`
              )}
            </label>
            <textarea
              name="inventory_categories"
              rows={8}
              defaultValue={lookups.inventory_categories.join("\n")}
              disabled={!canManage}
              className={`${INPUT_CLS} font-mono leading-relaxed`}
            />
            <span className="text-[11px] text-outline block mt-1">
              {l(
                "Used in Warehouse Inventory SKU creation (/dashboard/inventory)",
                "تُستخدم عند إنشاء أصناف المستودع (/dashboard/inventory)"
              )}
            </span>
          </div>

          <div>
            <label className={LABEL_CLS}>
              {l(
                `Measurement Units (${lookups.inventory_units.length})`,
                `وحدات القياس (${lookups.inventory_units.length})`
              )}
            </label>
            <textarea
              name="inventory_units"
              rows={5}
              defaultValue={lookups.inventory_units.join("\n")}
              disabled={!canManage}
              className={`${INPUT_CLS} font-mono leading-relaxed`}
            />
          </div>

          <div className="md:col-span-2">
            <label className={LABEL_CLS}>
              {l(
                `Equipment & Stone Inspection Conditions (${lookups.condition_options.length})`,
                `حالات فحص المعدات والرخام (${lookups.condition_options.length})`
              )}
            </label>
            <textarea
              name="condition_options"
              rows={5}
              defaultValue={lookups.condition_options.join("\n")}
              disabled={!canManage}
              className={`${INPUT_CLS} font-mono leading-relaxed`}
            />
          </div>
        </div>
      </SettingsSectionCard>
    </form>
  );
}
