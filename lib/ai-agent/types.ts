import { z } from "zod";
import type { UserRole } from "../auth";

export const MANAGER_AI_ROLES: readonly UserRole[] = [
  "admin",
  "supervisor",
  "accountant",
] as const;

export const MEMORY_CATEGORIES = [
  "general",
  "wire",
  "groove",
  "stone",
  "costing",
  "downtime",
  "machine",
  "order",
  "shift",
] as const;

export type MemoryCategory = (typeof MEMORY_CATEGORIES)[number];
export type MemoryScope = "plant" | "personal";
export type AiMode = "llm" | "deterministic";
export type AiProviderKind = "google" | "openai" | "anthropic" | "deterministic";

export interface AiProviderStatus {
  mode: AiMode;
  provider: AiProviderKind;
  model: string | null;
  configuredProviders: AiProviderKind[];
}

export interface EvidenceMetricItem {
  label: string;
  value: string;
  sublabel?: string;
  tone?: "default" | "good" | "warn" | "critical";
}

export interface EvidenceMetricsBlock {
  kind: "metrics";
  title: string;
  items: EvidenceMetricItem[];
}

export interface EvidenceTableBlock {
  kind: "table";
  title: string;
  columns: string[];
  rows: string[][];
}

export interface EvidenceAlertBlock {
  kind: "alert";
  title: string;
  severity: "info" | "warn" | "critical";
  message: string;
}

export type EvidenceBlock =
  | EvidenceMetricsBlock
  | EvidenceTableBlock
  | EvidenceAlertBlock;

export interface ToolCallLog {
  name: string;
  args: Record<string, unknown>;
}

export interface AiConversationRow {
  id: string;
  user_id: string;
  title: string;
  locale: "en" | "ar";
  machine_code: string | null;
  created_at: string;
  updated_at: string;
}

export interface AiMessageRow {
  id: number;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  mode: AiMode;
  provider: string | null;
  tool_calls: ToolCallLog[];
  evidence: EvidenceBlock[];
  created_at: string;
}

export interface AiMemoryNoteRow {
  id: number;
  created_by: string | null;
  scope: MemoryScope;
  category: MemoryCategory;
  title: string;
  content: string;
  machine_code: string | null;
  source_conversation_id: string | null;
  is_pinned: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export const chatRequestSchema = z.object({
  conversationId: z.string().uuid().optional().nullable(),
  message: z.string().trim().min(1, "Message is required").max(4000),
  locale: z.enum(["en", "ar"]).optional(),
  machineCode: z.string().trim().max(40).optional().nullable(),
  days: z.number().int().min(1).max(3650).optional(),
  preferOffline: z.boolean().optional(),
});

export const createMemoryNoteSchema = z.object({
  title: z.string().trim().min(2, "Title is required").max(160),
  content: z.string().trim().min(2, "Content is required").max(2000),
  category: z.enum(MEMORY_CATEGORIES).default("general"),
  scope: z.enum(["plant", "personal"]).default("plant"),
  machine_code: z.string().trim().max(40).optional().nullable(),
  source_conversation_id: z.string().uuid().optional().nullable(),
  is_pinned: z.boolean().default(false),
});

export const updateMemoryNoteSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  content: z.string().trim().min(2).max(2000).optional(),
  category: z.enum(MEMORY_CATEGORIES).optional(),
  scope: z.enum(["plant", "personal"]).optional(),
  is_pinned: z.boolean().optional(),
  is_active: z.boolean().optional(),
});
