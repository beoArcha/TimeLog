import { describe, it, expect } from 'vitest';
import {
  FileLengthRule,
  type FileLengthDowngrade,
  type FileLengthFile,
  type FileLengthLimits,
  type LocPolicy,
} from '../rules/file-length.rule';

const LIMITS: FileLengthLimits = {
  source: { warning: 400, error: 600 },
  test: { warning: 600, error: 900 },
};

function aPolicy(overrides: Partial<LocPolicy> = {}): LocPolicy {
  return { exempt: [], downgrades: [], ...overrides };
}

function aFile(filePath: string, lines: number): FileLengthFile {
  return { path: filePath, lines };
}

function aDowngrade(filePath: string, ceiling: number): FileLengthDowngrade {
  return {
    path: filePath,
    ceiling,
    card: 'P24-01',
    reason: 'Pending decomposition in a follow-up card',
  };
}

describe('FileLengthRule', () => {
  const rule = new FileLengthRule();

  it('should report no findings when a file is at or under the warning limit', () => {
    // Arrange
    const files = [aFile('src/features/small.ts', 400)];

    // Act
    const report = rule.evaluate(files, aPolicy(), LIMITS);

    // Assert
    expect(report.warnings).toHaveLength(0);
    expect(report.errors).toHaveLength(0);
  });

  it('should report a warning when a source file is above the warning limit but within the error limit', () => {
    // Arrange
    const files = [aFile('src/features/large.ts', 450)];

    // Act
    const report = rule.evaluate(files, aPolicy(), LIMITS);

    // Assert
    expect(report.errors).toHaveLength(0);
    expect(report.warnings).toHaveLength(1);
    expect(report.warnings[0].file).toBe('src/features/large.ts');
    expect(report.warnings[0].lines).toBe(450);
    expect(report.warnings[0].limit).toBe(400);
    expect(report.warnings[0].classification).toBe('source');
    expect(report.warnings[0].severity).toBe('warning');
    expect(report.warnings[0].message).toContain('src/features/large.ts');
    expect(report.warnings[0].message).toContain('450');
    expect(report.warnings[0].message).toContain('400');
  });

  it('should report an error when a source file exceeds the error limit without a downgrade', () => {
    // Arrange
    const files = [aFile('src/features/huge.ts', 650)];

    // Act
    const report = rule.evaluate(files, aPolicy(), LIMITS);

    // Assert
    expect(report.warnings).toHaveLength(0);
    expect(report.errors).toHaveLength(1);
    expect(report.errors[0].file).toBe('src/features/huge.ts');
    expect(report.errors[0].lines).toBe(650);
    expect(report.errors[0].limit).toBe(600);
    expect(report.errors[0].rule).toBe('file-length');
    expect(report.errors[0].message).toContain('src/features/huge.ts');
    expect(report.errors[0].message).toContain('650');
    expect(report.errors[0].message).toContain('600');
  });

  it('should ignore exempt file types when they exceed every threshold', () => {
    // Arrange
    const policy = aPolicy({ exempt: ['*.json', 'src/bindings/**'] });
    const files = [
      aFile('tests/shared/fixtures/huge.json', 5000),
      aFile('src/bindings/Generated.ts', 1200),
    ];

    // Act
    const report = rule.evaluate(files, policy, LIMITS);

    // Assert
    expect(report.warnings).toHaveLength(0);
    expect(report.errors).toHaveLength(0);
  });

  it('should downgrade an error to a warning when the file stays within its recorded ceiling', () => {
    // Arrange
    const policy = aPolicy({ downgrades: [aDowngrade('src/features/legacy.ts', 700)] });
    const files = [aFile('src/features/legacy.ts', 650)];

    // Act
    const report = rule.evaluate(files, policy, LIMITS);

    // Assert
    expect(report.errors).toHaveLength(0);
    expect(report.warnings).toHaveLength(1);
    expect(report.warnings[0].severity).toBe('warning');
    expect(report.warnings[0].downgraded).toBe(true);
    expect(report.warnings[0].limit).toBe(600);
    expect(report.warnings[0].message).toContain('src/features/legacy.ts');
    expect(report.warnings[0].message).toContain('650');
    expect(report.warnings[0].message).toContain('700');
    expect(report.warnings[0].message).toContain('Pending decomposition in a follow-up card');
  });

  it('should report an error when a downgraded file grows above its recorded ceiling', () => {
    // Arrange
    const policy = aPolicy({ downgrades: [aDowngrade('src/features/legacy.ts', 700)] });
    const files = [aFile('src/features/legacy.ts', 701)];

    // Act
    const report = rule.evaluate(files, policy, LIMITS);

    // Assert
    expect(report.warnings).toHaveLength(0);
    expect(report.errors).toHaveLength(1);
    expect(report.errors[0].lines).toBe(701);
    expect(report.errors[0].limit).toBe(700);
    expect(report.errors[0].message).toContain('src/features/legacy.ts');
    expect(report.errors[0].message).toContain('701');
    expect(report.errors[0].message).toContain('700');
  });

  it('should report a stale downgrade error when the downgraded file shrank below the error limit', () => {
    // Arrange
    const policy = aPolicy({ downgrades: [aDowngrade('src/features/legacy.ts', 700)] });
    const files = [aFile('src/features/legacy.ts', 350)];

    // Act
    const report = rule.evaluate(files, policy, LIMITS);

    // Assert
    expect(report.warnings).toHaveLength(0);
    expect(report.errors).toHaveLength(1);
    expect(report.errors[0].message).toContain('Stale downgrade');
    expect(report.errors[0].message).toContain('src/features/legacy.ts');
    expect(report.errors[0].message).toContain('350');
    expect(report.errors[0].message).toContain('600');
  });

  it('should report a stale downgrade error when the downgraded file no longer exists', () => {
    // Arrange
    const policy = aPolicy({ downgrades: [aDowngrade('src/features/removed.ts', 700)] });

    // Act
    const report = rule.evaluate([], policy, LIMITS);

    // Assert
    expect(report.warnings).toHaveLength(0);
    expect(report.errors).toHaveLength(1);
    expect(report.errors[0].file).toBe('src/features/removed.ts');
    expect(report.errors[0].message).toContain('Stale downgrade');
    expect(report.errors[0].message).toContain('src/features/removed.ts');
    expect(report.errors[0].message).toContain('600');
  });

  it('should report a duplicate downgrade error when a path is listed twice', () => {
    // Arrange
    const policy = aPolicy({
      downgrades: [
        aDowngrade('src/features/legacy.ts', 700),
        aDowngrade('src/features/legacy.ts', 700),
      ],
    });
    const files = [aFile('src/features/legacy.ts', 650)];

    // Act
    const report = rule.evaluate(files, policy, LIMITS);

    // Assert
    expect(report.warnings).toHaveLength(1);
    expect(report.errors).toHaveLength(1);
    expect(report.errors[0].file).toBe('src/features/legacy.ts');
    expect(report.errors[0].severity).toBe('error');
    expect(report.errors[0].message).toContain('Duplicate downgrade');
    expect(report.errors[0].message).toContain('src/features/legacy.ts');
  });

  it('should report an error when a downgrade has no card', () => {
    // Arrange
    const cardlessDowngrade = {
      path: 'src/features/legacy.ts',
      ceiling: 700,
      reason: 'Pending decomposition in a follow-up card',
    } as unknown as FileLengthDowngrade;
    const policy = aPolicy({ downgrades: [cardlessDowngrade] });
    const files = [aFile('src/features/legacy.ts', 650)];

    // Act
    const report = rule.evaluate(files, policy, LIMITS);

    // Assert
    expect(report.errors).toHaveLength(1);
    expect(report.errors[0].file).toBe('src/features/legacy.ts');
    expect(report.errors[0].severity).toBe('error');
    expect(report.errors[0].message).toContain('missing its decomposing card');
    expect(report.errors[0].message).toContain('src/features/legacy.ts');
  });

  it('should classify test paths separately from source paths when applying thresholds', () => {
    // Arrange
    const files = [
      aFile('src/features/example.ts', 650),
      aFile('tests/unit/example.ts', 650),
      aFile('src/features/example.test.ts', 650),
      aFile('src-tauri/tests/integration/example.rs', 650),
    ];

    // Act
    const report = rule.evaluate(files, aPolicy(), LIMITS);

    // Assert
    expect(report.errors).toHaveLength(1);
    expect(report.errors[0].file).toBe('src/features/example.ts');
    expect(report.errors[0].classification).toBe('source');
    expect(report.errors[0].limit).toBe(600);
    expect(report.warnings).toHaveLength(3);
    expect(report.warnings.every((warning) => warning.classification === 'test')).toBe(true);
    expect(report.warnings.every((warning) => warning.limit === 600)).toBe(true);
    expect(report.warnings.map((warning) => warning.file).sort()).toEqual([
      'src-tauri/tests/integration/example.rs',
      'src/features/example.test.ts',
      'tests/unit/example.ts',
    ]);
  });
});
