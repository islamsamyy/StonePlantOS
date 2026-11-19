import { NextResponse, type NextRequest } from "next/server";
import { gunzipSync } from "node:zlib";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createServiceRoleClient } from "@/lib/db";
import { isMachineLog, parseMachineLogCsv } from "@/lib/machine-log";
import { isXlsxBuffer, xlsxBufferToCsv } from "@/lib/xlsx-reader";

const previewOptionsSchema = z.object({
  cuttingDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Cutting date must be YYYY-MM-DD"),
  operationId: z.coerce.number().int().positive().optional(),
});

export async function POST(request: NextRequest) {
  try {
    await requireRole(["admin", "supervisor", "operator"]);

    const contentType = request.headers.get("content-type") ?? "";
    let csvText = "";
    let filename = "machine-log.CSV";
    let rawCuttingDate = "";
    let rawOpId: unknown = undefined;

    const adminDb = createServiceRoleClient();
    let storagePath: string | null = null;

    if (contentType.includes("application/json")) {
      const body = await request.json();
      storagePath =
        typeof body?.storagePath === "string" && body.storagePath.trim()
          ? body.storagePath.trim()
          : null;
      filename =
        typeof body?.filename === "string" && body.filename.trim()
          ? body.filename.trim()
          : filename;
      rawCuttingDate = String(body?.cuttingDate ?? "");
      rawOpId = body?.operationId || undefined;

      if (storagePath) {
        const { data: blob, error: dlErr } = await adminDb.storage
          .from("raw-logs")
          .download(storagePath);
        if (dlErr || !blob) {
          return NextResponse.json(
            {
              error: `Failed to read uploaded file from Storage: ${dlErr?.message ?? "Unknown"}`,
            },
            { status: 400 }
          );
        }
        const blobBytes = new Uint8Array(await blob.arrayBuffer());
        csvText = isXlsxBuffer(blobBytes)
          ? xlsxBufferToCsv(blobBytes)
          : Buffer.from(blobBytes).toString("utf-8");
      } else {
        csvText = typeof body?.pastedCsv === "string" ? body.pastedCsv : "";
      }
    } else if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file") as File | null;
      const files = formData.getAll("files") as File[];
      const targetFile = file ?? files[0] ?? null;

      if (targetFile) {
        let rawBuf: Buffer;
        if (targetFile.name.toLowerCase().endsWith(".gz")) {
          filename = targetFile.name.slice(0, -3);
          rawBuf = gunzipSync(Buffer.from(await targetFile.arrayBuffer()));
        } else {
          filename = targetFile.name;
          rawBuf = Buffer.from(await targetFile.arrayBuffer());
        }
        const rawBytes = new Uint8Array(rawBuf);
        csvText = isXlsxBuffer(rawBytes)
          ? xlsxBufferToCsv(rawBytes)
          : rawBuf.toString("utf-8");
      } else if (typeof formData.get("pastedCsv") === "string") {
        csvText = String(formData.get("pastedCsv"));
      }
      rawCuttingDate = String(formData.get("cuttingDate") ?? "");
      rawOpId = formData.get("operationId") || undefined;
    } else {
      return NextResponse.json(
        { error: "Expected multipart/form-data or application/json request." },
        { status: 400 }
      );
    }

    if (!csvText.trim()) {
      return NextResponse.json(
        { error: "No machine log CSV data provided." },
        { status: 400 }
      );
    }

    const opts = previewOptionsSchema.safeParse({
      cuttingDate: rawCuttingDate,
      operationId: rawOpId,
    });
    if (!opts.success) {
      return NextResponse.json(
        { error: opts.error.issues[0]?.message ?? "Invalid cuttingDate." },
        { status: 400 }
      );
    }

    if (!isMachineLog(csvText)) {
      return NextResponse.json(
        {
          error:
            "Denied: Only Native Machine Log sheets (Cutting Start Time / Cutting Number + Step table) are allowed here.",
        },
        { status: 400 }
      );
    }

    let targetOpId = opts.data.operationId;
    if (!targetOpId) {
      const { data: maxOpRow } = await adminDb
        .from("operations")
        .select("id")
        .order("id", { ascending: false })
        .limit(1)
        .maybeSingle();
      targetOpId = (maxOpRow?.id ?? 0) + 1;
    }

    const { data: settingsRow } = await adminDb
      .from("settings")
      .select("telemetry_sampling_sec")
      .eq("id", 1)
      .maybeSingle();

    const parsed = parseMachineLogCsv(csvText, {
      operationId: targetOpId,
      cuttingDate: opts.data.cuttingDate,
      bucketSeconds: settingsRow?.telemetry_sampling_sec ?? 60,
      strict: true,
    });

    if (storagePath && parsed.cleaned_csv) {
      await adminDb.storage
        .from("raw-logs")
        .upload(storagePath, Buffer.from(parsed.cleaned_csv, "utf8"), {
          contentType: "text/csv",
          upsert: true,
        });
    }

    return NextResponse.json({
      ok: true,
      filename,
      storagePath,
      preview: parsed,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Strict machine log preview failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
