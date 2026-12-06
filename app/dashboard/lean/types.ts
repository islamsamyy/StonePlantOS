import type {
  FiveSAuditRow,
  FiveSSummary,
  SmedLogRow,
  SmedSummary,
  VsmSummary,
} from "@/lib/lean";

export interface AndonCallRow {
  id: number;
  machine_code: string;
  operation_id: number | null;
  call_type: string;
  severity: string;
  status: string;
  notes: string | null;
  raised_by: string | null;
  acknowledged_by: string | null;
  acknowledged_at: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  response_min: number | null;
  resolution_min: number | null;
  created_at: string;
}

export interface KaizenActionRow {
  id: number;
  title: string;
  category: string;
  fishbone_cause: string;
  why_1: string | null;
  why_2: string | null;
  why_3: string | null;
  why_4: string | null;
  why_5: string | null;
  root_cause: string | null;
  countermeasure: string | null;
  owner_name: string | null;
  due_date: string | null;
  status: string;
  before_kpi: string | null;
  after_kpi: string | null;
  created_at: string;
  updated_at: string;
}

export interface KanbanRawBlock {
  id: number;
  block_code: string;
  stone_name: string;
  length_mm: number;
  width_mm: number;
  height_mm: number;
  volume_m3: number | null;
  location: string | null;
  status: string;
  received_at: string;
}

export interface KanbanOperation {
  operation_id: number;
  machine_code: string;
  stone_names: string | null;
  status: string;
  area_m2: number | null;
  started_at: string | null;
  ended_at: string | null;
  hasQc: boolean;
}

export interface KanbanSlabBundle {
  id: number;
  bundle_code: string;
  stone_name: string;
  thickness_mm: number;
  grade: string;
  slab_count: number;
  area_m2: number;
  location: string | null;
  status: string;
  produced_at: string;
}

export interface LeanHubProps {
  migrationMissing: boolean;
  canWrite: boolean;
  canDelete: boolean;
  machines: Array<{ code: string; name: string; status: string }>;
  operators: string[];
  activeOperations: Array<{
    operation_id: number;
    machine_code: string;
    stone_names: string | null;
  }>;
  andonCalls: AndonCallRow[];
  smedLogs: SmedLogRow[];
  smedSummary: SmedSummary;
  kaizenActions: KaizenActionRow[];
  fiveSAudits: FiveSAuditRow[];
  fiveSSummary: FiveSSummary;
  vsmSummary: VsmSummary;
  vsmSampleInfo: {
    opsCount: number;
    smedCount: number;
    blocksCount: number;
  };
  kanban: {
    rawBlocks: KanbanRawBlock[];
    operations: KanbanOperation[];
    slabBundles: KanbanSlabBundle[];
    activeSawCount: number;
  };
  initialTab?: string;
}
