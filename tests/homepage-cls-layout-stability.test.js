import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const css = await readFile(new URL("../homepage-refresh.css", import.meta.url), "utf8");

test("desktop homepage header reserves currency width and prevents navigation wrapping", () => {
  assert.match(css, /@media\s*\(min-width:\s*1001px\)/);
  assert.match(css, /\.site-nav\s*\{[^}]*flex-wrap:\s*nowrap/);
  assert.match(css, /\.site-nav\s*\{[^}]*overflow-x:\s*auto/);
  assert.match(css, /\.site-nav\s+a\s*\{[^}]*white-space:\s*nowrap/);
  assert.match(css, /\.masthead-controls\s+select\s*\{[^}]*min-width:\s*116px/);
});
