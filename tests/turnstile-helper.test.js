import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import test from "node:test";

const source = await readFile(new URL("../wa-turnstile.js", import.meta.url), "utf8");

function createHarness({ hostname = "wealtharrays.com", config = { configured: true, site_key: "public-test-site-key" } } = {}) {
  const calls = { fetch: [], render: [], reset: 0 };
  let widgetOptions;
  const window = {
    location: { hostname },
    turnstile: {
      render(_host, options) { widgetOptions = options; calls.render.push(options); return "test-widget"; },
      reset() { calls.reset++; },
      execute() { widgetOptions.callback("browser-test-turnstile-token"); }
    }
  };
  const document = {
    body: {
      dataset: { waApiBase: "https://api.example.test" },
      append() {}
    },
    createElement() { return { style: {}, setAttribute() {}, remove() {} }; },
    querySelector() { return null; },
    head: { append() {} }
  };
  const sandbox = {
    window,
    document,
    fetch: async url => {
      calls.fetch.push(url);
      return { ok: true, async json() { return config; } };
    },
    setTimeout,
    clearTimeout
  };
  vm.runInNewContext(source, sandbox, { filename: "wa-turnstile.js" });
  return { api: window.WATurnstile, calls };
}

test("Turnstile helper fetches only public config and returns a fresh action-bound token", async () => {
  const { api, calls } = createHarness();
  const token = await api.getToken();
  assert.equal(token, "browser-test-turnstile-token");
  assert.deepEqual(calls.fetch, ["https://api.example.test/v1/security-config"]);
  assert.equal(calls.render.length, 1);
  assert.equal(calls.render[0].sitekey, "public-test-site-key");
  assert.equal(calls.render[0].action, "wealth_arrays_action");
  assert.equal(calls.render[0].appearance, "interaction-only");
  assert.equal(calls.render[0].execution, "execute");
});

test("Turnstile helper fails closed when the environment is not configured", async () => {
  const { api, calls } = createHarness({ config: { configured: false } });
  await assert.rejects(api.getToken(), /not configured/i);
  assert.equal(calls.render.length, 0);
});

test("Turnstile helper refuses unapproved hostnames before requesting config", async () => {
  const { api, calls } = createHarness({ hostname: "localhost" });
  await assert.rejects(api.getToken(), /unavailable on this hostname/i);
  assert.equal(calls.fetch.length, 0);
  assert.equal(calls.render.length, 0);
});
