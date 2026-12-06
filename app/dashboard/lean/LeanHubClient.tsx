"use client";

import { useState } from "react";
import { useLocale } from "@/app/components/LocaleProvider";
import { PageHeroBanner } from "@/app/dashboard/components/PageHeroBanner";
import AndonTab from "./AndonTab";
import SmedTab from "./SmedTab";
import KanbanTab from "./KanbanTab";
import KaizenTab from "./KaizenTab";
import FiveSTab from "./FiveSTab";
import VsmTab from "./VsmTab";
import type { LeanHubProps } from "./types";

type TabId = "andon" | "smed" | "kanban" | "kaizen" | "five_s" | "vsm";

const TABS: Array<{
  id: TabId;
  icon: string;
  en: string;
  ar: string;
  pack: "2" | "3";
}> = [
  { id: "andon", icon: "campaign", en: "Andon", ar: "نداء أندون", pack: "2" },
  { id: "smed", icon: "timer", en: "SMED Timer", ar: "مؤقت SMED", pack: "2" },
  { id: "kanban", icon: "view_kanban", en: "Kanban Board", ar: "لوحة كانبان", pack: "2" },
  { id: "kaizen", icon: "psychology", en: "Kaizen / 5-Whys", ar: "كايزن و 5-Whys", pack: "3" },
  { id: "five_s", icon: "cleaning_services", en: "5S Audits", ar: "تقييمات 5S", pack: "3" },
  { id: "vsm", icon: "conversion_path", en: "Value Stream (VSM)", ar: "خريطة القيمة VSM", pack: "3" },
];

export default function LeanHubClient(props: LeanHubProps) {
  const { l } = useLocale();
  const validInitial = TABS.some((t) => t.id === props.initialTab)
    ? (props.initialTab as TabId)
    : "andon";
  const [activeTab, setActiveTab] = useState<TabId>(validInitial);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const openAndonCount = props.andonCalls.filter(
    (c) => c.status === "open" || c.status === "acknowledged"
  ).length;
  const openKaizenCount = props.kaizenActions.filter(
    (k) => k.status !== "closed"
  ).length;

  const handleFeedback = (ok: boolean, message: string) => {
    setFeedback({ ok, message });
  };

  return (
    <div className="space-y-5">
      <PageHeroBanner
        icon="factory"
        iconColorClass="text-secondary"
        sectionTag={l("LEAN MANUFACTURING", "التصنيع الرشيق LEAN")}
        title={l(
          "Lean Manufacturing Hub — Shop-Floor Flow & Continuous Improvement",
          "مركز التصنيع الرشيق (Lean) — تدفق المصنع والتحسين المستمر"
        )}
        badge={
          openAndonCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-error/15 text-error border border-error/40 text-xs font-bold animate-pulse">
              <span className="w-2 h-2 rounded-full bg-error" />
              {openAndonCount} {l("Active Andon", "أندون نشط")}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-tertiary/15 text-tertiary border border-tertiary/30 text-xs font-semibold">
              {l("Floor Clear", "المصنع مستقر")}
            </span>
          )
        }
        description={l(
          "Andon escalation synced to TV Wallboard, SMED changeover timer, Pull Kanban with WIP limits, Kaizen 5-Whys / PDCA tracker, 5S shop-floor audits, and live Value Stream Mapping (VSM).",
          "نظام أندون التفاعلي المرتبط بالشاشة التنفيذية، مؤقت SMED للتبديلات، لوحة كانبان بحدود WIP، متتبع كايزن و 5-Whys، تقييمات 5S الميدانية، وخريطة تدفق القيمة VSM."
        )}
      />

      {/* Graceful Migration Setup Banner if Migration 023 not yet run */}
      {props.migrationMissing && (
        <div className="rounded-xl bg-warning/15 border border-warning/45 p-4 flex items-start gap-3 text-xs">
          <span className="material-symbols-outlined text-warning text-[22px] shrink-0">
            database
          </span>
          <div className="space-y-1">
            <div className="font-bold text-on-surface">
              {l(
                "One-Time Database Migration Required (023_lean_manufacturing_suite.sql)",
                "مطلوب تشغيل ملف الترحيل لمرة واحدة في Supabase (023_lean_manufacturing_suite.sql)"
              )}
            </div>
            <p className="text-on-surface-variant">
              {l(
                "Kanban & Value Stream Map (VSM) already work live from your existing production data. To enable saving Andon calls, SMED logs, Kaizen actions, and 5S audits, run supabase/migrations/023_lean_manufacturing_suite.sql in your Supabase SQL Editor.",
                "لوحة كانبان وخريطة تدفق القيمة VSM تعملان بالفعل من بياناتك الحالية. لتفعيل حفظ نداءات أندون وسجلات SMED ومبادرات كايزن وتقييمات 5S، نفّذ ملف supabase/migrations/023_lean_manufacturing_suite.sql في Supabase SQL Editor."
              )}
            </p>
          </div>
        </div>
      )}

      {/* Action Feedback Toast */}
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs flex items-center justify-between gap-2 ${
            feedback.ok
              ? "bg-tertiary/15 border-tertiary/40 text-tertiary"
              : "bg-error/15 border-error/40 text-error"
          }`}
        >
          <span className="font-medium">{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="opacity-80 hover:opacity-100 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}

      {/* 6-Tab Navigation Strip */}
      <nav
        aria-label={l("Lean Manufacturing Modules", "وحدات التصنيع الرشيق")}
        className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-outline-variant/60"
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          let badgeVal: string | null = null;
          if (tab.id === "andon" && openAndonCount > 0) badgeVal = String(openAndonCount);
          if (tab.id === "kaizen" && openKaizenCount > 0) badgeVal = String(openKaizenCount);
          if (tab.id === "five_s" && props.fiveSSummary.avgPct !== null)
            badgeVal = `${Math.round(props.fiveSSummary.avgPct)}%`;
          if (tab.id === "vsm") badgeVal = `PCE ${Math.round(props.vsmSummary.pcePct)}%`;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 px-3.5 py-2.5 rounded-t-xl text-xs font-semibold inline-flex items-center gap-2 border-b-2 transition cursor-pointer ${
                active
                  ? "bg-surface-container-low border-secondary text-on-surface"
                  : "border-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low/50"
              }`}
            >
              <span
                className={`material-symbols-outlined text-[18px] ${
                  active ? "text-secondary" : ""
                }`}
              >
                {tab.icon}
              </span>
              <span>{l(tab.en, tab.ar)}</span>
              {badgeVal && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                    tab.id === "andon" && openAndonCount > 0
                      ? "bg-error text-white"
                      : "bg-surface-container-highest text-on-surface-variant"
                  }`}
                  dir="ltr"
                >
                  {badgeVal}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Active Tab Content */}
      <div>
        {activeTab === "andon" && (
          <AndonTab
            calls={props.andonCalls}
            machines={props.machines}
            activeOperations={props.activeOperations}
            canWrite={props.canWrite}
            canDelete={props.canDelete}
            onFeedback={handleFeedback}
          />
        )}

        {activeTab === "smed" && (
          <SmedTab
            logs={props.smedLogs}
            summary={props.smedSummary}
            machines={props.machines}
            operators={props.operators}
            canWrite={props.canWrite}
            canDelete={props.canDelete}
            onFeedback={handleFeedback}
          />
        )}

        {activeTab === "kanban" && (
          <KanbanTab
            rawBlocks={props.kanban.rawBlocks}
            operations={props.kanban.operations}
            slabBundles={props.kanban.slabBundles}
            activeSawCount={props.kanban.activeSawCount}
            canWrite={props.canWrite}
            onFeedback={handleFeedback}
          />
        )}

        {activeTab === "kaizen" && (
          <KaizenTab
            items={props.kaizenActions}
            operators={props.operators}
            canWrite={props.canWrite}
            canDelete={props.canDelete}
            onFeedback={handleFeedback}
          />
        )}

        {activeTab === "five_s" && (
          <FiveSTab
            audits={props.fiveSAudits}
            summary={props.fiveSSummary}
            machines={props.machines}
            canWrite={props.canWrite}
            canDelete={props.canDelete}
            onFeedback={handleFeedback}
          />
        )}

        {activeTab === "vsm" && (
          <VsmTab vsm={props.vsmSummary} sampleInfo={props.vsmSampleInfo} />
        )}
      </div>
    </div>
  );
}
