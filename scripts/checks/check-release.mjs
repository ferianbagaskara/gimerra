import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8');
const pkg = JSON.parse(read('package.json'));
const lock = JSON.parse(read('package-lock.json'));
assert.match(pkg.version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/, 'Use a stable SemVer package version (major.minor.patch)');
assert.equal(lock.version, pkg.version, 'Root package-lock version must match package.json');
assert.equal(lock.packages?.['']?.version, pkg.version, 'Lockfile root package version must match package.json');
assert.match(read('CHANGELOG.md'), /^## \[Unreleased\]\s*$/m, 'Maintain a CHANGELOG.md Unreleased entry');
console.log(`Release metadata verified: ${pkg.version} (no version bump or release implied).`);
