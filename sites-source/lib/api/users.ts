import { env } from "cloudflare:workers";
import { hasStaffAccess } from "@/lib/staff-access";
import { ApiError, body, db, field, reply, type User } from "./context";

export async function handleUsersRoute(request: Request, path: string[], user: User): Promise<Response | null> {
  const method = request.method;
  if (path[0] !== "users") return null;

  if (path.length === 1 && method === "GET") {
    const rows = await db().prepare("SELECT id,display_name,role,staff_revision,active FROM app_users ORDER BY display_name").all<any>();
    const visible = (
      await Promise.all(
        rows.results
          .filter(row => !!row.active)
          .map(async row => ({ row, allowed: await hasStaffAccess(db(), env.APP_STAFF_USER_IDS, row.id) }))
      )
    )
      .filter(item => item.allowed)
      .map(item => item.row);
    return reply(
      visible.map(row =>
        user.role === "field" || row.id === user.id
          ? { id: row.id, displayName: row.display_name, role: row.role, appAdmin: row.id === env.APP_ADMIN_USER_ID, staffRevision: String(row.staff_revision), authorized: true }
          : { displayName: row.display_name, role: row.role }
      )
    );
  }

  if (path[1] === "registration-candidate" && path[2] && path.length === 3 && method === "GET") {
    field(user);
    if (user.id !== env.APP_ADMIN_USER_ID) throw new ApiError(403, "アプリ管理者だけが利用登録できます");
    const candidate = await db().prepare("SELECT id,email,display_name,last_seen_at,approved_at FROM staff_registration_requests WHERE id=?").bind(path[2]).first<any>();
    if (!candidate) throw new ApiError(404, "この登録用IDで仮ログインした人が見つかりません");
    if (candidate.approved_at) throw new ApiError(409, "この職員は登録済みです");
    return reply({ id: candidate.id, email: candidate.email, displayName: candidate.display_name, seenAt: candidate.last_seen_at });
  }

  if (path[1] === "registration-candidate" && path[2] && path[3] === "display-name" && path.length === 4 && method === "PUT") {
    if (user.id !== env.APP_ADMIN_USER_ID) throw new ApiError(403, "アプリ管理者だけが利用登録できます");
    const input = await body(request);
    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (!name || name.length > 80 || /[\u0000-\u001f\u007f]/.test(name)) throw new ApiError(400, "氏名は80文字以内で入力してください");
    if (typeof input.expectedSeenAt !== "string" || !input.expectedSeenAt) throw new ApiError(428, "候補をもう一度照合してください");
    const candidate = await db().prepare("SELECT display_name,last_seen_at,approved_at FROM staff_registration_requests WHERE id=?").bind(path[2]).first<any>();
    if (!candidate) throw new ApiError(404, "この登録用IDで仮ログインした人が見つかりません");
    if (candidate.approved_at || candidate.last_seen_at !== input.expectedSeenAt) throw new ApiError(409, "登録状態が変わりました。もう一度照合してください");
    if (candidate.display_name === name) return reply({ id: path[2], displayName: name, seenAt: candidate.last_seen_at });
    const now = new Date().toISOString();
    const guard = "EXISTS (SELECT 1 FROM staff_registration_requests WHERE id=? AND display_name=? AND last_seen_at=? AND approved_at IS NULL) AND EXISTS (SELECT 1 FROM app_users WHERE id=? AND active=1 AND role='field')";
    const results = await db().batch([
      db().prepare("UPDATE staff_registration_requests SET display_name=? WHERE id=? AND last_seen_at=? AND approved_at IS NULL AND EXISTS (SELECT 1 FROM app_users WHERE id=? AND active=1 AND role='field')")
        .bind(name, path[2], input.expectedSeenAt, user.id),
      db().prepare(`UPDATE app_users SET display_name=?,active=0 WHERE id=? AND role NOT IN ('normal','field') AND ${guard}`)
        .bind(name, path[2], path[2], name, input.expectedSeenAt, user.id),
      db().prepare(`INSERT INTO staff_name_changes (id,staff_id,actor_id,before_name,after_name,changed_at) SELECT ?,?,?,?,?,? WHERE ${guard}`)
        .bind(crypto.randomUUID(), path[2], user.id, candidate.display_name, name, now, path[2], name, input.expectedSeenAt, user.id),
    ]);
    if (!results[0].meta.changes || !results[2].meta.changes) throw new ApiError(409, "登録状態が変わりました。もう一度照合してください");
    return reply({ id: path[2], displayName: name, seenAt: candidate.last_seen_at });
  }

  if (path.length === 1 && method === "POST") {
    if (user.id !== env.APP_ADMIN_USER_ID) throw new ApiError(403, "アプリ管理者だけが利用登録できます");
    const input = await body(request);
    const registrationId = typeof input.registrationId === "string" ? input.registrationId.trim() : "";
    if (!registrationId || registrationId.length > 512 || !input.expectedSeenAt || typeof input.expectedSeenAt !== "string") throw new ApiError(400, "登録用IDを確認してください");
    const candidate = await db().prepare("SELECT id,display_name,last_seen_at,approved_at FROM staff_registration_requests WHERE id=?").bind(registrationId).first<any>();
    if (!candidate) throw new ApiError(404, "この登録用IDで仮ログインした人が見つかりません");
    if (candidate.approved_at || candidate.last_seen_at !== input.expectedSeenAt) throw new ApiError(409, "登録状態が変わりました。もう一度照合してください");
    const now = new Date().toISOString(), approvalId = crypto.randomUUID();
    const results = await db().batch([
      db().prepare("UPDATE staff_registration_requests SET approval_id=?,approved_by=?,approved_at=? WHERE id=? AND last_seen_at=? AND approved_at IS NULL AND NOT EXISTS (SELECT 1 FROM app_users WHERE id=? AND role IN ('normal','field')) AND EXISTS (SELECT 1 FROM app_users WHERE id=? AND active=1 AND role='field')")
        .bind(approvalId, user.id, now, registrationId, input.expectedSeenAt, registrationId, user.id),
      db().prepare("INSERT INTO app_users (id,email,display_name,role,active,created_at) SELECT id,email,display_name,'normal',1,? FROM staff_registration_requests WHERE id=? AND approval_id=? AND approved_by=? AND approved_at=? ON CONFLICT(id) DO UPDATE SET email=excluded.email,display_name=excluded.display_name,role='normal',active=1 WHERE app_users.role NOT IN ('normal','field')")
        .bind(now, registrationId, approvalId, user.id, now),
    ]);
    if (!results[0].meta.changes || !results[1].meta.changes) throw new ApiError(409, "登録状態または権限が変わりました。もう一度照合してください");
    return reply({ id: registrationId, displayName: candidate.display_name, role: "normal" }, 201);
  }

  if (path[1] && path[2] === "role" && path.length === 3 && method === "PUT") {
    if (user.id !== env.APP_ADMIN_USER_ID) throw new ApiError(403, "アプリ管理者だけが権限を変更できます");
    const input = await body(request);
    if (input.role !== "normal" && input.role !== "field") throw new ApiError(400, "権限を確認してください");
    if (input.expectedStaffRevision === undefined) throw new ApiError(428, "職員台帳を再読み込みしてください");
    const target = await db().prepare("SELECT id,role,staff_revision,active FROM app_users WHERE id=?").bind(path[1]).first<any>();
    if (!target || !target.active || !(await hasStaffAccess(db(), env.APP_STAFF_USER_IDS, target.id))) throw new ApiError(404, "職員が見つかりません");
    if (String(target.staff_revision) !== input.expectedStaffRevision) throw new ApiError(409, "職員情報が変更されました。再読み込みしてください");
    if (target.id === env.APP_ADMIN_USER_ID && input.role === "normal") throw new ApiError(409, "アプリ管理者は通常職員に変更できません");
    if (target.role === input.role) return reply({ id: target.id, role: target.role, staffRevision: String(target.staff_revision) });
    const now = new Date().toISOString(), changeId = crypto.randomUUID();
    const actorRow = await db().prepare("SELECT staff_revision FROM app_users WHERE id=? AND active=1 AND role='field'").bind(user.id).first<any>();
    if (!actorRow) throw new ApiError(403, "現場職員だけが操作できます");
    const guard = "EXISTS (SELECT 1 FROM app_users WHERE id=? AND active=1 AND role='field' AND staff_revision=?)";
    const targetGuard = "EXISTS (SELECT 1 FROM app_users WHERE id=? AND active=1 AND role=? AND staff_revision=?)";
    const statements = [
      db().prepare(`INSERT INTO staff_role_changes (id,staff_id,actor_id,before_role,after_role,changed_at) SELECT ?,?,?,?,?,? WHERE ${guard} AND ${targetGuard} AND NOT (?=? AND ?='normal')`)
        .bind(changeId, target.id, user.id, target.role, input.role, now, user.id, actorRow.staff_revision, target.id, target.role, target.staff_revision, target.id, env.APP_ADMIN_USER_ID ?? "", input.role),
      db().prepare(`UPDATE app_users SET role=?,staff_revision=staff_revision+1 WHERE id=? AND role=? AND staff_revision=? AND ${guard} AND EXISTS (SELECT 1 FROM staff_role_changes WHERE id=?)`)
        .bind(input.role, target.id, target.role, target.staff_revision, user.id, actorRow.staff_revision, changeId),
    ];
    if (input.role === "normal") {
      for (const table of ["chatwork_production_oauth_attempts", "chatwork_room_candidates", "chatwork_oauth_attempts"] as const) {
        statements.push(db().prepare(`UPDATE ${table} SET consumed_at=? WHERE actor_id=? AND consumed_at IS NULL AND EXISTS (SELECT 1 FROM staff_role_changes WHERE id=?)`).bind(now, target.id, changeId));
      }
    }
    const results = await db().batch(statements);
    if (!results[0].meta.changes || !results[1].meta.changes) throw new ApiError(409, "職員情報または権限が変更されました。再読み込みしてください");
    return reply({ id: target.id, role: input.role, staffRevision: String(target.staff_revision + 1) });
  }

  if (path[1] && path[2] === "display-name" && path.length === 3 && method === "PUT") {
    if (user.role !== "field" && path[1] !== user.id) throw new ApiError(403, "自分の表示名だけ変更できます");
    const input = await body(request);
    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (!name || name.length > 80 || /[\u0000-\u001f\u007f]/.test(name)) throw new ApiError(400, "氏名は80文字以内で入力してください");
    if (input.expectedStaffRevision === undefined) throw new ApiError(428, "職員台帳を再読み込みしてください");
    const target = await db().prepare("SELECT id,display_name,staff_revision FROM app_users WHERE id=?").bind(path[1]).first<any>();
    if (!target) throw new ApiError(404, "職員が見つかりません");
    if (String(target.staff_revision) !== input.expectedStaffRevision) throw new ApiError(409, "職員情報が変更されました。再読み込みしてください");
    if (name === target.display_name) return reply({ id: target.id, displayName: name, staffRevision: String(target.staff_revision) });
    const now = new Date().toISOString(), changeId = crypto.randomUUID(), nextRevision = target.staff_revision + 1;
    const results = await db().batch([
      db().prepare("INSERT INTO staff_name_changes (id,staff_id,actor_id,before_name,after_name,changed_at) SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM app_users WHERE id=? AND staff_revision=? AND display_name=?) AND EXISTS (SELECT 1 FROM app_users WHERE id=? AND active=1 AND (role='field' OR id=?))")
        .bind(changeId, target.id, user.id, target.display_name, name, now, target.id, target.staff_revision, target.display_name, user.id, target.id),
      db().prepare("UPDATE app_users SET display_name=?,staff_revision=? WHERE id=? AND staff_revision=? AND EXISTS (SELECT 1 FROM staff_name_changes WHERE id=?)")
        .bind(name, nextRevision, target.id, target.staff_revision, changeId),
    ]);
    if (!results[0].meta.changes || !results[1].meta.changes) throw new ApiError(409, "職員情報が変更されました。再読み込みしてください");
    return reply({ id: target.id, displayName: name, staffRevision: String(nextRevision) });
  }

  return null;
}
