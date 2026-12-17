export type FileLengthClassification = 'source' | 'test';

export interface FileLengthThresholds {
  readonly warning: number;
  readonly error: number;
}

export interface FileLengthLimits {
  readonly source: FileLengthThresholds;
  readonly test: FileLengthThresholds;
}

export interface FileLengthDowngrade {
  readonly path: string;
  readonly ceiling: number;
  readonly card: string;
  readonly reason: string;
}

export interface CompiledExemptPattern {
  readonly regex: RegExp;
  readonly matchesBaseNameOnly: boolean;
}

export interface LocPolicy {
  readonly exempt: readonly string[];
  readonly downgrades: readonly FileLengthDowngrade[];
}

export interface FileLengthFile {
  readonly path: string;
  readonly lines: number;
}

export interface FileLengthFinding {
  readonly rule: 'file-length';
  readonly file: string;
  readonly lines: number;
  readonly limit: number;
  readonly classification: FileLengthClassification;
  readonly severity: 'warning' | 'error';
  readonly downgraded: boolean;
  readonly message: string;
}

export interface FileLengthReport {
  readonly warnings: readonly FileLengthFinding[];
  readonly errors: readonly FileLengthFinding[];
}

const SUPPORTED_EXTENSIONS = ['.ts', '.tsx', '.js', '.rs'] as const;
const TEST_PATH_PREFIXES = ['tests/', 'src-tauri/tests/'] as const;
const TEST_FILE_PATTERN = /\.(?:test|spec)\.(?:ts|tsx|js)$/;
const REGEXP_SPECIAL_CHARS = /[.+^${}()|[\]\\]/g;

export function normalizePath(filePath: string): string {
  return filePath.replace(/\\/g, '/').replace(/^\.\//, '');
}

export function countPhysicalLines(content: string): number {
  if (content.length === 0) {
    return 0;
  }

  const lines = content.split(/\r\n|\r|\n/);
  const endsWithLineBreak = content.endsWith('\n') || content.endsWith('\r');
  return endsWithLineBreak ? lines.length - 1 : lines.length;
}

function globToRegExp(pattern: string): RegExp {
  const source = normalizePath(pattern)
    .split(/(\*\*\/|\*\*|\*|\?)/)
    .map((token) => {
      if (token === '**/') {
        return '(?:.*/)?';
      }
      if (token === '**') {
        return '.*';
      }
      if (token === '*') {
        return '[^/]*';
      }
      if (token === '?') {
        return '[^/]';
      }
      return token.replace(REGEXP_SPECIAL_CHARS, '\\$&');
    })
    .join('');
  return new RegExp(`^${source}$`);
}

export function compileExemptPatterns(
  exemptPatterns: readonly string[]
): readonly CompiledExemptPattern[] {
  return exemptPatterns.map((pattern) => ({
    regex: globToRegExp(pattern),
    matchesBaseNameOnly: !normalizePath(pattern).includes('/'),
  }));
}

export function matchesCompiledExemptPatterns(
  filePath: string,
  compiledPatterns: readonly CompiledExemptPattern[]
): boolean {
  const normalized = normalizePath(filePath);
  const baseName = normalized.slice(normalized.lastIndexOf('/') + 1);
  return compiledPatterns.some(
    (compiled) =>
      compiled.regex.test(normalized) ||
      (compiled.matchesBaseNameOnly && compiled.regex.test(baseName))
  );
}

export function isExempt(filePath: string, exemptPatterns: readonly string[]): boolean {
  return matchesCompiledExemptPatterns(filePath, compileExemptPatterns(exemptPatterns));
}

export function classifyFile(filePath: string): FileLengthClassification {
  const normalized = normalizePath(filePath);
  if (TEST_PATH_PREFIXES.some((prefix) => normalized.startsWith(prefix))) {
    return 'test';
  }

  return TEST_FILE_PATTERN.test(normalized) ? 'test' : 'source';
}

function hasSupportedExtension(filePath: string): boolean {
  const normalized = normalizePath(filePath).toLowerCase();
  return SUPPORTED_EXTENSIONS.some((extension) => normalized.endsWith(extension));
}

/**
 * Enforces physical-line limits from docs/manifesto/LIMITS.md and per-file
 * downgrades from tests/architecture/loc-policy.json. It evaluates a flat file
 * inventory instead of a ModuleGraph because the scanned scope also covers Rust
 * files and scripts that the TypeScript dependency graphs do not include.
 */
export class FileLengthRule {
  public readonly name = 'file-length';
  public readonly description =
    'Enforces file length limits with per-file downgrades and a ratchet against growth.';

  public evaluate(
    files: readonly FileLengthFile[],
    policy: LocPolicy,
    limits: FileLengthLimits
  ): FileLengthReport {
    const warnings: FileLengthFinding[] = [];
    const errors: FileLengthFinding[] = [];
    // Compiling once per evaluation avoids recompiling every glob for every scanned file.
    const compiledExemptPatterns = compileExemptPatterns(policy.exempt);
    const downgradesByPath = new Map<string, FileLengthDowngrade>();
    const duplicateDowngradePaths = new Set<string>();

    for (const downgrade of policy.downgrades) {
      const downgradePath = normalizePath(downgrade.path);
      if (downgradesByPath.has(downgradePath)) {
        duplicateDowngradePaths.add(downgradePath);
      } else {
        downgradesByPath.set(downgradePath, downgrade);
      }
    }

    const scannedLines = new Map<string, number>();

    for (const file of files) {
      const normalizedPath = normalizePath(file.path);
      if (
        matchesCompiledExemptPatterns(normalizedPath, compiledExemptPatterns) ||
        !hasSupportedExtension(normalizedPath)
      ) {
        continue;
      }

      scannedLines.set(normalizedPath, file.lines);
      const classification = classifyFile(normalizedPath);
      const finding = this.evaluateFile(
        normalizedPath,
        file.lines,
        classification,
        limits[classification],
        downgradesByPath.get(normalizedPath)
      );

      if (finding?.severity === 'error') {
        errors.push(finding);
      } else if (finding) {
        warnings.push(finding);
      }
    }

    for (const duplicatePath of duplicateDowngradePaths) {
      const classification = classifyFile(duplicatePath);
      errors.push(
        this.errorFinding(
          duplicatePath,
          scannedLines.get(duplicatePath) ?? 0,
          limits[classification].error,
          classification,
          false,
          `Duplicate downgrade for ${duplicatePath} in tests/architecture/loc-policy.json: the path is listed more than once, so only one ceiling would apply. Keep exactly one entry for the file.`
        )
      );
    }

    for (const downgrade of downgradesByPath.values()) {
      if (typeof downgrade.card !== 'string' || downgrade.card.trim() === '') {
        const file = normalizePath(downgrade.path);
        const classification = classifyFile(file);
        errors.push(
          this.errorFinding(
            file,
            scannedLines.get(file) ?? 0,
            limits[classification].error,
            classification,
            false,
            `Downgrade for ${file} is missing its decomposing card in tests/architecture/loc-policy.json: name the card that will decompose the file, or TBD (<phase> planning) until that card exists.`
          )
        );
      }

      const staleFinding = this.findStaleDowngrade(downgrade, scannedLines, limits);
      if (staleFinding) {
        errors.push(staleFinding);
      }
    }

    return { warnings, errors };
  }

  private evaluateFile(
    file: string,
    lines: number,
    classification: FileLengthClassification,
    thresholds: FileLengthThresholds,
    downgrade: FileLengthDowngrade | undefined
  ): FileLengthFinding | null {
    if (lines <= thresholds.warning) {
      return null;
    }

    if (lines > thresholds.error && !downgrade) {
      return this.errorFinding(
        file,
        lines,
        thresholds.error,
        classification,
        false,
        `${file} has ${lines} lines, exceeding the ${thresholds.error}-line error limit for ${classification} files. Decompose the file or add a reviewed downgrade with a ceiling in tests/architecture/loc-policy.json.`
      );
    }

    if (downgrade && lines > thresholds.error && lines > downgrade.ceiling) {
      return this.errorFinding(
        file,
        lines,
        downgrade.ceiling,
        classification,
        true,
        `${file} has ${lines} lines, exceeding its downgrade ceiling of ${downgrade.ceiling} (error limit ${thresholds.error}) for ${classification} files. Split the file or raise the reviewed ceiling in tests/architecture/loc-policy.json.`
      );
    }

    if (downgrade && lines > thresholds.error) {
      return this.warningFinding(
        file,
        lines,
        thresholds.error,
        classification,
        true,
        `${file} has ${lines} lines, above the ${thresholds.error}-line error limit for ${classification} files but downgraded within its ${downgrade.ceiling}-line ceiling: ${downgrade.reason}`
      );
    }

    return this.warningFinding(
      file,
      lines,
      thresholds.warning,
      classification,
      false,
      `${file} has ${lines} lines, above the ${thresholds.warning}-line warning limit for ${classification} files. Review cohesion and decompose when it improves the code.`
    );
  }

  private findStaleDowngrade(
    downgrade: FileLengthDowngrade,
    scannedLines: ReadonlyMap<string, number>,
    limits: FileLengthLimits
  ): FileLengthFinding | null {
    const file = normalizePath(downgrade.path);
    const classification = classifyFile(file);
    const errorLimit = limits[classification].error;
    const lines = scannedLines.get(file);

    if (lines === undefined) {
      return this.errorFinding(
        file,
        0,
        errorLimit,
        classification,
        false,
        `Stale downgrade for ${file}: the file does not exist or is excluded from scanning, so its ${errorLimit}-line error limit cannot apply. Remove the entry from tests/architecture/loc-policy.json.`
      );
    }

    if (lines <= errorLimit) {
      return this.errorFinding(
        file,
        lines,
        errorLimit,
        classification,
        false,
        `Stale downgrade for ${file}: it has ${lines} lines, within the ${errorLimit}-line error limit for ${classification} files. Remove the entry from tests/architecture/loc-policy.json.`
      );
    }

    return null;
  }

  private warningFinding(
    file: string,
    lines: number,
    limit: number,
    classification: FileLengthClassification,
    downgraded: boolean,
    message: string
  ): FileLengthFinding {
    return {
      rule: 'file-length',
      file,
      lines,
      limit,
      classification,
      severity: 'warning',
      downgraded,
      message,
    };
  }

  private errorFinding(
    file: string,
    lines: number,
    limit: number,
    classification: FileLengthClassification,
    downgraded: boolean,
    message: string
  ): FileLengthFinding {
    return {
      rule: 'file-length',
      file,
      lines,
      limit,
      classification,
      severity: 'error',
      downgraded,
      message,
    };
  }
}
