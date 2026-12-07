import { env } from "cloudflare:workers";
import { getAuthenticatedUser } from "@/app/auth";
import { initialMaster } from "@/lib/domain";
import { touchSession } from "@/lib/idle-session";
import { isValidMutationOrigin } from "@/lib/security";
import { hasStaffAccess, isAppointedStaff } from "@/lib/staff-access";

export type User = { id: string; email: string; name: string; role: "normal" | "field" };

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function db(): D1Database {
  if (!env.DB) throw new ApiError(503, "D1が未設定です");
  return env.DB;
}

export function bucket(): R2Bucket {
  if (!env.BUCKET) throw new ApiError(503, "R2が未設定です");
  return env.BUCKET;
}

export function reply(value: unknown, status = 200): Response {
  return Response.json(value, { status, headers: { "cache-control": "no-store" } });
}

export function fail(error: unknown): Response {
  if (error instanceof ApiError) return reply({ error: error.message }, error.status);
  if (error instanceof SyntaxError) return reply({ error: "JSONが不正です" }, 400);
  console.error("api_failure", error instanceof Error ? error.message : String(error));
  return reply({ error: "処理に失敗しました" }, 500);
}

export async function body(request: Request): Promise<Record<string, any>> {
  const result = await request.json();
  if (!result || typeof result !== "object" || Array.isArray(result)) throw new ApiError(400, "入力が不正です");
  return result as Record<string, any>;
}

export function requireSameOriginMutation(request: Request): void {
  if (request.method === "GET" || request.method === "HEAD") return;
  if (!isValidMutationOrigin(request, env.APP_ORIGIN)) {
    throw new ApiError(403, "接続元が一致しません");
  }
}

export async function identity(): Promise<{ id: string; email: string; name: string }> {
  const user = await getAuthenticatedUser();
  if (!user) throw new ApiError(401, "サインインが必要です");
  await touchSession().catch(() => {});
  return { id: user.userId, email: user.email, name: user.displayName };
}

export async function staffRow(who: { id: string; email: string; name: string }): Promise<any> {
  if (!(await hasStaffAccess(db(), env.APP_STAFF_USER_IDS, who.id))) return null;
  const initialRole = who.id === env.APP_ADMIN_USER_ID ? "field" : "normal";
  if (isAppointedStaff(env.APP_STAFF_USER_IDS, who.id)) {
    await db()
      .prepare("INSERT OR IGNORE INTO app_users (id,email,display_name,role,active,created_at) VALUES (?,?,?,?,1,?)")
      .bind(who.id, who.email, who.name, initialRole, new Date().toISOString())
      .run();
  }
  await db()
    .prepare("UPDATE app_users SET role=? WHERE id=? AND role NOT IN ('normal','field')")
    .bind(initialRole, who.id)
    .run();
  return db().prepare("SELECT * FROM app_users WHERE id = ?").bind(who.id).first<any>();
}

export async function staff(): Promise<User> {
  const who = await identity();
  const row = await staffRow(who);
  if (!row?.active) throw new ApiError(403, "このアカウントは利用できません");
  return { id: who.id, email: who.email, name: row.display_name, role: row.role };
}

export function field(user: User): void {
  if (user.role !== "field") throw new ApiError(403, "現場職員だけが操作できます");
}

export function owner(user: User, work: any): void {
  if (work.owner_id !== user.id) throw new ApiError(403, "作成者だけが編集できます");
}

export function validDay(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value + "T00:00:00Z"))) {
    throw new ApiError(400, "作業日が不正です");
  }
  return value;
}

export async function master(day: string): Promise<any> {
  await db()
    .prepare("INSERT OR IGNORE INTO master_revisions (id,version,data_json,effective_day,created_at) VALUES ('initial',1,?,'2000-01-01',?)")
    .bind(JSON.stringify(initialMaster), new Date().toISOString())
    .run();
  return db()
    .prepare("SELECT * FROM master_revisions WHERE effective_day <= ? ORDER BY effective_day DESC, version DESC LIMIT 1")
    .bind(day)
    .first<any>();
}
