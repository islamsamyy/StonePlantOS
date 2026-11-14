"use client";

import { useState } from "react";
import type { WorkOrderData } from "../types";

interface WorkOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSawUnit?: string;
  initialComponent?: string;
  initialAssetTag?: string;
  onSubmit: (workOrder: WorkOrderData) => void;
}

export default function WorkOrderModal({
  isOpen,
  onClose,
  initialSawUnit = "Saw #05 (BM36)",
  initialComponent = "Guide Pulley Rubber Liner",
  initialAssetTag = "PULLEY-LINER-05",
  onSubmit,
}: WorkOrderModalProps) {
  const [sawUnit, setSawUnit] = useState(initialSawUnit);
  const [component, setComponent] = useState(initialComponent);
  const [assetTag, setAssetTag] = useState(initialAssetTag);
  const [priority, setPriority] = useState<"Critical" | "Urgent" | "Routine">("Urgent");
  const [assignedTech, setAssignedTech] = useState("Kareem Zaki");
  const [scheduledWindow, setScheduledWindow] = useState("Tomorrow, 08:30 (18h)");
  const [scopeDescription, setScopeDescription] = useState(
    "Inspect groove profile deformation. Replace grooved NBR-90A rubber liner and recalibrate closed-loop dancer arm tension."
  );

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newWo: WorkOrderData = {
      id: `WO-${Math.floor(1000 + Math.random() * 9000)}`,
      assetTag: assetTag || "ASSET-GEN",
      sawUnit,
      component,
      priority,
      assignedTech,
      scheduledWindow,
      scopeDescription,
      createdAt: new Date().toLocaleTimeString(),
      status: "DISPATCHED",
    };
    onSubmit(newWo);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150 font-mono">
      <div className="bg-surface-container rounded-lg border border-outline-variant/60 shadow-2xl max-w-xl w-full overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-space-lg py-space-md bg-surface-container-low border-b border-outline-variant/40">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-secondary text-[22px]">
              assignment_add
            </span>
            <div>
              <h2 className="font-headline-sm text-headline-sm text-on-surface">
                Dispatch Maintenance Work Order
              </h2>
              <p className="text-[10px] text-outline">
                ERP WORK ORDER DISPATCHER · WIRECUT PLANT 01
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-outline hover:text-on-surface transition-colors p-1"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-space-lg space-y-space-md">
          <div className="grid grid-cols-2 gap-3">
            {/* Target Saw Unit */}
            <div>
              <label className="block text-[11px] font-label-sm uppercase text-outline mb-1">
                Target Saw Machine
              </label>
              <select
                value={sawUnit}
                onChange={(e) => setSawUnit(e.target.value)}
                className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant/60 text-on-surface text-body-sm focus:outline-none focus:border-secondary"
              >
                <option value="Saw #01 (DF2000)">Saw #01 (DF2000)</option>
                <option value="Saw #02 (DF2000)">Saw #02 (DF2000)</option>
                <option value="Saw #03 (GM72)">Saw #03 (GM72)</option>
                <option value="Saw #04 (DF1800)">Saw #04 (DF1800)</option>
                <option value="Saw #05 (BM36)">Saw #05 (BM36)</option>
                <option value="Saw #06 (DF2200)">Saw #06 (DF2200)</option>
              </select>
            </div>

            {/* Priority */}
            <div>
              <label className="block text-[11px] font-label-sm uppercase text-outline mb-1">
                Urgency Priority
              </label>
              <select
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as "Critical" | "Urgent" | "Routine")
                }
                className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant/60 text-on-surface text-body-sm focus:outline-none focus:border-secondary"
              >
                <option value="Critical">Critical (Immediate Stop)</option>
                <option value="Urgent">Urgent (Next Shift Window)</option>
                <option value="Routine">Routine (Scheduled Overhaul)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Component Name */}
            <div>
              <label className="block text-[11px] font-label-sm uppercase text-outline mb-1">
                Component / Subsystem
              </label>
              <input
                type="text"
                value={component}
                onChange={(e) => setComponent(e.target.value)}
                className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant/60 text-on-surface text-body-sm focus:outline-none focus:border-secondary"
              />
            </div>

            {/* Asset Tag */}
            <div>
              <label className="block text-[11px] font-label-sm uppercase text-outline mb-1">
                Asset Tag / P/N
              </label>
              <input
                type="text"
                value={assetTag}
                onChange={(e) => setAssetTag(e.target.value)}
                className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant/60 text-on-surface text-body-sm focus:outline-none focus:border-secondary"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Assigned Technician */}
            <div>
              <label className="block text-[11px] font-label-sm uppercase text-outline mb-1">
                Assigned Lead Tech
              </label>
              <select
                value={assignedTech}
                onChange={(e) => setAssignedTech(e.target.value)}
                className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant/60 text-on-surface text-body-sm focus:outline-none focus:border-secondary"
              >
                <option value="Kareem Zaki">Kareem Zaki (Mechanical Lead)</option>
                <option value="Tarek El-Sayed">Tarek El-Sayed (Hydraulics Specialist)</option>
                <option value="Mahmoud Fathy">Mahmoud Fathy (Electrical & Drives)</option>
                <option value="Ahmed Mostafa">Ahmed Mostafa (Plant Supervisor)</option>
              </select>
            </div>

            {/* Scheduled Downtime Window */}
            <div>
              <label className="block text-[11px] font-label-sm uppercase text-outline mb-1">
                Scheduled Downtime Window
              </label>
              <input
                type="text"
                value={scheduledWindow}
                onChange={(e) => setScheduledWindow(e.target.value)}
                className="w-full h-8 px-2.5 rounded bg-surface-container-lowest border border-outline-variant/60 text-on-surface text-body-sm focus:outline-none focus:border-secondary"
              />
            </div>
          </div>

          {/* Scope Description */}
          <div>
            <label className="block text-[11px] font-label-sm uppercase text-outline mb-1">
              Maintenance Scope &amp; Special Instructions
            </label>
            <textarea
              rows={3}
              value={scopeDescription}
              onChange={(e) => setScopeDescription(e.target.value)}
              className="w-full p-2 rounded bg-surface-container-lowest border border-outline-variant/60 text-on-surface text-body-sm focus:outline-none focus:border-secondary resize-none"
            />
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant/30">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors text-label-sm uppercase"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded bg-primary-container text-on-primary-container hover:bg-primary font-bold text-label-sm uppercase tracking-wider flex items-center gap-1.5 transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">send</span>
              Dispatch Work Order
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
