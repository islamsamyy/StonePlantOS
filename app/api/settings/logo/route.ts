import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { AuthError, ForbiddenError, requireRole } from "@/lib/auth";
import { createUserServerClient } from "@/lib/supabase/server";

const ALLOWED_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
]);

const MAX_BYTES = 2 * 1024 * 1024; // 2 MB

export async function POST(request: Request) {
  try {
    const profile = await requireRole(["admin"]);
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { ok: false, message: "Please attach an image file." },
        { status: 400 }
      );
    }

    if (!ALLOWED_MIME.has(file.type)) {
      return NextResponse.json(
        {
          ok: false,
          message: "Unsupported file type. Use PNG, JPEG, WebP, or SVG.",
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { ok: false, message: "Logo file must be 2 MB or smaller." },
        { status: 400 }
      );
    }

    const ext =
      file.type === "image/svg+xml"
        ? "svg"
        : file.type === "image/webp"
        ? "webp"
        : file.type === "image/jpeg"
        ? "jpg"
        : "png";

    const storagePath = `logos/plant-logo-${Date.now()}.${ext}`;
    const bytes = await file.arrayBuffer();

    const supabase = await createUserServerClient();
    const { error: uploadErr } = await supabase.storage
      .from("brand-assets")
      .upload(storagePath, bytes, {
        contentType: file.type,
        upsert: true,
      });

    if (uploadErr) {
      return NextResponse.json(
        { ok: false, message: `Storage upload failed: ${uploadErr.message}` },
        { status: 500 }
      );
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from("brand-assets").getPublicUrl(storagePath);

    const { error: dbErr } = await supabase
      .from("settings")
      .update({
        logo_url: publicUrl,
        updated_by: profile.id,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);

    if (dbErr) {
      return NextResponse.json(
        { ok: false, message: `Saved image, but settings update failed: ${dbErr.message}` },
        { status: 500 }
      );
    }

    revalidatePath("/", "layout");
    revalidatePath("/dashboard/settings");

    return NextResponse.json({
      ok: true,
      url: publicUrl,
      message: "Brand logo uploaded and activated.",
    });
  } catch (err) {
    if (err instanceof AuthError || err instanceof ForbiddenError) {
      return NextResponse.json(
        { ok: false, message: err.message },
        { status: err.status }
      );
    }
    return NextResponse.json(
      {
        ok: false,
        message: err instanceof Error ? err.message : "Logo upload failed.",
      },
      { status: 500 }
    );
  }
}
