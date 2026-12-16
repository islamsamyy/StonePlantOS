import React from "react";
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const { mockUseLocale, mockUseToast, mockFloorActions } = vi.hoisted(() => ({
  mockUseLocale: () => ({
    locale: "en" as const,
    dir: "ltr" as const,
    isRtl: false,
    isPending: false,
    setLocale: vi.fn(),
    toggleLocale: vi.fn(),
    syncPlantDefault: vi.fn(),
    t: (key: string) => key,
    l: (en: string) => en,
  }),
  mockUseToast: () => ({
    pushToast: vi.fn(),
  }),
  mockFloorActions: {
    completeStageRunAction: vi.fn(),
    splitBundleAction: vi.fn(),
    serializeBundleAction: vi.fn(),
  },
}));

vi.mock("../app/components/LocaleProvider", () => ({
  useLocale: mockUseLocale,
}));
vi.mock("@/app/components/LocaleProvider", () => ({
  useLocale: mockUseLocale,
}));

vi.mock("../app/components/ToastProvider", () => ({
  useToast: mockUseToast,
}));
vi.mock("@/app/components/ToastProvider", () => ({
  useToast: mockUseToast,
}));

vi.mock("../app/dashboard/floor-terminal/actions", () => mockFloorActions);
vi.mock("@/app/dashboard/floor-terminal/actions", () => mockFloorActions);

vi.mock("@/lib/kpi", async () => await import("../lib/kpi"));
vi.mock("@/lib/platform-config", async () => await import("../lib/platform-config"));
vi.mock("@/lib/stoneplant", async () => await import("../lib/stoneplant"));
vi.mock("../app/dashboard/block-yard/actions", () => ({
  createRawBlockAction: vi.fn(),
  createSlabBundleAction: vi.fn(),
  deleteRawBlockAction: vi.fn(),
  deleteSlabBundleAction: vi.fn(),
  updateRawBlockAction: vi.fn(),
  updateRawBlockStatusAction: vi.fn(),
  updateSlabBundleAction: vi.fn(),
  updateSlabBundleStatusAction: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: vi.fn(),
    push: vi.fn(),
  }),
  usePathname: () => "/dashboard/floor-terminal",
}));

import { FloorTerminalClient } from "../app/dashboard/floor-terminal/FloorTerminalClient";
import { SlabsRegistryClient } from "../app/dashboard/slabs/SlabsRegistryClient";
import {
  BundleCostAndActionsPanel,
  RegisterRawBlockForm,
  RegisterSlabBundleForm,
} from "../app/dashboard/block-yard/BlockYardPanels";
import { NAV_EN, NAV_AR } from "../lib/i18n/dictionaries/nav";
import { DEFAULT_PLATFORM_CONFIG } from "../lib/platform-config";

describe("StonePlant UI smoke tests", () => {
  it("renders FloorTerminalClient with machine/stage selection, QR scan button, meter area, breakage, and auto-split controls", () => {
    const html = renderToStaticMarkup(
      <FloorTerminalClient
        machines={[
          {
            code: "RESIN-01",
            name: "Auto Resin Line 1",
            stage_type: "resin",
            machine_type: "resin_line",
          },
          {
            code: "POL-01",
            name: "Polisher Line 1",
            stage_type: "polishing",
            machine_type: "polisher",
          },
        ]}
        bundles={[
          {
            id: 10,
            bundle_code: "BND-2026-01",
            stone_name: "Galala Classic",
            grade: "A",
            slab_count: 24,
            area_m2: 112.5,
            current_stage: "raw_sawn",
            is_serialized: false,
          },
        ]}
        slabs={[
          {
            id: 101,
            slab_code: "SLB-2026-001",
            bundle_id: 10,
            stone_name: "Galala Classic",
            net_area_m2: 4.5,
            grade: "A",
            current_stage: "resined",
            status: "in_stock",
          },
        ]}
        inventoryItems={[
          {
            id: 5,
            item_code: "CHEM-RESIN-A",
            name: "Epoxy Resin A",
            category: "resin",
            unit: "kg",
            unit_cost: 6.5,
            stock_qty: 120,
          },
        ]}
      />
    );

    expect(html).toContain("RESIN-01");
    expect(html).toContain("Auto Resin Line 1");
    expect(html).toContain("Scan QR");
    expect(html).toContain("Meter Area");
    expect(html).toContain("Breakage");
    expect(html).toContain("Auto-Split");
    expect(html).toContain("BND-2026-01");
    expect(html).toContain("Epoxy Resin A");
  });

  it("renders SlabsRegistryClient with slab_cost_kpis, em-dash for null cost/m2, and QrLabelSheet print trigger", () => {
    const html = renderToStaticMarkup(
      <SlabsRegistryClient
        loc={DEFAULT_PLATFORM_CONFIG.localization_config}
        slabs={[
          {
            slab_id: 101,
            slab_code: "SLB-2026-001",
            bundle_id: 10,
            bundle_code: "BND-2026-01",
            slab_index: 1,
            stone_id: 1,
            stone_name: "Galala Classic",
            net_length_mm: 2800,
            net_width_mm: 1600,
            thickness_mm: 20,
            net_area_m2: 4.48,
            grade: "A",
            current_stage: "polished",
            status: "in_stock",
            total_accumulated_cost: 180.5,
            effective_cost_per_m2: 40.29,
          },
          {
            slab_id: 102,
            slab_code: "SLB-2026-002",
            bundle_id: 10,
            bundle_code: "BND-2026-01",
            slab_index: 2,
            stone_id: 1,
            stone_name: "Galala Classic",
            net_length_mm: 2800,
            net_width_mm: 1600,
            thickness_mm: 20,
            net_area_m2: 4.48,
            grade: "broken",
            current_stage: "polishing",
            status: "scrapped",
            total_accumulated_cost: 0,
            effective_cost_per_m2: null,
          },
        ]}
      />
    );

    expect(html).toContain("SLB-2026-001");
    expect(html).toContain("SLB-2026-002");
    expect(html).toContain("40.29");
    expect(html).toContain("—");
    expect(html).not.toContain("NaN");
    expect(html).toContain("Print Labels");
    expect(html).toContain("Polished");
    expect(html).toContain("Polishing");
    expect(html).not.toContain(">polished<");
    expect(html).not.toContain(">polishing<");
  });

  it("renders BlockYardPanels with localized stage labels, em-dash for null transport/squaring costs, gross dim inputs, and rawBlockId selector", () => {
    const html = renderToStaticMarkup(
      <div>
        <RegisterRawBlockForm
          stones={[{ id: 1, name: "Galala Classic" }]}
          currencySymbol="$"
        />
        <RegisterSlabBundleForm
          stones={[{ id: 1, name: "Galala Classic" }]}
          recentOps={[{ operation_id: 108, stone_names: "Galala Classic" }]}
          rawBlocks={[
            { id: 11, block_code: "BLK-2026-01", stone_name: "Galala Classic" },
          ]}
          defaultThicknessMm={20}
        />
        <BundleCostAndActionsPanel
          blocks={[
            {
              id: 11,
              block_code: "BLK-2026-01",
              stone_id: 1,
              stone_name: "Galala Classic",
              quarry: null,
              supplier: null,
              length_mm: 2800,
              width_mm: 1600,
              height_mm: 1500,
              gross_length_mm: 2950,
              gross_width_mm: 1750,
              gross_height_mm: 1650,
              transport_cost: null,
              squaring_cost: null,
              weight_tons: null,
              purchase_cost: 2400,
              location: "Yard A",
              notes: null,
              status: "in_yard",
            },
          ]}
          bundleCosts={[
            {
              bundle_id: 10,
              bundle_code: "BND-2026-01",
              stone_name: "Galala Classic",
              thickness_mm: 20,
              grade: "A",
              current_stage: "resined",
              status: "in_stock",
              is_serialized: false,
              good_slab_count: 20,
              broken_slab_count: 0,
              good_area_m2: 96,
              block_landed_cost: 2400,
              sawing_cost: 800,
              downstream_cost: 350,
              total_accumulated_cost: 3550,
              effective_cost_per_m2: 36.98,
            },
          ]}
          rawBundleMap={{}}
          stones={[{ id: 1, name: "Galala Classic" }]}
          recentOps={[]}
          canManageBundles={false}
          loc={DEFAULT_PLATFORM_CONFIG.localization_config}
        />
      </div>
    );

    expect(html).toContain('name="grossLengthMm"');
    expect(html).toContain('name="transportCost"');
    expect(html).toContain('name="squaringCost"');
    expect(html).toContain('name="rawBlockId"');
    expect(html).toContain("BLK-2026-01");
    expect(html).toContain("Resined");
    expect(html).not.toContain("resined ·");
    expect(html).toContain(">—</td>");
  });

  it("includes Floor Terminal and QR Slabs nav keys in both EN and AR dictionaries", () => {
    const requiredKeys = [
      "nav.item.floorTerminal",
      "nav.item.slabs",
      "nav.title.floorTerminal",
      "nav.title.slabs",
    ] as const;

    for (const key of requiredKeys) {
      expect(NAV_EN[key]).toBeTruthy();
      expect(NAV_AR[key]).toBeTruthy();
      expect(NAV_EN[key].trim().length).toBeGreaterThan(0);
      expect(NAV_AR[key].trim().length).toBeGreaterThan(0);
    }
  });
});
