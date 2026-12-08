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
import { parseLiveCsvSnapshot } from "../lib/live-csv-snapshot.mjs";

export { parseLiveCsvSnapshot };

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
