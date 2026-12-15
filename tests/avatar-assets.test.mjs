import { fileURLToPath } from 'node:url';
import { relative, join } from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

test('all shipped MG art and engine files match the manifest', () => {
  const root = new URL('../', import.meta.url);
  const { files } = JSON.parse(readFileSync(new URL('src/avatar/asset-provenance.json', root)));
  const inventory = new Map(files.map(entry => [entry.path, entry]));
  assert.equal(inventory.size, files.length);
  for (const folder of ['characters/v4', 'mesh-characters', 'fullbody', 'motion-r15/mesh-confused']) {
    const dir = 'assets/' + folder + '/';
    for (const entry of readdirSync(new URL(dir, root), { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || entry.name.startsWith('.')) continue;
      const key = relative(fileURLToPath(root), join(entry.parentPath, entry.name)).replaceAll('\\', '/');
      const record = inventory.get(key);
      assert.ok(record, key);
      const bytes = readFileSync(new URL(key, root));
      assert.equal(bytes.length, record.bytes, key);
      assert.equal(createHash('sha256').update(bytes).digest('hex'), record.sha256, key);
      inventory.delete(key);
    }
  }
  assert.deepEqual([...inventory.keys()].slice(0, 10), []);
});
