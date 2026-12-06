#!/usr/bin/env node
/**
 * WireCut OS — Zero-Dependency Live Saw Telemetry Edge Agent (Node.js >= 18)
 *
 * Designed specifically for multi-wire saw HMIs that pre-allocate ~12,600 trailing blank
 * comma rows (`,,,,,`) and populate 5-second rows live while cutting.
 *
 * Live Watch Mode:
 *   node scripts/live-telemetry-agent.mjs \
 *     --dir "C:\SawLogs" \
 *     --machine MWS-01 \
 *     --url https://your-app.vercel.app/api/telemetry/live \
 *     --key YOUR_WIRECUT_LIVE_INGEST_KEY \
 *     --interval 5
 *
 * Replay / Simulation Mode (test live alerts & Wallboard before connecting saw PC):
 *   node scripts/live-telemetry-agent.mjs \
 *     --simulate samples/log.CSV \
 *     --machine MWS-01 \
 *     --op 1 \
 *     --url http://localhost:3000/api/telemetry/live \
 *     --key YOUR_WIRECUT_LIVE_INGEST_KEY \
 *     --speed 12
 *
 * Dry-Run Verification:
 *   node scripts/live-telemetry-agent.mjs --simulate samples/log.CSV --dry-run
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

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

function readFileWithRetry(filePath, attempts = 3) {
  for (let i = 0; i < attempts; i++) {
    try {
      return fs.readFileSync(filePath, "utf8");
    } catch (err) {
      if (i === attempts - 1) throw err;
    }
  }
  return "";
}

function findNewestCsv(dirPath) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  let newestPath = null;
  let newestMtime = -1;
  for (const e of entries) {
    if (!e.isFile() || !/\.csv$/i.test(e.name)) continue;
    const full = path.join(dirPath, e.name);
    const stat = fs.statSync(full);
    if (stat.mtimeMs > newestMtime) {
      newestMtime = stat.mtimeMs;
      newestPath = full;
    }
  }
  return newestPath;
}

function parseCliArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    }
  }
  return args;
}

async function postBatch(url, apiKey, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

async function runCli() {
  const args = parseCliArgs(process.argv.slice(2));
  const machineCode = String(args.machine || "MWS-01");
  const url = String(args.url || "http://localhost:3000/api/telemetry/live");
  const apiKey = String(args.key || process.env.WIRECUT_LIVE_INGEST_KEY || "");
  const operationId = args.op ? Number(args.op) : undefined;
  const intervalSec = Math.max(2, Number(args.interval || 5));
  const dryRun = Boolean(args["dry-run"]);

  if (args.simulate) {
    const simPath = path.resolve(String(args.simulate));
    const speed = Math.max(1, Number(args.speed || 10));
    const csvText = readFileWithRetry(simPath);
    const parsed = parseLiveCsvSnapshot(csvText, null);

    console.log(
      `[WireCut Edge Agent] Simulation file: ${simPath} | steps=${parsed.steps.length} | active_samples=${parsed.samples.length}`
    );

    if (dryRun) {
      console.log(
        `[DRY RUN] First sample: ${parsed.samples[0]?.ts ?? "none"} | Last sample: ${parsed.samples[parsed.samples.length - 1]?.ts ?? "none"}`
      );
      return;
    }

    if (!apiKey) {
      console.error("Missing --key or WIRECUT_LIVE_INGEST_KEY env var.");
      process.exit(1);
    }

    let stepsSent = false;
    for (const sample of parsed.samples) {
      const payload = {
        machine_code: machineCode,
        ...(operationId ? { operation_id: operationId } : {}),
        ...(!stepsSent && parsed.steps.length > 0 ? { steps: parsed.steps } : {}),
        samples: [{ ts: sample.ts, channels: sample.channels }],
      };
      const { status, json } = await postBatch(url, apiKey, payload);
      if (status === 200) stepsSent = true;
      console.log(
        `[SIM ${sample.ts}] HTTP ${status} | level=${json.risk_level ?? json.status} | score=${json.risk_score ?? 0}${json.andon_triggered ? " | *** AUTO-ANDON TRIGGERED ***" : ""}`
      );
      await new Promise((r) => setTimeout(r, Math.max(200, Math.round(5000 / speed))));
    }
    return;
  }

  if (!args.dir) {
    console.error(
      "Usage: node scripts/live-telemetry-agent.mjs --dir <SawLogsFolder> --machine MWS-01 --url <API_URL> --key <KEY> [--interval 5]"
    );
    console.error(
      "   or: node scripts/live-telemetry-agent.mjs --simulate <path/to/log.CSV> [--dry-run]"
    );
    process.exit(1);
  }

  if (!dryRun && !apiKey) {
    console.error("Missing --key or WIRECUT_LIVE_INGEST_KEY env var.");
    process.exit(1);
  }

  const watchDir = path.resolve(String(args.dir));
  console.log(
    `[WireCut Edge Agent] Watching ${watchDir} for ${machineCode} every ${intervalSec}s -> ${url}`
  );

  let activeFile = null;
  let activeFileBaseDateYmd = null;
  let lastEpochSec = null;
  let stepsSentForFile = false;
  let pendingQueue = [];

  const tick = async () => {
    try {
      const newest = findNewestCsv(watchDir);
      if (!newest) return;

      if (newest !== activeFile) {
        const stat = fs.statSync(newest);
        const birthtime =
          stat.birthtimeMs && stat.birthtimeMs > 0
            ? new Date(stat.birthtimeMs)
            : new Date();
        activeFile = newest;
        activeFileBaseDateYmd = localYmd(birthtime);
        lastEpochSec = null;
        stepsSentForFile = false;
        console.log(
          `[WireCut Edge Agent] Switching to live log: ${path.basename(newest)} (base date: ${activeFileBaseDateYmd})`
        );
      }

      const csvText = readFileWithRetry(activeFile);
      const snap = parseLiveCsvSnapshot(csvText, lastEpochSec, activeFileBaseDateYmd);

      if (snap.samples.length > 0) {
        for (const s of snap.samples) {
          pendingQueue.push({ ts: s.ts, channels: s.channels });
        }
        lastEpochSec = snap.lastEpochSec;
      }

      if (pendingQueue.length === 0) return;

      // Send up to 100 samples per POST
      const batch = pendingQueue.slice(0, 100);
      const payload = {
        machine_code: machineCode,
        ...(operationId ? { operation_id: operationId } : {}),
        ...(!stepsSentForFile && snap.steps.length > 0 ? { steps: snap.steps } : {}),
        samples: batch,
      };

      if (dryRun) {
        console.log(`[DRY RUN] Would POST ${batch.length} samples (latest ${batch[batch.length - 1].ts})`);
        pendingQueue = pendingQueue.slice(batch.length);
        stepsSentForFile = true;
        return;
      }

      const { status, json } = await postBatch(url, apiKey, payload);
      if (status === 200) {
        pendingQueue = pendingQueue.slice(batch.length);
        stepsSentForFile = true;
        console.log(
          `[${new Date().toISOString().slice(11, 19)}] Sent ${batch.length} samples -> OP #${json.operation_id} | risk=${json.risk_score} (${json.risk_level})${json.andon_triggered ? " *** STOP ALERT FIRED ***" : ""}`
        );
      } else if (status === 202 && json.status === "no_running_operation") {
        console.warn(
          `[${new Date().toISOString().slice(11, 19)}] Waiting for operator to start a running cut for ${machineCode} (queued=${pendingQueue.length})`
        );
        // Keep queue capped at latest 180 samples (~15 min) while waiting
        if (pendingQueue.length > 180) {
          pendingQueue = pendingQueue.slice(-180);
        }
      } else {
        console.error(`[WireCut Edge Agent] Server returned HTTP ${status}:`, json);
      }
    } catch (err) {
      console.error("[WireCut Edge Agent] Poll error (will retry):", err instanceof Error ? err.message : err);
    }
  };

  await tick();
  setInterval(tick, intervalSec * 1000);
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  runCli().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
