import { env } from "cloudflare:workers";
import { safeRelativeReturnPath } from "@/app/chatgpt-auth";
import { sessionCookie, startSession } from "@/lib/idle-session";
import { isLocalPreviewAllowed } from "@/lib/local-preview";

const LOCAL_PREVIEW_USER_ID = "local-preview-user";
const LOCAL_PREVIEW_EMAIL = "local-preview@example.local";

export async function POST(request: Request) {
  if (!isLocalPreviewAllowed(request.url, env.APP_ENV)) {
    return new Response("Not Found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  if (!env.DB) {
    return new Response("D1 binding DB unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  let displayName = "テスト職員";
  let role: "field" | "normal" = "field";
  let returnTo = "/";
  try {
    const form = await request.formData();
    const rawName = String(form.get("displayName") ?? "").trim();
    if (rawName && rawName.length <= 80 && !/[\u0000-\u001f\u007f]/.test(rawName)) {
      displayName = rawName;
    }
    if (form.get("role") === "normal") role = "normal";
    returnTo = safeRelativeReturnPath(String(form.get("returnTo") ?? "/"));
  } catch {
    // Use defaults when posted without form fields
  }

  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO staff_registration_requests (id,email,display_name,first_seen_at,last_seen_at,approval_id,approved_by,approved_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET display_name=excluded.display_name, last_seen_at=excluded.last_seen_at, approval_id=excluded.approval_id, approved_by=excluded.approved_by, approved_at=excluded.approved_at"
    ).bind(LOCAL_PREVIEW_USER_ID, LOCAL_PREVIEW_EMAIL, displayName, now, now, "local-preview", "local-preview", now),
    env.DB.prepare(
      "INSERT INTO app_users (id,email,display_name,role,active,created_at) VALUES (?,?,?,?,1,?) ON CONFLICT(id) DO UPDATE SET display_name=excluded.display_name, role=excluded.role, active=1"
    ).bind(LOCAL_PREVIEW_USER_ID, LOCAL_PREVIEW_EMAIL, displayName, role, now),
  ]);

  const token = await startSession({
    userId: LOCAL_PREVIEW_USER_ID,
    email: LOCAL_PREVIEW_EMAIL,
    displayName,
  });

  const redirectUrl = new URL(returnTo, new URL(request.url).origin);
  return new Response(null, {
    status: 303,
    headers: {
      Location: redirectUrl.toString(),
      "Set-Cookie": sessionCookie(token, false),
      "Cache-Control": "no-store",
    },
  });
}
