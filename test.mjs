// Regression test for the "strips Referer/Sec-Fetch on every site" bug (<= 0.3.15):
// header stripping must stay scoped to the LLM hosts, never <all_urls>.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const EXPECTED = JSON.parse(readFileSync("rules/frame_unblock.json", "utf8"))[0]
  .condition.requestDomains;

const dnrRules = [];
const listeners = [];
const stub = () => ({
  addListener: (fn, filter, extra) => listeners.push({ filter, extra }),
});
globalThis.browser = {
  declarativeNetRequest: {
    updateDynamicRules: (o) => (dnrRules.push(...o.addRules), Promise.resolve()),
    getDynamicRules: async () => dnrRules,
    getEnabledRulesets: async () => [],
  },
  webRequest: { onBeforeSendHeaders: stub(), onHeadersReceived: stub() },
};
await import("./background.js");

test("dynamic DNR rule is scoped to the LLM hosts", () => {
  assert.deepEqual(dnrRules[0].condition.requestDomains, EXPECTED);
});

test("webRequest listeners are scoped to the LLM hosts", () => {
  assert.equal(listeners.length, 2);
  for (const { filter } of listeners) {
    assert.ok(!filter.urls.includes("<all_urls>"), "listener must not use <all_urls>");
    assert.deepEqual(filter.urls, EXPECTED.map((h) => `*://${h}/*`));
  }
});
