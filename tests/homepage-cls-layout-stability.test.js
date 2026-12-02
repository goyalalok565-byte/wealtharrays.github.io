import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const css = await readFile(new URL("../homepage-refresh.css", import.meta.url), "utf8");

test("homepage desktop header reserves currency width and keeps navigation on one row", () => {
  assert.match(css, /\.site-nav\{flex:1 1 auto;min-width:0;flex-wrap:nowrap;overflow-x:auto/);
  assert.match(css, /\.site-nav a\{flex:0 0 auto;white-space:nowrap\}/);
  assert.match(css, /\.masthead-controls select\{width:116px;min-width:116px;flex:0 0 116px\}/);
  assert.match(css, /@media\(max-width:1000px\)/);
  assert.match(css, /@media\(max-width:650px\)/);
});
