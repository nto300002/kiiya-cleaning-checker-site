import test from "node:test";
import assert from "node:assert/strict";
import { cleanWork, extractStaffNameHistory, makeWork, missingForReport, renameStaff, reportBody, roomAmenitySummary, workElapsedMinutes } from "../lib/domain.ts";

test("extractStaffNameHistoryは重複排除して新しい順のスタッフ履歴を返す", () => {
  const history = extractStaffNameHistory([
    JSON.stringify({ staffNames: [" 佐藤 ", "", "鈴木"] }),
    "invalid-json",
    JSON.stringify({ staffNames: ["鈴木", "高橋", 123, null] }),
    JSON.stringify({ staffNames: ["田中", "佐藤"] }),
  ]);
  assert.deepEqual(history, ["佐藤", "鈴木", "高橋", "田中"]);
});

test("roomAmenitySummaryは0個の項目を省略し作業種別に応じた内訳と設置場所を返す", () => {
  assert.equal(
    roomAmenitySummary("203", { type: "checkout", adults: 2, children: 0, extraBedUsers: 0 }),
    "・203号室：大人用スリッパ 2足 ／ 歯ブラシ 2本 ／ 枕 2個（設置場所：部屋）"
  );
  assert.equal(
    roomAmenitySummary("204", { type: "stay_cleaning", adults: 2, children: 1, extraBedUsers: 0 }),
    "・204号室：大人用スリッパ 2足 ／ 子ども用スリッパ 1足 ／ 歯ブラシ 3本 ／ 枕 3個（設置場所：部屋）"
  );
  assert.equal(
    roomAmenitySummary("205", { type: "stay_amenities_only", adults: 2, children: 0, extraBedUsers: 0 }),
    "・205号室：大人用スリッパ 2足 ／ 歯ブラシ 2本 ／ メッセージカード（設置場所：玄関靴箱）"
  );
  assert.equal(
    roomAmenitySummary("206", { type: "arrival_amenities_only", adults: 1, children: 2, extraBedUsers: 1 }),
    "・206号室：大人用スリッパ 1足 ／ 子ども用スリッパ 2足 ／ 歯ブラシ 3本（設置場所：室内）"
  );
  assert.equal(
    roomAmenitySummary("203", { type: "checkout", adults: 0, children: 0, extraBedUsers: 0 }),
    ""
  );
});

test("reportBodyは別枠の【アメニティセット】に各客室の配置アメニティを記録し、ユニット1（共用部）から客室3作業を除外する", () => {
  const work = makeWork("安田尚人");
  work.staffNames = ["佐藤"];
  work.startedAt = "2026-12-01T00:55:00.000Z";
  work.roomCodes = ["203", "204", "205"];
  work.rooms["203"] = { type: "checkout", adults: 2, children: 0, extraBedUsers: 0 };
  work.rooms["204"] = { type: "stay_amenities_only", adults: 1, children: 1, extraBedUsers: 0 };
  work.rooms["205"] = { type: "checkout", adults: 0, children: 0, extraBedUsers: 0 };

  const body = reportBody("2026-12-01", work);
  assert.doesNotMatch(body, /● ベッドメイキング|● アメニティセット|● 部屋掃除/);
  assert.match(
    body,
    /【アメニティセット】\n・203号室：大人用スリッパ 2足 ／ 歯ブラシ 2本 ／ 枕 2個（設置場所：部屋）\n・204号室：大人用スリッパ 1足 ／ 子ども用スリッパ 1足 ／ 歯ブラシ 2本 ／ メッセージカード（設置場所：玄関靴箱）/
  );
  assert.doesNotMatch(body, /・205号室：/);
});

test("部屋ごとの作業時間（roomTasks）は任意入力で、入力時は作業時間算出とレポート【ユニット1（客室チェック）】に反映される", () => {
  const work = makeWork("安田尚人");
  work.staffNames = ["佐藤"];
  work.startedAt = "2026-12-04T00:55:00.000Z";
  work.roomCodes = ["203", "204"];
  work.roomTasks = {
    "203": { assignees: ["佐藤"], startedAt: "10:00", finishedAt: "10:30", completed: true },
  };
  work.tasks.corridor = { assignees: ["安田尚人"], startedAt: "10:20", finishedAt: "10:50", timeNote: "", completed: true, completedCount: 0 };

  const saved = cleanWork(work);
  assert.equal(workElapsedMinutes(saved), 50);
  const body = reportBody("2026-12-04", saved);
  assert.match(body, /【ユニット1（客室チェック）】\n● 203号室\n  佐藤　10:00〜10:30/);
  assert.doesNotMatch(body, /● 204号室/);
  assert(body.indexOf("【ユニット1（客室チェック）】") < body.indexOf("【ユニット1（共用部）】"));

  renameStaff(saved, 0, "鈴木", "佐藤");
  assert.deepEqual(saved.roomTasks?.["203"]?.assignees, ["鈴木"]);

  saved.roomTasks!["204"] = { assignees: ["鈴木"], startedAt: "11:00", finishedAt: "10:30", completed: false };
  assert.ok(missingForReport(cleanWork(saved)).includes("204号室の時刻"));
});
