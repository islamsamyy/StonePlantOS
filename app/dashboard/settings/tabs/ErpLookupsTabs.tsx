"use client";

import {
  formatMoney,
  type MachineRecord,
  type PlatformConfig,
} from "@/lib/platform-config";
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
  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={isPending}
        className="px-2 py-1 rounded border border-error/40 text-error hover:bg-error/10 text-[10px] font-bold uppercase cursor-pointer"
      >
        {isPending ? "..." : "Remove"}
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
          title="ERP Operational Rules & Document Numbering"
          subtitle="Default saw, document prefixes, standard slab thickness, CSV upload limits, live polling, and workflow enforcement toggles."
          rightSlot={
            canManageErp && (
              <SaveButton pending={erpAction.isPending} label="Save ERP Rules" />
            )
          }
        >
          <ActionStatusBanner state={erpAction.state} />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className={LABEL_CLS}>Default Machine Code</label>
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
              <label className={LABEL_CLS}>Sales Order Prefix</label>
              <input
                type="text"
                name="order_prefix"
                defaultValue={erp.order_prefix}
                disabled={!canManageErp}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Work Order Prefix</label>
              <input
                type="text"
                name="work_order_prefix"
                defaultValue={erp.work_order_prefix}
                disabled={!canManageErp}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Default Slab Thickness (mm)</label>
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
              <label className={LABEL_CLS}>Max CSV Upload Size (MB)</label>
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
              <label className={LABEL_CLS}>Live Jobs Refresh Interval (sec)</label>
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
                    Auto-Deduct Wire Inventory
                  </div>
                  <div className="text-[11px] text-outline">
                    Flag wire usage for stock movement sync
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
                    Require QC Before Fulfilling
                  </div>
                  <div className="text-[11px] text-outline">
                    Enforce quality inspection before closing orders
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
          title={`Global Unit Costing Rates (${loc.currency_code} — cost_inputs)`}
          subtitle="Plant-wide default rates feeding operation_cost_kpis, Energy, and Wires pages."
          rightSlot={
            canManageCosting && (
              <SaveButton pending={globalCostAction.isPending} label="Save Global Rates" />
            )
          }
        >
          <ActionStatusBanner state={globalCostAction.state} />
          <input type="hidden" name="stone_id" value="" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 font-mono">
            <div>
              <label className={LABEL_CLS}>Wire ({loc.currency_symbol}/m)</label>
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
              <label className={LABEL_CLS}>Electricity ({loc.currency_symbol}/kWh)</label>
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
              <label className={LABEL_CLS}>Labour ({loc.currency_symbol}/h)</label>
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
              <label className={LABEL_CLS}>Depreciation ({loc.currency_symbol}/h)</label>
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
              <label className={LABEL_CLS}>Selling ({loc.currency_symbol}/m²)</label>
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
        title="Per-Stone Costing & Selling Price Overrides"
        subtitle="Override wire wear cost, tariff, or target selling price for specific marble/granite varieties (area-weighted automatically in operation_cost_kpis)."
      >
        <ActionStatusBanner state={stoneCostAction.state} />

        <div className="overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="bg-surface-container-low text-outline text-[10px] uppercase tracking-wider h-9">
                <th className="px-3 py-2">Stone Type</th>
                <th className="px-3 py-2 text-right">Wire / m</th>
                <th className="px-3 py-2 text-right">Power / kWh</th>
                <th className="px-3 py-2 text-right">Labour / h</th>
                <th className="px-3 py-2 text-right">Depr. / h</th>
                <th className="px-3 py-2 text-right">Selling / m²</th>
                {canManageCosting && <th className="px-3 py-2 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/40">
              {stoneOverrides.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-4 text-center text-outline">
                    No per-stone overrides configured. All stones currently inherit the global rates above.
                  </td>
                </tr>
              ) : (
                stoneOverrides.map((row) => (
                  <tr key={row.id}>
                    <td className="px-3 py-2.5 font-sans font-semibold text-on-surface">
                      {row.stone_id ? stoneMap.get(row.stone_id) ?? `Stone #${row.stone_id}` : "Global"}
                    </td>
                    <td className="px-3 py-2.5 text-right">{formatMoney(row.wire_price_per_m, loc)}</td>
                    <td className="px-3 py-2.5 text-right">{formatMoney(row.electricity_price_per_kwh, loc, { decimals: 3 })}</td>
                    <td className="px-3 py-2.5 text-right">{formatMoney(row.labour_rate_per_h, loc)}</td>
                    <td className="px-3 py-2.5 text-right">{formatMoney(row.depreciation_per_h, loc)}</td>
                    <td className="px-3 py-2.5 text-right text-tertiary font-bold">{formatMoney(row.selling_price_per_m2, loc)}</td>
                    {canManageCosting && (
                      <td className="px-3 py-2.5 text-right">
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
              <label className={LABEL_CLS}>Stone *</label>
              <select name="stone_id" required className={INPUT_CLS}>
                <option value="">Select Stone...</option>
                {stones.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>Wire / m</label>
              <input type="number" step="0.01" name="wire_price_per_m" required defaultValue={globalCost?.wire_price_per_m ?? erp.default_wire_price_per_m} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>kWh Rate</label>
              <input type="number" step="0.001" name="electricity_price_per_kwh" required defaultValue={globalCost?.electricity_price_per_kwh ?? erp.default_electricity_price_per_kwh} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>Labour / h</label>
              <input type="number" step="0.1" name="labour_rate_per_h" required defaultValue={globalCost?.labour_rate_per_h ?? erp.default_labour_rate_per_h} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>Depr. / h</label>
              <input type="number" step="0.1" name="depreciation_per_h" required defaultValue={globalCost?.depreciation_per_h ?? erp.default_depreciation_per_h} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>Selling / m²</label>
              <input type="number" step="0.1" name="selling_price_per_m2" required defaultValue={globalCost?.selling_price_per_m2 ?? erp.default_selling_price_per_m2} className={INPUT_CLS} />
            </div>
            <div className="flex justify-end">
              <SaveButton pending={stoneCostAction.isPending} label="Upsert" icon="add" />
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

  const l = config.lookups_config;

  return (
    <form action={formAction} className="space-y-space-md">
      <SettingsSectionCard
        icon="list_alt"
        title="Controlled Dropdown Dictionaries & Categories"
        subtitle="Edit selectable dropdown lists across Downtime, Operations, Inventory, and Shift Logs without code changes. Enter one item per line."
        rightSlot={
          canManage && <SaveButton pending={isPending} label="Save Dictionaries" />
        }
      >
        <ActionStatusBanner state={state} />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className={LABEL_CLS}>
              Inter-Op Downtime Categories ({l.downtime_categories.length})
            </label>
            <textarea
              name="downtime_categories"
              rows={8}
              defaultValue={l.downtime_categories.join("\n")}
              disabled={!canManage}
              className={`${INPUT_CLS} font-mono leading-relaxed`}
            />
            <span className="text-[11px] text-outline block mt-1">
              Used in Downtime Gap Classification (<code className="font-mono">/dashboard/downtime</code>)
            </span>
          </div>

          <div>
            <label className={LABEL_CLS}>
              In-Operation Stop Categories ({l.in_op_stop_categories.length})
            </label>
            <textarea
              name="in_op_stop_categories"
              rows={8}
              defaultValue={l.in_op_stop_categories.join("\n")}
              disabled={!canManage}
              className={`${INPUT_CLS} font-mono leading-relaxed`}
            />
            <span className="text-[11px] text-outline block mt-1">
              Used when tagging mid-cut velocity=0 stops
            </span>
          </div>

          <div>
            <label className={LABEL_CLS}>
              Inventory SKU Categories ({l.inventory_categories.length})
            </label>
            <textarea
              name="inventory_categories"
              rows={8}
              defaultValue={l.inventory_categories.join("\n")}
              disabled={!canManage}
              className={`${INPUT_CLS} font-mono leading-relaxed`}
            />
            <span className="text-[11px] text-outline block mt-1">
              Used in Warehouse Inventory SKU creation (<code className="font-mono">/dashboard/inventory</code>)
            </span>
          </div>

          <div>
            <label className={LABEL_CLS}>
              Measurement Units ({l.inventory_units.length})
            </label>
            <textarea
              name="inventory_units"
              rows={5}
              defaultValue={l.inventory_units.join("\n")}
              disabled={!canManage}
              className={`${INPUT_CLS} font-mono leading-relaxed`}
            />
          </div>

          <div className="md:col-span-2">
            <label className={LABEL_CLS}>
              Equipment &amp; Stone Inspection Conditions ({l.condition_options.length})
            </label>
            <textarea
              name="condition_options"
              rows={5}
              defaultValue={l.condition_options.join("\n")}
              disabled={!canManage}
              className={`${INPUT_CLS} font-mono leading-relaxed`}
            />
          </div>
        </div>
      </SettingsSectionCard>
    </form>
  );
}
