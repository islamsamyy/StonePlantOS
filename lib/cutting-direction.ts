export type CuttingDirection = "A1→A2" | "A2→A1";

export interface DirectionPoint {
  ts: string;
  channels: Record<string, number>;
}

export interface CycleEndSample {
  cycle_no: number;
  ts: string;
  cut_pos_mm: number | null;
  a1_m: number;
  a2_m: number;
  direction: CuttingDirection | "unclear";
}

export interface DirectionSegment {
  direction: CuttingDirection;
  first_cycle: number;
  last_cycle: number;
  cycles: number;
  start_cut_mm: number | null;
  end_cut_mm: number | null;
  start_ts: string;
  end_ts: string;
}

export interface DirectionChange {
  from: CuttingDirection;
  to: CuttingDirection;
  at_cycle: number;
  at_cut_mm: number | null;
  at_ts: string;
}

export interface CuttingDirectionAnalysis {
  cycles: CycleEndSample[];
  segments: DirectionSegment[];
  changes: DirectionChange[];
  dominant: CuttingDirection | null;
  direction_changed: boolean;
}

function pick(ch: Record<string, number>, re: RegExp): number | null {
  for (const [k, v] of Object.entries(ch)) {
    if (re.test(k) && typeof v === "number" && Number.isFinite(v)) return v;
  }
  return null;
}

function slope(ys: number[]): number {
  const n = ys.length;
  if (n < 2) return 0;
  const mx = (n - 1) / 2;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - mx) * (ys[i] - my);
    den += (i - mx) ** 2;
  }
  return den === 0 ? 0 : num / den;
}

const EMPTY: CuttingDirectionAnalysis = {
  cycles: [],
  segments: [],
  changes: [],
  dominant: null,
  direction_changed: false,
};

/**
 * Detects the wire cutting direction from the Winder A1 / A2 spool lengths.
 *
 * One full cycle = forward stroke (e.g. 1500 m A1→A2) + backward stroke (e.g. 1490 m A2→A1).
 * The spool value is read at the END of every cycle (A1 peak). Over consecutive cycles:
 *  - A1 falling while A2 rising  → the operation is cutting A1→A2
 *  - A1 rising  while A2 falling → the operator reversed: A2→A1
 * A flip between the two = cutting direction change at that cut position.
 *
 * @param strokeLengthM planned forward length (m); used to size the turning-point threshold.
 */
export function analyzeCuttingDirection(
  points: DirectionPoint[],
  opts: { strokeLengthM?: number | null; window?: number; minSegmentCycles?: number } = {}
): CuttingDirectionAnalysis {
  const half = opts.window ?? 3;
  const minSeg = opts.minSegmentCycles ?? 3;

  // 1. Series, cut after max cutting depth / ignoring retraction
  interface S { ts: string; a1: number; a2: number; cut: number | null }
  const series: S[] = [];
  let maxCut = -Infinity;
  let maxCutIdx = -1;
  for (const p of points) {
    const a1 = pick(p.channels, /^winder\s*a1\s*length/i);
    const a2 = pick(p.channels, /^winder\s*a2\s*length/i);
    if (a1 === null || a2 === null) continue;
    const feedVel = pick(p.channels, /^feed (?:actual )?vel/i);
    if (feedVel !== null && feedVel < -0.005) continue;
    const cut =
      pick(p.channels, /^feed cutting pos/i) ?? pick(p.channels, /^feed abs pos/i);
    series.push({ ts: p.ts, a1, a2, cut });
    if (cut !== null && cut >= maxCut - 0.5) {
      if (cut > maxCut) maxCut = cut;
      maxCutIdx = series.length - 1;
    }
  }
  const usable = maxCutIdx >= 0 ? series.slice(0, maxCutIdx + 1) : series;
  if (usable.length < 4) return EMPTY;

  // 2. Zig-zag turning points on A1 (hysteresis threshold)
  const threshold = opts.strokeLengthM && opts.strokeLengthM > 0
    ? Math.max(30, opts.strokeLengthM * 0.3)
    : 100;
  const maxima: number[] = [];
  let dir: 1 | -1 | 0 = 0;
  let extremeIdx = 0;
  for (let i = 1; i < usable.length; i++) {
    const v = usable[i].a1;
    const ev = usable[extremeIdx].a1;
    if (dir === 0) {
      if (v - ev >= threshold) { dir = 1; extremeIdx = i; }
      else if (ev - v >= threshold) { dir = -1; extremeIdx = i; }
      else if ((v > ev && dir === 0) ) { /* keep tracking */ }
      continue;
    }
    if (dir === 1) {
      if (v > ev) extremeIdx = i;
      else if (ev - v >= threshold) { maxima.push(extremeIdx); dir = -1; extremeIdx = i; }
    } else {
      if (v < ev) extremeIdx = i;
      else if (v - ev >= threshold) { dir = 1; extremeIdx = i; }
    }
  }
  if (maxima.length < 2) return EMPTY;

  // 3. Cycle-end samples (A1 peaks)
  const cycles: CycleEndSample[] = maxima.map((idx, i) => ({
    cycle_no: i + 1,
    ts: usable[idx].ts,
    cut_pos_mm: usable[idx].cut !== null ? Math.round(usable[idx].cut! * 100) / 100 : null,
    a1_m: Math.round(usable[idx].a1 * 100) / 100,
    a2_m: Math.round(usable[idx].a2 * 100) / 100,
    direction: "unclear",
  }));

  // 4. Local trend (A1 vs A2) over a sliding window of cycles
  for (let k = 0; k < cycles.length; k++) {
    const lo = Math.max(0, k - half);
    const hi = Math.min(cycles.length - 1, k + half);
    if (hi - lo < 2) continue;
    const w = cycles.slice(lo, hi + 1);
    const s1 = slope(w.map((c) => c.a1_m));
    const s2 = slope(w.map((c) => c.a2_m));
    const MIN = 0.5; // m per cycle
    if (s1 < -MIN && s2 > MIN) cycles[k].direction = "A1→A2";
    else if (s1 > MIN && s2 < -MIN) cycles[k].direction = "A2→A1";
  }

  // 5. Fill "unclear" with previous known direction (first ones with next known)
  const labels: Array<CuttingDirection | null> = cycles.map((c) =>
    c.direction === "unclear" ? null : c.direction
  );
  let last: CuttingDirection | null = null;
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] === null) labels[i] = last; else last = labels[i];
  }
  const firstKnown = labels.find((l) => l !== null) ?? null;
  for (let i = 0; i < labels.length && labels[i] === null; i++) labels[i] = firstKnown;
  if (firstKnown === null) return { ...EMPTY, cycles };

  // 6. Build segments, absorb short flip-flop segments
  const build = () => {
    const segs: Array<{ d: CuttingDirection; a: number; b: number }> = [];
    for (let i = 0; i < labels.length; i++) {
      const l = labels[i] as CuttingDirection;
      const lastSeg = segs[segs.length - 1];
      if (lastSeg && lastSeg.d === l) lastSeg.b = i;
      else segs.push({ d: l, a: i, b: i });
    }
    return segs;
  };
  let segs = build();
  let changed = true;
  while (changed && segs.length > 1) {
    changed = false;
    for (let s = 0; s < segs.length; s++) {
      if (segs[s].b - segs[s].a + 1 < minSeg) {
        const nb = segs[s - 1] ?? segs[s + 1];
        for (let i = segs[s].a; i <= segs[s].b; i++) labels[i] = nb.d;
        segs = build();
        changed = true;
        break;
      }
    }
  }
  for (let i = 0; i < cycles.length; i++) cycles[i].direction = labels[i] as CuttingDirection;

  const segments: DirectionSegment[] = segs.map((s) => ({
    direction: s.d,
    first_cycle: s.a + 1,
    last_cycle: s.b + 1,
    cycles: s.b - s.a + 1,
    start_cut_mm: cycles[s.a].cut_pos_mm,
    end_cut_mm: cycles[s.b].cut_pos_mm,
    start_ts: cycles[s.a].ts,
    end_ts: cycles[s.b].ts,
  }));
  const changes: DirectionChange[] = [];
  for (let i = 1; i < segments.length; i++) {
    changes.push({
      from: segments[i - 1].direction,
      to: segments[i].direction,
      at_cycle: segments[i].first_cycle,
      at_cut_mm: segments[i].start_cut_mm,
      at_ts: segments[i].start_ts,
    });
  }
  const totals: Record<string, number> = {};
  for (const s of segments) totals[s.direction] = (totals[s.direction] ?? 0) + s.cycles;
  const dominant = (Object.entries(totals).sort((a, b) => b[1] - a[1])[0]?.[0] ??
    null) as CuttingDirection | null;

  return { cycles, segments, changes, dominant, direction_changed: changes.length > 0 };
}

export interface WireUsedSegment {
  direction: CuttingDirection;
  source_spool: "A1" | "A2";
  start_m: number;
  end_m: number;
  used_m: number;
}

export interface WireUsedResult {
  total_m: number | null;
  segments: WireUsedSegment[];
}

/**
 * Wire used across cutting-direction reversals.
 *
 * Reversing direction does NOT return wire to "new": the spool that starts falling after the
 * reversal is paying out wire that is ALSO consumed. So consumption is accumulated per segment
 * from the spool that is unwinding in that segment (A1 for A1→A2, A2 for A2→A1) instead of using
 * the net A1 (or A2) delta, which would shrink after a reversal.
 */
export function computeWireUsedAcrossDirections(
  analysis: CuttingDirectionAnalysis,
  initial: { a1: number | null; a2: number | null },
  final: { a1: number | null; a2: number | null }
): WireUsedResult {
  if (analysis.segments.length === 0) return { total_m: null, segments: [] };
  // All values are read at the same phase (end of each cycle) so they are directly comparable.
  // initial / inal are only used when the telemetry has a single cycle sample.
  const byCycle = new Map(analysis.cycles.map((c) => [c.cycle_no, c]));
  const out: WireUsedSegment[] = [];
  const first = analysis.cycles[0];
  let prev = { a1: first.a1_m, a2: first.a2_m };

  analysis.segments.forEach((seg) => {
    const endCycle = byCycle.get(seg.last_cycle);
    const end = { a1: endCycle?.a1_m ?? prev.a1, a2: endCycle?.a2_m ?? prev.a2 };
    const source = seg.direction === "A1→A2" ? "A1" : "A2";
    const s = source === "A1" ? prev.a1 : prev.a2;
    const e = source === "A1" ? end.a1 : end.a2;
    out.push({
      direction: seg.direction,
      source_spool: source,
      start_m: s,
      end_m: e,
      used_m: Math.max(0, Math.round((s - e) * 100) / 100),
    });
    prev = end;
  });
  void initial;
  void final;

  return {
    total_m:
      out.length > 0
        ? Math.round(out.reduce((a, b) => a + b.used_m, 0) * 100) / 100
        : null,
    segments: out,
  };
}
