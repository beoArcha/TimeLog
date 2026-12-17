import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { readLimits } from '../../../shared/limits';
import {
  FileLengthRule,
  countPhysicalLines,
  compileExemptPatterns,
  matchesCompiledExemptPatterns,
  type CompiledExemptPattern,
  type FileLengthFile,
  type FileLengthFinding,
  type FileLengthLimits,
  type LocPolicy,
} from '../../rules/file-length.rule';

const WORKSPACE_ROOT = path.resolve(__dirname, '../../../..');
const POLICY_PATH = path.resolve(WORKSPACE_ROOT, 'tests/architecture/loc-policy.json');
const SCAN_ROOTS = ['src', 'src-tauri/src', 'scripts', 'tests', 'src-tauri/tests'] as const;
const SKIPPED_DIRECTORIES = new Set([
  'node_modules',
  'target',
  'dist',
  'graphify-out',
  '.stryker-tmp',
  '.stryker-sandbox',
  '.git',
  'coverage',
]);
const SUPPORTED_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.rs']);

function loadPolicy(): LocPolicy {
  return JSON.parse(fs.readFileSync(POLICY_PATH, 'utf-8')) as LocPolicy;
}

function loadLimits(): FileLengthLimits {
  const limits = readLimits();
  return {
    source: {
      warning: limits.require('loc.source.warning'),
      error: limits.require('loc.source.error'),
    },
    test: {
      warning: limits.require('loc.test.warning'),
      error: limits.require('loc.test.error'),
    },
  };
}

function collectScannablePaths(
  rootRelative: string,
  compiledExemptPatterns: readonly CompiledExemptPattern[]
): string[] {
  const absoluteRoot = path.resolve(WORKSPACE_ROOT, rootRelative);
  if (!fs.existsSync(absoluteRoot)) {
    return [];
  }

  const found: string[] = [];
  const walk = (directory: string): void => {
    const entries = fs
      .readdirSync(directory, { withFileTypes: true })
      .sort((left, right) => left.name.localeCompare(right.name));

    for (const entry of entries) {
      const absolute = path.join(directory, entry.name);
      const relative = path.relative(WORKSPACE_ROOT, absolute).replace(/\\/g, '/');

      if (entry.isDirectory()) {
        // A trailing placeholder lets path globs such as src/bindings/** match the directory itself.
        const matchesExemptDirectory = matchesCompiledExemptPatterns(
          `${relative}/__placeholder__`,
          compiledExemptPatterns
        );
        if (!SKIPPED_DIRECTORIES.has(entry.name) && !matchesExemptDirectory) {
          walk(absolute);
        }
        continue;
      }

      const extension = path.extname(entry.name).toLowerCase();
      if (
        entry.isFile() &&
        SUPPORTED_EXTENSIONS.has(extension) &&
        !matchesCompiledExemptPatterns(relative, compiledExemptPatterns)
      ) {
        found.push(relative);
      }
    }
  };

  walk(absoluteRoot);
  return found;
}

function collectFiles(policy: LocPolicy): FileLengthFile[] {
  const compiledExemptPatterns = compileExemptPatterns(policy.exempt);
  const files: FileLengthFile[] = [];
  for (const root of SCAN_ROOTS) {
    for (const relativePath of collectScannablePaths(root, compiledExemptPatterns)) {
      const absolutePath = path.resolve(WORKSPACE_ROOT, relativePath);
      const content = fs.readFileSync(absolutePath, 'utf-8');
      files.push({ path: relativePath, lines: countPhysicalLines(content) });
    }
  }
  return files;
}

function formatWarning(warning: FileLengthFinding): string {
  return `  - ${warning.message}`;
}

export function registerFileLengthSuite(): void {
  describe('Architecture: File Length Limits', () => {
    const rule = new FileLengthRule();
    // The repository walk runs while Vitest collects the suite, where no per-test timeout applies,
    // so a loaded machine slows the run down instead of failing it.
    const policy = loadPolicy();
    const limits = loadLimits();
    const files = collectFiles(policy);

    it('should keep every scanned file within its file length limit when downgrades are respected', () => {
      // Act
      const report = rule.evaluate(files, policy, limits);

      // Assert
      if (report.warnings.length > 0) {
        console.warn(
          `File length warnings (${report.warnings.length}) from docs/manifesto/LIMITS.md#file-length:\n` +
            report.warnings.map(formatWarning).join('\n')
        );
      }

      if (report.errors.length > 0) {
        const details = report.errors.map((error) => `  - ${error.message}`).join('\n');
        expect.fail(
          `Found ${report.errors.length} file length violation(s):\n${details}\n` +
            'See .agents/rules/code_quality_standards.md and tests/architecture/loc-policy.json.'
        );
      }

      expect(report.errors).toHaveLength(0);
    });
  });
}
