import { todayJst, type WorkData } from "@/lib/domain";
import { ApiError, body, db, field, master, reply, validDay, type User } from "./context";

export async function handleMasterRoute(request: Request, path: string[], user: User): Promise<Response | null> {
  const method = request.method;
  if (path[0] !== "master") return null;

  if (path.length === 1 && method === "GET") {
    const day = validDay(new URL(request.url).searchParams.get("day") || todayJst());
    const row = await master(day);
    return reply({ id: row.id, version: row.version, effectiveDay: row.effective_day, data: JSON.parse(row.data_json) });
  }

  if (path[1] === "changes") {
    if (method === "GET") {
      const rows = await db().prepare("SELECT id,applicant_id,approver_name,reason,status,created_at FROM master_changes ORDER BY created_at DESC LIMIT 100").all<any>();
      return reply(rows.results);
    }
    if (method === "POST" && path.length === 2) {
      field(user);
      const v = await body(request);
      const approver = typeof v.approverName === "string" ? v.approverName.trim() : "";
      const reason = typeof v.reason === "string" ? v.reason.trim() : "";
      if (!approver || approver.length > 100 || approver === user.name || !reason || reason.length > 3000 || v.approved !== true) {
        throw new ApiError(400, "別職員の承認取得、氏名、変更内容が必要です");
      }
      const today = todayJst();
      const own = await db().prepare("SELECT data_json FROM works WHERE owner_id=? AND day=?").bind(user.id, today).first<any>();
      if (!own || !(JSON.parse(own.data_json) as WorkData).startedAt) {
        throw new ApiError(403, "当日の担当職員が作業開始後に申請してください");
      }
      const current = await master(today), id = crypto.randomUUID(), now = new Date().toISOString();
      const inserted = await db()
        .prepare("INSERT INTO master_changes (id,applicant_id,approver_name,reason,status,candidate_json,editor_ids_json,created_at) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM app_users WHERE id=? AND active=1 AND role='field')")
        .bind(id, user.id, approver, reason, "PendingNotification", current.data_json, "[]", now, user.id)
        .run();
      if (!inserted.meta.changes) throw new ApiError(403, "現場職員だけが操作できます");
      return reply({ id, status: "PendingNotification", note: "Chatwork通知は未接続です。通知成功まで候補編集・適用は行いません" }, 201);
    }
  }

  return null;
}
