import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET() {
  const { supabase, user, configured } = await getAuthenticatedUser();
  if (!configured) {
    return NextResponse.json({ audits: [], configured: false });
  }
  if (!supabase || !user) {
    return NextResponse.json({ audits: [], configured: true, authenticated: false });
  }

  const { data, error } = await supabase
    .from("audit_reports")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json(
      { error: "Failed to retrieve audit history." },
      { status: 500 },
    );
  }

  return NextResponse.json({ audits: data ?? [] });
}

export async function DELETE(request: Request) {
  const { supabase, user, configured } = await getAuthenticatedUser();
  if (!configured || !supabase || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Audit ID is required" }, { status: 400 });
  }

  const { error } = await supabase
    .from("audit_reports")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return NextResponse.json(
      { error: "Failed to delete audit report" },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true });
}
