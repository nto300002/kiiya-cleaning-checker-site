import test from "node:test";
import assert from "node:assert/strict";
import { isLocalPreviewAllowed } from "../lib/local-preview.ts";

test("isLocalPreviewAllowedはAPP_ENV=localかつhttpの127.0.0.1/localhostのみ許可する", () => {
  assert.equal(isLocalPreviewAllowed("http://127.0.0.1:8787/session", "local"), true);
  assert.equal(isLocalPreviewAllowed("http://localhost:8787/auth/local-preview", "local"), true);
  assert.equal(isLocalPreviewAllowed("http://127.0.0.1:8787/session", "production"), false);
  assert.equal(isLocalPreviewAllowed("http://127.0.0.1:8787/session", "staging"), false);
  assert.equal(isLocalPreviewAllowed("http://127.0.0.1:8787/session", undefined), false);
  assert.equal(isLocalPreviewAllowed("https://127.0.0.1:8787/session", "local"), false);
  assert.equal(isLocalPreviewAllowed("https://kiiya-cleaning-checker.asobe.workers.dev/session", "local"), false);
  assert.equal(isLocalPreviewAllowed("https://kiiya-cleaning-checker.asobe.workers.dev/session", "production"), false);
});
