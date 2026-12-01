import test from "node:test";
import assert from "node:assert/strict";
import { leadNameForNewWork } from "../lib/lead-name.ts";
import { cleanWork, makeWork, renameLeadName } from "../lib/domain.ts";

test("管理者の新規作業には設定された担当職員名を使う", () => {
  assert.equal(leadNameForNewWork("admin", "登録名", "admin", "  新しい氏名  "), "新しい氏名");
});

test("他職員には本人の台帳名を使い、設定が空・長すぎる場合も台帳名へ戻す", () => {
  assert.equal(leadNameForNewWork("staff", "職員A", "admin", "管理者名"), "職員A");
  assert.equal(leadNameForNewWork("admin", "登録名", "admin", "   "), "登録名");
  assert.equal(leadNameForNewWork("admin", "登録名", "admin", "あ".repeat(81)), "登録名");
});

test("未ロックの当日作業は1回だけ担当職員名を更新してロックでき、以降は変更できない", () => {
  const original = makeWork("yasuda naoto");
  original.staffNames = ["スタッフA"];
  original.tasks.lounge.assignees = ["yasuda naoto", "スタッフA"];

  const locked = cleanWork({ ...original, leadName: "安田 直人", leadNameLocked: true }, original, { allowLeadNameUpdate: true });
  assert.equal(locked.leadName, "安田 直人");
  assert.equal(locked.leadNameLocked, true);
  assert.deepEqual(locked.tasks.lounge.assignees, ["安田 直人", "スタッフA"]);

  const retry = cleanWork({ ...locked, leadName: "別の職員", leadNameLocked: false }, locked, { allowLeadNameUpdate: true });
  assert.equal(retry.leadName, "安田 直人");
  assert.equal(retry.leadNameLocked, true);
});

test("allowLeadNameUpdateがない場合は担当職員名とロック状態を変更しない", () => {
  const original = makeWork("yasuda naoto");
  const updated = cleanWork({ ...original, leadName: "安田 直人", leadNameLocked: true }, original);
  assert.equal(updated.leadName, "yasuda naoto");
  assert.equal(updated.leadNameLocked, undefined);
});

test("renameLeadNameは担当職員名と作業担当者の旧氏名を更新する", () => {
  const data = makeWork("yasuda naoto");
  data.tasks.toilets.assignees = ["yasuda naoto"];
  renameLeadName(data, "安田 直人");
  assert.equal(data.leadName, "安田 直人");
  assert.deepEqual(data.tasks.toilets.assignees, ["安田 直人"]);
});
