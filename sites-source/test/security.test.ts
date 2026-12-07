import test from "node:test";
import assert from "node:assert/strict";
import { detectImageMime, isValidMutationOrigin, withSecurityHeaders } from "../lib/security.ts";
import { IDLE_LIMIT_MS, startSession } from "../lib/idle-session-core.mjs";

test("isValidMutationOriginは同一Originかつcross-siteでない更新リクエストのみ許可する", () => {
  const valid = new Request("https://kiiya-cleaning-checker.asobe.workers.dev/api/works", {
    method: "POST",
    headers: { origin: "https://kiiya-cleaning-checker.asobe.workers.dev", "sec-fetch-site": "same-origin" },
  });
  assert.equal(isValidMutationOrigin(valid), true);

  const missingOrigin = new Request("https://kiiya-cleaning-checker.asobe.workers.dev/api/works", { method: "POST" });
  assert.equal(isValidMutationOrigin(missingOrigin), false);

  const wrongOrigin = new Request("https://kiiya-cleaning-checker.asobe.workers.dev/api/works", {
    method: "POST",
    headers: { origin: "https://evil.example.com" },
  });
  assert.equal(isValidMutationOrigin(wrongOrigin), false);

  const crossSite = new Request("https://kiiya-cleaning-checker.asobe.workers.dev/api/works", {
    method: "POST",
    headers: { origin: "https://kiiya-cleaning-checker.asobe.workers.dev", "sec-fetch-site": "cross-site" },
  });
  assert.equal(isValidMutationOrigin(crossSite), false);
});

test("detectImageMimeはJPEG・PNG・WebPのマジックバイトのみを受け入れ偽装ファイルを拒否する", () => {
  assert.equal(detectImageMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(detectImageMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])), "image/png");
  assert.equal(detectImageMime(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50])), "image/webp");
  assert.equal(detectImageMime(new TextEncoder().encode("<svg onload=alert(1)>")), null);
  assert.equal(detectImageMime(new Uint8Array([0xff, 0xd8])), null);
});

test("withSecurityHeadersはセキュリティヘッダーを付与しHTTPS時のみHSTSを付ける", () => {
  const httpsRes = withSecurityHeaders(new Response("ok"), "https://kiiya-cleaning-checker.asobe.workers.dev/");
  assert.equal(httpsRes.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(httpsRes.headers.get("X-Frame-Options"), "DENY");
  assert.equal(httpsRes.headers.get("Referrer-Policy"), "strict-origin-when-cross-origin");
  assert.match(httpsRes.headers.get("Content-Security-Policy") || "", /frame-ancestors 'none'/);
  assert.match(httpsRes.headers.get("Strict-Transport-Security") || "", /max-age=31536000/);

  const httpRes = withSecurityHeaders(new Response("ok"), "http://127.0.0.1:8787/");
  assert.equal(httpRes.headers.get("Strict-Transport-Security"), null);
});

test("startSessionは新規セッション作成時に期限切れセッションを掃除する", async () => {
  const executed: { sql: string; args: unknown[] }[] = [];
  const fakeDb = {
    prepare(sql: string) {
      return {
        bind(...args: unknown[]) {
          return { sql, args };
        },
      };
    },
    async batch(statements: { sql: string; args: unknown[] }[]) {
      executed.push(...statements);
      return [];
    },
  };
  const now = 1_700_000_000_000;
  const token = await startSession(fakeDb, { userId: "u1", email: "a@example.com", displayName: "職員A" }, now);
  assert.ok(token.length >= 32);
  assert.equal(executed.length, 2);
  assert.match(executed[0].sql, /DELETE FROM app_sessions WHERE last_activity_ms <= \?/);
  assert.deepEqual(executed[0].args, [now - IDLE_LIMIT_MS]);
  assert.match(executed[1].sql, /INSERT INTO app_sessions/);
});
