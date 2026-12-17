import fs from 'node:fs';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import path from 'node:path';

const SET = '--set';
const TEST = '--test';
const VALIDATE = '--validate';
const UTF8 = 'utf8';
const NUMERIC_PART = /^[0-9]+$/;
const IDENTIFIER = /^[0-9A-Za-z-]+$/;

function isValidIdentifier(identifier) {
  return IDENTIFIER.test(identifier);
}

function isValidPrereleaseIdentifier(identifier) {
  if (!IDENTIFIER.test(identifier)) {
    return false;
  }
  return !(NUMERIC_PART.test(identifier) && identifier.length > 1 && identifier.startsWith('0'));
}

export function parseVersion(version) {
  if (typeof version !== 'string' || version.length === 0) {
    return null;
  }

  const plusIndex = version.indexOf('+');
  const coreAndPrerelease = plusIndex >= 0 ? version.slice(0, plusIndex) : version;
  if (plusIndex >= 0) {
    const buildIdentifiers = version.slice(plusIndex + 1).split('.');
    if (!buildIdentifiers.every(isValidIdentifier)) {
      return null;
    }
  }

  const dashIndex = coreAndPrerelease.indexOf('-');
  const core = dashIndex >= 0 ? coreAndPrerelease.slice(0, dashIndex) : coreAndPrerelease;
  if (dashIndex >= 0) {
    const prereleaseIdentifiers = coreAndPrerelease.slice(dashIndex + 1).split('.');
    if (!prereleaseIdentifiers.every(isValidPrereleaseIdentifier)) {
      return null;
    }
  }

  const parts = core.split('.');
  if (parts.length !== 3) {
    return null;
  }

  for (const part of parts) {
    if (!NUMERIC_PART.test(part) || (part.length > 1 && part.startsWith('0'))) {
      return null;
    }
  }

  return {
    major: Number(parts[0]),
    minor: Number(parts[1]),
    release: Number(parts[2])
  };
}

export function calculateVersionMetadata(version, existing) {
  const parsed = parseVersion(version);
  if (!parsed) {
    return null;
  }

  const subversions = existing?.subversions
    ? { ...existing.subversions }
    : { engine: 0, components: 0, translations: 0, front: 0 };

  return {
    ...parsed,
    subversions
  };
}

function runTests() {
  console.log('Running version parsing tests...');

  const stable = parseVersion('1.15.0');
  assert.ok(stable, 'Stable version should parse');
  assert.equal(stable.major, 1, 'Stable major should parse');
  assert.equal(stable.minor, 15, 'Stable minor should parse');
  assert.equal(stable.release, 0, 'Stable release should parse');

  assert.ok(parseVersion('1.15.0-rc.1'), 'Pre-release version should parse');
  assert.ok(parseVersion('1.15.0+build.5'), 'Build metadata version should parse');
  assert.ok(parseVersion('1.15.0-rc.1+build.5'), 'Pre-release with build metadata should parse');
  assert.ok(parseVersion('1.15.0-alpha-1'), 'Hyphenated pre-release identifier should parse');

  assert.equal(parseVersion('1.15'), null, 'Two-part version must be rejected');
  assert.equal(parseVersion('01.2.3'), null, 'Leading zero in core must be rejected');
  assert.equal(parseVersion('1.2.3-'), null, 'Empty pre-release must be rejected');
  assert.equal(parseVersion('1.2.3+'), null, 'Empty build metadata must be rejected');
  assert.equal(parseVersion('1.15.0.'), null, 'Trailing dot in core must be rejected');
  assert.equal(parseVersion('1.15.0-01'), null, 'Numeric pre-release with leading zero must be rejected');
  assert.equal(parseVersion('1.15.0-rc..1'), null, 'Empty pre-release identifier must be rejected');
  assert.equal(parseVersion('1.15.0-.'), null, 'Empty pre-release identifiers must be rejected');
  assert.equal(parseVersion('1.15.0+..'), null, 'Empty build identifiers must be rejected');
  assert.equal(parseVersion('v1.15.0'), null, 'Leading v must be rejected');
  assert.equal(parseVersion(''), null, 'Empty version must be rejected');

  const merged = calculateVersionMetadata('1.16.0', { major: 1, minor: 14, release: 7, subversions: { engine: 26, components: 5, translations: 2, front: 18 } });
  assert.ok(merged, 'Metadata calculation should succeed');
  assert.equal(merged.major, 1, 'Major must follow the target version');
  assert.equal(merged.minor, 16, 'Minor must follow the target version');
  assert.equal(merged.release, 0, 'Release must follow the target version');
  assert.deepEqual(merged.subversions, { engine: 26, components: 5, translations: 2, front: 18 }, 'Subversions must be preserved');

  console.log('All tests passed!');
}

function applyVersion(version) {
  const metadataFile = path.resolve('metadata.json');
  if (!fs.existsSync(metadataFile)) {
    console.error('metadata.json not found! Please create metadata.json first.');
    process.exit(1);
  }

  const metadata = JSON.parse(fs.readFileSync(metadataFile, UTF8));
  const nextVersions = calculateVersionMetadata(version, metadata.versions);
  if (!nextVersions) {
    console.error(`Invalid version '${version}'. Expected SemVer 2.0.0 MAJOR.MINOR.PATCH with an optional pre-release or build suffix.`);
    process.exit(1);
  }

  metadata.version = version;
  metadata.versions = nextVersions;
  fs.writeFileSync(metadataFile, JSON.stringify(metadata, null, 2) + '\n');

  execSync('bun scripts/sync_metadata.js', { stdio: 'inherit' });
  console.log(`Updated versions: ${version}`);
}

const currentFile = path.resolve(process.argv[1] ?? '');
const isDirectExecution = currentFile === path.resolve(import.meta.filename ?? '');

if (isDirectExecution) {
  const args = process.argv.slice(2);

  if (args.includes(TEST)) {
    try {
      runTests();
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
    process.exit(0);
  }

  const validateIndex = args.indexOf(VALIDATE);
  if (validateIndex >= 0) {
    const candidate = args[validateIndex + 1];
    if (!candidate || !parseVersion(candidate)) {
      console.error(`Invalid version '${candidate ?? ''}'. Expected SemVer 2.0.0 MAJOR.MINOR.PATCH with an optional pre-release or build suffix.`);
      process.exit(1);
    }
    console.log(`Valid version: ${candidate}`);
    process.exit(0);
  }

  const setIndex = args.indexOf(SET);
  const requestedVersion = setIndex >= 0 ? args[setIndex + 1] : undefined;

  if (!requestedVersion) {
    console.error(`Please provide ${SET} <version> (for example: bun scripts/bump_versions.js --set 1.15.0)`);
    process.exit(1);
  }

  applyVersion(requestedVersion);
}
