function parseNum(raw) {
  if (raw === undefined || raw === null) return null;
  const cleaned = String(raw).trim().replace(/[^0-9eE.+\-]/g, "");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function parseHmsToSec(raw) {
  const m = String(raw ?? "").trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  const ss = Number(m[3] ?? 0);
  if (hh > 23 || mm > 59 || ss > 59) return null;
  return hh * 3600 + mm * 60 + ss;
}

function addDaysYmd(ymd, deltaDays) {
  const baseMs = Date.parse(`${ymd}T00:00:00Z`);
  if (!Number.isFinite(baseMs)) return ymd;
  return new Date(baseMs + deltaDays * 86_400_000).toISOString().slice(0, 10);
}

function localYmd(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Parses a live HMI `.CSV` snapshot:
 *  - Extracts Block B planned recipe `steps[]`
 *  - Skips pre-allocated blank comma rows (`,,,,,`)
 *  - Handles duplicate `Main3 Motor Temp` header identically to `lib/machine-log.ts`
 *    (1st -> `Main3 Motor Temp`, 2nd -> `Main2 Motor Temp` when no explicit `Main2 Motor Temp` exists)
 *  - Tracks monotonic epoch timestamp cursor (including midnight rollover) pinned to `baseDateYmd`
 *
 * @param {string} csvText
 * @param {number | null} [lastSentEpochSec]
 * @param {string | null} [baseDateYmd]
 */
export function parseLiveCsvSnapshot(csvText, lastSentEpochSec = null, baseDateYmd = null) {
  const todayYmd = baseDateYmd || localYmd();
  const lines = String(csvText ?? "").replace(/^\uFEFF/, "").split(/\r?\n/);

  const steps = [];
  const samples = [];
  let inSteps = false;
  let telemHeaders = null;

  let dayOffset = 0;
  let prevTodSec = null;
  let lastEpochSec = lastSentEpochSec;

  for (const rawLine of lines) {
    // Fast skip for pre-allocated empty comma rows (`,,,,,,,,,,,,,,,,,,,,`)
    if (!rawLine || /^[\s,]*$/.test(rawLine)) {
      if (inSteps && steps.length > 0) inSteps = false;
      continue;
    }

    const cols = rawLine.split(",");
    const c0 = (cols[0] ?? "").trim();

    if (!telemHeaders && /^step$/i.test(c0) && /feed\s*position/i.test(cols[1] ?? "")) {
      inSteps = true;
      continue;
    }

    if (inSteps) {
      const stepNo = parseNum(c0);
      const feedPos = parseNum(cols[1]);
      const feedVel = parseNum(cols[2]);
      const lineVel = parseNum(cols[3]);
      if (stepNo !== null && stepNo > 0 && ((feedVel ?? 0) > 0 || (lineVel ?? 0) > 0)) {
        steps.push({
          step_no: Math.round(stepNo),
          feed_pos_mm: feedPos ?? 0,
          feed_vel_mm_min: feedVel ?? 0,
          line_vel_m_s: lineVel ?? 0,
          for_length_m: parseNum(cols[4]) ?? 0,
          back_length_m: parseNum(cols[5]) ?? 0,
          a1_tension_n: parseNum(cols[6]) ?? 180,
          a2_tension_n: parseNum(cols[7]) ?? 180,
          b1_tension_n: parseNum(cols[8]) ?? 0,
          b2_tension_n: parseNum(cols[9]) ?? 0,
        });
      }
      continue;
    }

    if (!telemHeaders && /^time$/i.test(c0) && /feed/i.test(cols[1] ?? "")) {
      // Disambiguate known vendor typo identically to lib/machine-log.ts:
      // when `Main3 Motor Temp` appears twice and no explicit `Main2 Motor Temp` exists,
      // keep 1st as `Main3 Motor Temp` and rename 2nd occurrence to `Main2 Motor Temp`.
      const rawHeaders = cols.map((h) => h.trim());
      const hasExplicitMain2 = rawHeaders.some((h) => /^main2\s+motor\s+temp$/i.test(h));
      const seen = new Map();
      telemHeaders = rawHeaders.map((h, idx) => {
        if (!h) return "";
        const count = (seen.get(h) ?? 0) + 1;
        seen.set(h, count);
        if (/^main3\s+motor\s+temp$/i.test(h) && count === 2 && !hasExplicitMain2) {
          return "Main2 Motor Temp";
        }
        return count > 1 ? `${h} (${idx})` : h;
      });
      continue;
    }

    if (telemHeaders) {
      const todSec = parseHmsToSec(c0);
      if (todSec === null) continue;

      if (prevTodSec !== null && todSec < prevTodSec - 3600) {
        dayOffset += 1;
      }
      prevTodSec = todSec;

      const dayYmd = addDaysYmd(todayYmd, dayOffset);
      const hh = String(Math.floor(todSec / 3600)).padStart(2, "0");
      const mm = String(Math.floor((todSec % 3600) / 60)).padStart(2, "0");
      const ss = String(todSec % 60).padStart(2, "0");
      const isoTs = `${dayYmd}T${hh}:${mm}:${ss}`;
      const epochSec = Math.floor(Date.parse(`${isoTs}Z`) / 1000);

      if (lastSentEpochSec !== null && epochSec <= lastSentEpochSec) {
        continue;
      }

      /** @type {Record<string, number>} */
      const channels = {};
      for (let i = 1; i < telemHeaders.length; i++) {
        const key = telemHeaders[i];
        if (!key) continue;
        const val = parseNum(cols[i]);
        if (val !== null) {
          channels[key] = val;
        }
      }

      if (Object.keys(channels).length > 0) {
        samples.push({ ts: isoTs, epochSec, channels });
        lastEpochSec = epochSec;
      }
    }
  }

  return { steps, samples, lastEpochSec };
}
