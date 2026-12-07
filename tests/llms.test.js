import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../llms.txt', import.meta.url), 'utf8');
const sections = new Map();
let current = '';
for (const line of source.split(/\r?\n/)) {
  const heading = line.match(/^##\s+(.+)$/);
  if (heading) {
    current = heading[1];
    sections.set(current, []);
  } else if (current && line.startsWith('- ')) {
    sections.get(current).push(line);
  }
}

const linkSections = ['Primary pages', 'All 55 calculators', 'Calculator collections', 'Advanced scenario tools', 'Guide library'];

test('llms.txt uses valid Markdown links in every resource section', () => {
  for (const name of linkSections) {
    const lines = sections.get(name);
    assert.ok(lines?.length, `missing or empty section: ${name}`);
    for (const line of lines) {
      assert.match(line, /^- \[[^\]]+\]\(https:\/\/wealtharrays\.com\/[^)]+\)$/,
        `${name} contains a malformed resource link: ${line}`);
    }
  }
});

test('llms.txt lists 55 unique calculator routes', () => {
  const links = sections.get('All 55 calculators').map(line => line.match(/\]\((https:\/\/wealtharrays\.com\/[^)]+)\)$/)[1]);
  assert.equal(links.length, 55);
  assert.equal(new Set(links).size, 55);
});

test('llms.txt resource links stay on the canonical HTTPS host', () => {
  for (const name of linkSections) {
    for (const line of sections.get(name)) {
      const url = line.match(/\]\(([^)]+)\)$/)[1];
      assert.ok(url.startsWith('https://wealtharrays.com/'), url);
    }
  }
});
