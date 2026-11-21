import { describe, it, expect } from "vitest";
import { analyzeCuttingDirection, computeWireUsedAcrossDirections } from "../lib/cutting-direction";

function build(driftPerCycle: (c: number) => number, cycles: number) {
  const pts: Array<{ ts: string; channels: Record<string, number> }> = [];
  let base = 8000;
  for (let c = 0; c < cycles; c++) {
    base += driftPerCycle(c);
    const cut = c * 5;
    // end of backward stroke (low) then end of forward stroke (A1 high)
    const t = (m: number) => `2026-11-20T${String(5 + Math.floor((c * 2 + m) / 60)).padStart(2, "0")}:${String((c * 2 + m) % 60).padStart(2, "0")}:00`;
    pts.push({ ts: t(0), channels: { "Winder A1 Length": base, "Winder A2 Length": 30000 - base, "Feed Cutting Position": cut, "Feed Velocity": 1.5 } });
    pts.push({ ts: t(1), channels: { "Winder A1 Length": base + 1500, "Winder A2 Length": 30000 - base - 1500, "Feed Cutting Position": cut + 2, "Feed Velocity": 1.5 } });
  }
  return pts;
}

describe("analyzeCuttingDirection", () => {
  it("detects one steady direction A1→A2 (A1 falling, A2 rising)", () => {
    const res = analyzeCuttingDirection(build(() => -10, 20), { strokeLengthM: 1500 });
    expect(res.direction_changed).toBe(false);
    expect(res.dominant).toBe("A1→A2");
    expect(res.segments).toHaveLength(1);
  });

  it("detects a cutting direction change when A1 flips from falling to rising", () => {
    const res = analyzeCuttingDirection(build((c) => (c < 12 ? -10 : 10), 26), {
      strokeLengthM: 1500,
    });
    expect(res.direction_changed).toBe(true);
    expect(res.changes).toHaveLength(1);
    expect(res.changes[0].from).toBe("A1→A2");
    expect(res.changes[0].to).toBe("A2→A1");
    // flip happened around cycle 12 (cut ≈ 60 mm)
    expect(res.changes[0].at_cycle).toBeGreaterThanOrEqual(9);
    expect(res.changes[0].at_cycle).toBeLessThanOrEqual(16);
  });

  it("keeps accumulating wire used after a direction reversal (never un-uses wire)", () => {
    const analysis = analyzeCuttingDirection(
      build((c) => (c < 12 ? -10 : 10), 26),
      { strokeLengthM: 1500 }
    );
    expect(analysis.direction_changed).toBe(true);
    // A1 fell 120 m over first 12 cycles then rose; A2 rose then fell 
    const initial = { a1: 8000, a2: 22000 };
    const final = { a1: 8000 - 120 + 140, a2: 22000 + 120 - 140 };
    const net = Math.abs(analysis.cycles[0].a1_m - analysis.cycles[analysis.cycles.length - 1].a1_m);
    const res = computeWireUsedAcrossDirections(analysis, initial, final);
    expect(res.segments).toHaveLength(2);
    expect(res.segments[0].source_spool).toBe("A1");
    expect(res.segments[1].source_spool).toBe("A2");
    expect(res.segments[0].used_m).toBeGreaterThan(80);
    expect(res.segments[1].used_m).toBeGreaterThan(80);
    expect(res.total_m!).toBeGreaterThan(net * 3);
  });

  it("returns empty analysis when there is no Winder data", () => {
    const res = analyzeCuttingDirection([{ ts: "2026-11-20T05:00:00", channels: { "Feed Velocity": 1 } }]);
    expect(res.cycles).toHaveLength(0);
    expect(res.dominant).toBeNull();
  });
});
