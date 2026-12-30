import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const version = '1.0.0';
const commit = '66a6813e332760d8a72698308b22adf4298e4ad7';
const sha256 = '25536628083ddd5af55b8bc5dd280cb1beb88bf76ef49507bdc58582ca7252f7';
const bytes = readFileSync(new URL('../../src/styles/erra/tokens.css', import.meta.url));
assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256, 'Erra token bytes differ from pinned commit');
assert.ok(bytes.toString('utf8').startsWith(`/* Generated from tokens.json (Erra ${version}). Do not edit directly. */`));
const design = readFileSync(new URL('../../DESIGN.md', import.meta.url), 'utf8');
assert.ok(design.includes(commit) && design.includes(version), 'Document pinned Erra version and commit');
const styles = readFileSync(new URL('../../src/styles/index.css', import.meta.url), 'utf8');
assert.equal(styles.match(/@import\s+["']\.\/erra\/tokens\.css["'];/g)?.length, 1);
console.log(`Erra ${version} • ${commit} • SHA256 verified`);
