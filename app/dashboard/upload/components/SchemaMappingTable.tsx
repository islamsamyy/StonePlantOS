"use client";

import { useState } from "react";

export interface SchemaMappingRow {
  rawHeader: string;
  erpField: string;
  datatype: string;
  previewValue: string;
  validationStatus: "VALID" | "RESOLVED" | "IN RANGE" | "CLAMP RULE ON" | "CATALOG LINKED" | "NOMINAL";
  isNumericValue?: boolean;
}

const DEFAULT_MAPPING_ROWS: SchemaMappingRow[] = [
  {
    rawHeader: "timestamp_utc",
    erpField: "telemetry_timestamp",
    datatype: "ISO8601 UTC",
    previewValue: "2024-10-31T14:22:01.000Z",
    validationStatus: "VALID",
  },
  {
    rawHeader: "saw_id",
    erpField: "machine_asset_code",
    datatype: "VARCHAR(32)",
    previewValue: "SAW_01_DF2000",
    validationStatus: "RESOLVED",
  },
  {
    rawHeader: "downfeed_rate_mmpm",
    erpField: "downfeed_velocity",
    datatype: "DECIMAL(6,2) mm/min",
    previewValue: "3.12",
    validationStatus: "IN RANGE",
    isNumericValue: true,
  },
  {
    rawHeader: "hyd_tension_kg",
    erpField: "hydraulic_wire_tension",
    datatype: "FLOAT (kg/wire)",
    previewValue: "280.40",
    validationStatus: "CLAMP RULE ON",
    isNumericValue: true,
  },
  {
    rawHeader: "motor_pwr_kw",
    erpField: "spindle_power_consumption",
    datatype: "FLOAT (kW)",
    previewValue: "84.20",
    validationStatus: "VALID",
    isNumericValue: true,
  },
  {
    rawHeader: "stone_grade",
    erpField: "raw_material_hardness_id",
    datatype: "FOREIGN_KEY",
    previewValue: "SPANISH_EMPERADOR_H10",
    validationStatus: "CATALOG LINKED",
  },
  {
    rawHeader: "coolant_flow_lpm",
    erpField: "coolant_flow_rate",
    datatype: "DECIMAL(6,1) L/min",
    previewValue: "420.0",
    validationStatus: "IN RANGE",
    isNumericValue: true,
  },
  {
    rawHeader: "cut_depth_z_mm",
    erpField: "current_cut_depth_z",
    datatype: "DECIMAL(7,2) mm",
    previewValue: "340.80",
    validationStatus: "VALID",
    isNumericValue: true,
  },
  {
    rawHeader: "diamond_spd_mps",
    erpField: "wire_linear_speed",
    datatype: "DECIMAL(5,2) m/s",
    previewValue: "32.40",
    validationStatus: "IN RANGE",
    isNumericValue: true,
  },
  {
    rawHeader: "wire_count",
    erpField: "active_wire_count",
    datatype: "INTEGER",
    previewValue: "68",
    validationStatus: "VALID",
    isNumericValue: true,
  },
  {
    rawHeader: "cycle_code",
    erpField: "production_cycle_id",
    datatype: "VARCHAR(64)",
    previewValue: "CYC-20241031-S1",
    validationStatus: "RESOLVED",
  },
  {
    rawHeader: "operator_id",
    erpField: "operator_badge_number",
    datatype: "VARCHAR(16)",
    previewValue: "OP-782 (Tarek Zaki)",
    validationStatus: "CATALOG LINKED",
  },
  {
    rawHeader: "pulley_rpm",
    erpField: "flywheel_rotation_rpm",
    datatype: "DECIMAL(6,1) RPM",
    previewValue: "1,140.0",
    validationStatus: "VALID",
    isNumericValue: true,
  },
  {
    rawHeader: "vibration_rms",
    erpField: "bearing_vibration_index",
    datatype: "FLOAT (mm/s²)",
    previewValue: "0.42",
    validationStatus: "NOMINAL",
    isNumericValue: true,
  },
];

interface SchemaMappingTableProps {
  onToast?: (message: string, icon?: string, isError?: boolean) => void;
}

export default function SchemaMappingTable({ onToast }: SchemaMappingTableProps) {
  const [rows] = useState<SchemaMappingRow[]>(DEFAULT_MAPPING_ROWS);
  const [searchQuery, setSearchQuery] = useState("");

  const filteredRows = rows.filter(
    (row) =>
      row.rawHeader.toLowerCase().includes(searchQuery.toLowerCase()) ||
      row.erpField.toLowerCase().includes(searchQuery.toLowerCase()) ||
      row.datatype.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleReset = () => {
    setSearchQuery("");
    if (onToast) {
      onToast("Schema mapping reset to standard WireCut CNC v4.2 baseline.", "refresh", false);
    }
  };

  return (
    <div className="bg-surface-container rounded-xl p-space-lg border border-outline-variant/40 space-y-space-md">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-space-sm pb-space-xs border-b border-outline-variant/30">
        <div>
          <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline flex items-center gap-1.5 font-mono">
            <span className="material-symbols-outlined text-[15px] text-secondary">
              hub
            </span>
            STEP 2: SCHEMA RECONCILIATION &amp; FIELD ALIGNMENT
          </span>
          <h2 className="font-headline-sm text-headline-sm text-on-surface mt-0.5">
            Ingress Payload → WireCut Standard Data Model
          </h2>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-label-sm text-label-sm text-tertiary bg-tertiary/10 border border-tertiary/20 px-2.5 py-1 rounded font-mono font-semibold">
            14 / 14 COLUMNS MATCHED (100%)
          </span>
          <div className="relative">
            <span className="material-symbols-outlined absolute left-2 top-1/2 -translate-y-1/2 text-outline text-[14px]">
              filter_list
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter columns..."
              className="h-7 pl-7 pr-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-[12px] font-mono placeholder:text-outline focus:outline-none focus:border-secondary transition-colors w-36 lg:w-48"
            />
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="px-space-sm py-1 rounded bg-surface-container-high hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface font-label-sm text-label-sm uppercase transition-colors font-mono font-medium border border-outline-variant/50"
          >
            Reset Mapping Preset
          </button>
        </div>
      </div>

      {/* Mapping Table Grid */}
      <div className="overflow-x-auto rounded-lg bg-surface-container-lowest border border-outline-variant/40">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-surface-container-low text-outline font-label-sm text-label-sm uppercase tracking-wider h-9 font-mono border-b border-outline-variant/40">
              <th className="px-space-md py-1.5">Raw Source Header (CSV)</th>
              <th className="px-space-md py-1.5 text-center w-12">Connector</th>
              <th className="px-space-md py-1.5">WireCut ERP Target Field</th>
              <th className="px-space-md py-1.5">Cast Datatype</th>
              <th className="px-space-md py-1.5">Parsed Preview Value</th>
              <th className="px-space-md py-1.5 text-right">Validation</th>
            </tr>
          </thead>
          <tbody className="font-data-table text-data-table divide-y divide-surface-container-high/40 font-mono">
            {filteredRows.map((row) => (
              <tr
                key={row.rawHeader}
                className="hover:bg-surface-container-high/50 transition-colors"
              >
                <td className="px-space-md py-2 text-primary font-medium">
                  {row.rawHeader}
                </td>
                <td className="px-space-md py-2 text-center text-outline">
                  <span className="material-symbols-outlined text-[16px] text-secondary">
                    arrow_right_alt
                  </span>
                </td>
                <td className="px-space-md py-2 text-on-surface font-semibold">
                  {row.erpField}
                </td>
                <td className="px-space-md py-2">
                  <span className="px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant font-label-sm text-[11px] font-mono border border-outline-variant/40">
                    {row.datatype}
                  </span>
                </td>
                <td
                  className={`px-space-md py-2 text-on-surface-variant font-mono tabular-nums ${
                    row.isNumericValue ? "text-secondary font-medium" : ""
                  }`}
                >
                  {row.previewValue}
                </td>
                <td className="px-space-md py-2 text-right">
                  <span className="inline-flex items-center gap-1.5 text-tertiary font-label-sm text-[11px] font-mono font-medium">
                    <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse" />
                    {row.validationStatus}
                  </span>
                </td>
              </tr>
            ))}
            {filteredRows.length === 0 && (
              <tr>
                <td
                  colSpan={6}
                  className="px-space-md py-6 text-center text-outline font-mono text-sm"
                >
                  No fields matched filter &quot;{searchQuery}&quot;
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
