import test from "node:test";
import assert from "node:assert/strict";
import { extractStaffNameHistory, makeWork, reportBody, roomAmenitySummary } from "../lib/domain.ts";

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

test("reportBodyはアメニティセットの下部に各客室の配置アメニティを記録する", () => {
  const work = makeWork("安田尚人");
  work.staffNames = ["佐藤"];
  work.startedAt = "2026-12-01T00:55:00.000Z";
  work.roomCodes = ["203", "204", "205"];
  work.rooms["203"] = { type: "checkout", adults: 2, children: 0, extraBedUsers: 0 };
  work.rooms["204"] = { type: "stay_amenities_only", adults: 1, children: 1, extraBedUsers: 0 };
  work.rooms["205"] = { type: "checkout", adults: 0, children: 0, extraBedUsers: 0 };
  work.tasks.amenities = {
    assignees: ["安田尚人"],
    startedAt: "10:56",
    finishedAt: "10:58",
    timeNote: "",
    completed: true,
    completedCount: 0,
  };

  const body = reportBody("2026-12-01", work);
  assert.match(
    body,
    /● アメニティセット　203、204号室\n  安田尚人　10:56〜10:58\n  ・203号室：大人用スリッパ 2足 ／ 歯ブラシ 2本 ／ 枕 2個（設置場所：部屋）\n  ・204号室：大人用スリッパ 1足 ／ 子ども用スリッパ 1足 ／ 歯ブラシ 2本 ／ メッセージカード（設置場所：玄関靴箱）/
  );
  assert.doesNotMatch(body, /・205号室：/);
});
