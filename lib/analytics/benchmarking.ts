export interface BenchmarkOpInput {
  operation_id: number | null;
  machine_code: string | null;
  status: string | null;
  started_at: string | null;
  area_m2: number | null;
  hours: number | null;
  slabs: number | null;
  line_m: number | null;
  power_used_kwh: number | null;
  stone_names: string | null;
  operator_start: string | null;
  operator_end: string | null;
}

export interface BenchmarkCostInput {
  operation_id: number | null;
  total_cost: number | null;
}

export interface BenchmarkSummaryInput {
  operation_id: number;
  avg_line_speed_m_s: number | null;
  recipe_line_speed_m_s: number | null;
  adherence_pct: number | null;
  stop_count: number;
  in_operation_stop_minutes: number;
}

export interface BenchmarkShiftLogInput {
  operation_id: number;
  operator_name: string;
  shift_code: string | null;
  hours_worked: number | null;
  started_at: string;
}

export interface MachineBenchmarkRow {
  machineCode: string;
  opsCount: number;
  totalAreaM2: number;
  totalHours: number;
  speedM2H: number | null;
  wirePerM2: number | null;
  kwhPerM2: number | null;
  costPerM2: number | null;
  avgAdherencePct: number | null;
  avgStopsPerOp: number | null;
  rank: number;
}

export interface OperatorBenchmarkRow {
  operatorName: string;
  opsCount: number;
  totalAreaM2: number;
  totalHours: number;
  rawSpeedM2H: number | null;
  avgHardness: number | null;
  normalizedSpeedM2H: number | null;
  avgAdherencePct: number | null;
  avgStopsPerOp: number | null;
  rank: number;
}

export interface ShiftBenchmarkRow {
  shiftCode: string;
  shiftName: string;
  logsCount: number;
  opsCount: number;
  totalHours: number;
  proportionalAreaM2: number;
  speedM2H: number | null;
  utilizationPct: number | null;
  avgStopsPerOp: number | null;
}

export interface RecipeBenchmarkRow {
  recipeKey: string;
  stoneName: string;
  speedBracketM_S: string;
  opsCount: number;
  totalAreaM2: number;
  avgSpeedM2H: number | null;
  avgWirePerM2: number | null;
  avgAdherencePct: number | null;
  avgStopsPerOp: number | null;
  compositeScore: number;
  isBestPractice: boolean;
}

export interface BenchmarkingSuite {
  machines: MachineBenchmarkRow[];
  operators: OperatorBenchmarkRow[];
  shifts: ShiftBenchmarkRow[];
  recipes: RecipeBenchmarkRow[];
  fleetAvgHardness: number;
}

const mean = (xs: number[]): number | null =>
  xs.length > 0 ? xs.reduce((a, b) => a + b, 0) / xs.length : null;

function resolveOpHardness(
  stoneNames: string | null,
  hardnessMap: Map<string, number>
): number | null {
  if (!stoneNames) return null;
  const parts = stoneNames
    .split(/[,+/&]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const vals: number[] = [];
  for (const p of parts) {
    const h = hardnessMap.get(p);
    if (h !== undefined && h > 0) vals.push(h);
  }
  return mean(vals);
}

/**
 * Computes 4-axis Benchmarking:
 * 1. Machines
 * 2. Operators (with stone-hardness normalized speed ranking)
 * 3. Shifts (Day vs Night utilization & output)
 * 4. Recipe / Cutting speed profiles (identifying Best-Practice settings per stone)
 */
export function computeBenchmarkingSuite(args: {
  ops: BenchmarkOpInput[];
  costs: BenchmarkCostInput[];
  summaries: BenchmarkSummaryInput[];
  shiftLogs: BenchmarkShiftLogInput[];
  workShifts: Array<{ code: string; name: string; start_time: string; end_time: string }>;
  stoneHardnessByName: Map<string, number>;
}): BenchmarkingSuite {
  const completed = args.ops.filter(
    (o): o is BenchmarkOpInput & { operation_id: number } =>
      o.operation_id !== null && o.status === "completed"
  );
  const opById = new Map(completed.map((o) => [o.operation_id, o]));
  const costByOp = new Map<number, number>();
  for (const c of args.costs) {
    if (c.operation_id !== null && c.total_cost !== null) {
      costByOp.set(c.operation_id, c.total_cost);
    }
  }
  const sumByOp = new Map<number, BenchmarkSummaryInput>();
  for (const s of args.summaries) {
    sumByOp.set(s.operation_id, s);
  }

  // Fleet average hardness for operator normalization
  const allHardness: number[] = [];
  const opHardness = new Map<number, number>();
  for (const op of completed) {
    const h = resolveOpHardness(op.stone_names, args.stoneHardnessByName);
    if (h !== null) {
      opHardness.set(op.operation_id, h);
      allHardness.push(h);
    }
  }
  const fleetAvgHardness = mean(allHardness) ?? 5;

  // 1. Machine Benchmarking
  const machineMap = new Map<
    string,
    {
      ops: number;
      area: number;
      hours: number;
      wire: number;
      wireArea: number;
      kwh: number;
      kwhArea: number;
      cost: number;
      costArea: number;
      adherences: number[];
      stops: number[];
    }
  >();

  for (const op of completed) {
    const code = op.machine_code || "MWS-01";
    const cur = machineMap.get(code) ?? {
      ops: 0,
      area: 0,
      hours: 0,
      wire: 0,
      wireArea: 0,
      kwh: 0,
      kwhArea: 0,
      cost: 0,
      costArea: 0,
      adherences: [],
      stops: [],
    };
    const area = op.area_m2 ?? 0;
    cur.ops += 1;
    cur.area += area;
    cur.hours += op.hours ?? 0;
    if (op.line_m && op.line_m > 0 && area > 0) {
      cur.wire += op.line_m;
      cur.wireArea += area;
    }
    if (op.power_used_kwh && op.power_used_kwh > 0 && area > 0) {
      cur.kwh += op.power_used_kwh;
      cur.kwhArea += area;
    }
    const c = costByOp.get(op.operation_id);
    if (c && c > 0 && area > 0) {
      cur.cost += c;
      cur.costArea += area;
    }
    const sum = sumByOp.get(op.operation_id);
    if (sum) {
      if (sum.adherence_pct !== null) cur.adherences.push(sum.adherence_pct);
      cur.stops.push(sum.stop_count);
    }
    machineMap.set(code, cur);
  }

  const machines: MachineBenchmarkRow[] = Array.from(machineMap.entries())
    .map(([machineCode, m]) => ({
      machineCode,
      opsCount: m.ops,
      totalAreaM2: Math.round(m.area * 10) / 10,
      totalHours: Math.round(m.hours * 10) / 10,
      speedM2H: m.hours > 0 ? m.area / m.hours : null,
      wirePerM2: m.wireArea > 0 ? m.wire / m.wireArea : null,
      kwhPerM2: m.kwhArea > 0 ? m.kwh / m.kwhArea : null,
      costPerM2: m.costArea > 0 ? m.cost / m.costArea : null,
      avgAdherencePct: mean(m.adherences),
      avgStopsPerOp: mean(m.stops),
      rank: 0,
    }))
    .sort((a, b) => (b.speedM2H ?? -1) - (a.speedM2H ?? -1))
    .map((row, idx) => ({ ...row, rank: idx + 1 }));

  // 2. Operator Benchmarking (Hardness-Normalized)
  const opMap = new Map<
    string,
    {
      opIds: Set<number>;
      area: number;
      hours: number;
      hardnesses: number[];
      adherences: number[];
      stops: number[];
    }
  >();

  // Prefer shift-logged hours per operator when available; fallback to operator_start
  const loggedOpsSet = new Set<number>();
  const opLoggedHoursSum = new Map<number, number>();
  for (const sl of args.shiftLogs) {
    if (!opById.has(sl.operation_id)) continue;
    loggedOpsSet.add(sl.operation_id);
    opLoggedHoursSum.set(
      sl.operation_id,
      (opLoggedHoursSum.get(sl.operation_id) ?? 0) + Math.max(0, sl.hours_worked ?? 0)
    );
  }

  const recordOperator = (name: string, opId: number, share: number, hours: number) => {
    const clean = name.trim();
    if (!clean) return;
    const op = opById.get(opId);
    if (!op) return;
    const cur = opMap.get(clean) ?? {
      opIds: new Set<number>(),
      area: 0,
      hours: 0,
      hardnesses: [],
      adherences: [],
      stops: [],
    };
    cur.opIds.add(opId);
    cur.area += (op.area_m2 ?? 0) * share;
    cur.hours += hours;
    const h = opHardness.get(opId);
    if (h !== undefined) cur.hardnesses.push(h);
    const sum = sumByOp.get(opId);
    if (sum) {
      if (sum.adherence_pct !== null) cur.adherences.push(sum.adherence_pct);
      cur.stops.push(sum.stop_count);
    }
    opMap.set(clean, cur);
  };

  for (const sl of args.shiftLogs) {
    const op = opById.get(sl.operation_id);
    if (!op) continue;
    const totalLogged = opLoggedHoursSum.get(sl.operation_id) || op.hours || 1;
    const dur = Math.max(0, sl.hours_worked ?? 0);
    const share = totalLogged > 0 ? Math.min(1, dur / totalLogged) : 0;
    recordOperator(sl.operator_name, sl.operation_id, share, dur);
  }

  for (const op of completed) {
    if (loggedOpsSet.has(op.operation_id)) continue;
    const name = op.operator_start || op.operator_end;
    if (name) {
      recordOperator(name, op.operation_id, 1, op.hours ?? 0);
    }
  }

  const operators: OperatorBenchmarkRow[] = Array.from(opMap.entries())
    .map(([operatorName, st]) => {
      const rawSpeed = st.hours > 0 ? st.area / st.hours : null;
      const avgH = mean(st.hardnesses);
      const normSpeed =
        rawSpeed !== null
          ? rawSpeed * ((avgH ?? fleetAvgHardness) / Math.max(1, fleetAvgHardness))
          : null;
      return {
        operatorName,
        opsCount: st.opIds.size,
        totalAreaM2: Math.round(st.area * 10) / 10,
        totalHours: Math.round(st.hours * 10) / 10,
        rawSpeedM2H: rawSpeed,
        avgHardness: avgH !== null ? Math.round(avgH * 10) / 10 : null,
        normalizedSpeedM2H: normSpeed,
        avgAdherencePct: mean(st.adherences),
        avgStopsPerOp: mean(st.stops),
        rank: 0,
      };
    })
    .sort((a, b) => (b.normalizedSpeedM2H ?? -1) - (a.normalizedSpeedM2H ?? -1))
    .map((r, i) => ({ ...r, rank: i + 1 }));

  // 3. Shift Benchmarking
  const shiftInfo = new Map(args.workShifts.map((s) => [s.code, s]));
  const shiftMap = new Map<
    string,
    {
      logs: number;
      opIds: Set<number>;
      days: Set<string>;
      hours: number;
      area: number;
      stops: number[];
    }
  >();

  for (const sl of args.shiftLogs) {
    const op = opById.get(sl.operation_id);
    if (!op) continue;
    const code = sl.shift_code || "day";
    const cur = shiftMap.get(code) ?? {
      logs: 0,
      opIds: new Set<number>(),
      days: new Set<string>(),
      hours: 0,
      area: 0,
      stops: [],
    };
    const totalLogged = opLoggedHoursSum.get(sl.operation_id) || op.hours || 1;
    const dur = Math.max(0, sl.hours_worked ?? 0);
    const share = totalLogged > 0 ? Math.min(1, dur / totalLogged) : 0;
    cur.logs += 1;
    cur.opIds.add(sl.operation_id);
    if (sl.started_at) cur.days.add(sl.started_at.slice(0, 10));
    cur.hours += dur;
    cur.area += (op.area_m2 ?? 0) * share;
    const sum = sumByOp.get(sl.operation_id);
    if (sum) cur.stops.push(sum.stop_count);
    shiftMap.set(code, cur);
  }

  const shifts: ShiftBenchmarkRow[] = Array.from(shiftMap.entries()).map(([code, st]) => {
    const meta = shiftInfo.get(code);
    const shiftDurationH = 12; // standard 12h shift window
    const scheduledH = Math.max(1, st.days.size) * shiftDurationH;
    return {
      shiftCode: code,
      shiftName: meta?.name ?? code.toUpperCase(),
      logsCount: st.logs,
      opsCount: st.opIds.size,
      totalHours: Math.round(st.hours * 10) / 10,
      proportionalAreaM2: Math.round(st.area * 10) / 10,
      speedM2H: st.hours > 0 ? st.area / st.hours : null,
      utilizationPct: Math.min(100, (st.hours / scheduledH) * 100),
      avgStopsPerOp: mean(st.stops),
    };
  });

  // 4. Recipe / Cutting Profile Benchmarking (Best Practice Settings)
  const recipeMap = new Map<
    string,
    {
      stoneName: string;
      bracket: string;
      ops: number;
      area: number;
      hours: number;
      wire: number;
      wireArea: number;
      adherences: number[];
      stops: number[];
    }
  >();

  for (const op of completed) {
    const sum = sumByOp.get(op.operation_id);
    const rawSpeed = sum?.recipe_line_speed_m_s ?? sum?.avg_line_speed_m_s ?? null;
    if (rawSpeed === null || rawSpeed <= 0) continue;
    const primaryStone =
      (op.stone_names ?? "").split(/[,+/&]+/)[0]?.trim() || "Mixed / Unspecified";
    const bucketFloor = Math.floor(rawSpeed / 2) * 2;
    const bracket = `${bucketFloor}–${bucketFloor + 2} m/s`;
    const key = `${primaryStone.toLowerCase()}::${bracket}`;
    const cur = recipeMap.get(key) ?? {
      stoneName: primaryStone,
      bracket,
      ops: 0,
      area: 0,
      hours: 0,
      wire: 0,
      wireArea: 0,
      adherences: [],
      stops: [],
    };
    const area = op.area_m2 ?? 0;
    cur.ops += 1;
    cur.area += area;
    cur.hours += op.hours ?? 0;
    if (op.line_m && op.line_m > 0 && area > 0) {
      cur.wire += op.line_m;
      cur.wireArea += area;
    }
    if (sum?.adherence_pct !== null && sum?.adherence_pct !== undefined) {
      cur.adherences.push(sum.adherence_pct);
    }
    if (sum) cur.stops.push(sum.stop_count);
    recipeMap.set(key, cur);
  }

  const rawRecipes = Array.from(recipeMap.entries()).map(([recipeKey, r]) => {
    const avgSpeed = r.hours > 0 ? r.area / r.hours : null;
    const avgWire = r.wireArea > 0 ? r.wire / r.wireArea : null;
    const avgAdh = mean(r.adherences);
    const avgStops = mean(r.stops);
    // Composite score (0..100): speed productivity + wire efficiency + recipe adherence - stop penalty
    const speedScore = avgSpeed ? Math.min(40, (avgSpeed / 20) * 40) : 15;
    const wireScore = avgWire ? Math.max(0, 30 - Math.max(0, avgWire - 8) * 1.5) : 15;
    const adhScore = avgAdh ? (avgAdh / 100) * 20 : 10;
    const stopScore = avgStops !== null ? Math.max(0, 10 - avgStops * 2.5) : 5;
    const compositeScore = Math.round((speedScore + wireScore + adhScore + stopScore) * 10) / 10;

    return {
      recipeKey,
      stoneName: r.stoneName,
      speedBracketM_S: r.bracket,
      opsCount: r.ops,
      totalAreaM2: Math.round(r.area * 10) / 10,
      avgSpeedM2H: avgSpeed,
      avgWirePerM2: avgWire,
      avgAdherencePct: avgAdh,
      avgStopsPerOp: avgStops,
      compositeScore,
      isBestPractice: false,
    };
  });

  // Mark the highest composite score per stone as Best Practice
  const bestByStone = new Map<string, number>();
  for (const r of rawRecipes) {
    const k = r.stoneName.toLowerCase();
    if (r.compositeScore > (bestByStone.get(k) ?? -1)) {
      bestByStone.set(k, r.compositeScore);
    }
  }
  const recipes: RecipeBenchmarkRow[] = rawRecipes
    .map((r) => ({
      ...r,
      isBestPractice: r.compositeScore === bestByStone.get(r.stoneName.toLowerCase()),
    }))
    .sort((a, b) => b.compositeScore - a.compositeScore);

  return {
    machines,
    operators,
    shifts,
    recipes,
    fleetAvgHardness: Math.round(fleetAvgHardness * 10) / 10,
  };
}
