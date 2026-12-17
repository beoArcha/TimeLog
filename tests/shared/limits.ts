import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export type LimitsErrorCode = 'duplicate-key' | 'missing-document' | 'missing-key' | 'non-numeric-value';

export class LimitsError extends Error {
  public readonly code: LimitsErrorCode;

  constructor(code: LimitsErrorCode, message: string) {
    super(message);
    this.name = 'LimitsError';
    this.code = code;
  }
}

export interface Limits {
  readonly values: ReadonlyMap<string, number>;
  require(key: string): number;
}

const NUMERIC_VALUE_PATTERN = /^\d+$/;
const TABLE_SEPARATOR_PATTERN = /^:?-{3,}:?$/;

function parseTableCells(line: string): string[] | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) {
    return null;
  }

  const inner = trimmed.endsWith('|') ? trimmed.slice(1, -1) : trimmed.slice(1);
  return inner.split('|').map((cell) => cell.trim());
}

function stripKeyBackticks(keyCell: string): string {
  return keyCell.replace(/^`|`$/g, '').trim();
}

function fenceMarker(line: string): '```' | '~~~' | null {
  const trimmedStart = line.trimStart();
  if (trimmedStart.startsWith('```')) {
    return '```';
  }
  return trimmedStart.startsWith('~~~') ? '~~~' : null;
}

export function parseLimits(markdown: string): Limits {
  const values = new Map<string, number>();
  let activeFence: '```' | '~~~' | null = null;
  let inLimitsTable = false;

  for (const line of markdown.split(/\r?\n/)) {
    const marker = fenceMarker(line);
    if (marker !== null && (activeFence === null || activeFence === marker)) {
      activeFence = activeFence === null ? marker : null;
      inLimitsTable = false;
      continue;
    }
    if (activeFence !== null) {
      continue;
    }

    const cells = parseTableCells(line);
    if (!cells || cells.length < 2) {
      inLimitsTable = false;
      continue;
    }

    const keyCell = cells[0];
    if (keyCell === 'Key') {
      inLimitsTable = cells[1] === 'Value';
      continue;
    }
    if (TABLE_SEPARATOR_PATTERN.test(keyCell) || !inLimitsTable) {
      continue;
    }

    const key = stripKeyBackticks(keyCell);
    const valueCell = cells[1];
    if (!NUMERIC_VALUE_PATTERN.test(valueCell)) {
      throw new LimitsError(
        'non-numeric-value',
        `Limit '${key}' has non-numeric value '${valueCell}' in LIMITS.md`
      );
    }
    if (values.has(key)) {
      throw new LimitsError('duplicate-key', `Limit '${key}' is defined more than once in LIMITS.md`);
    }

    values.set(key, Number(valueCell));
  }

  return {
    values,
    require(key: string): number {
      const value = values.get(key);
      if (value === undefined) {
        throw new LimitsError('missing-key', `Limit '${key}' is missing from LIMITS.md`);
      }
      return value;
    },
  };
}

function resolveLimitsDocument(): string {
  if (typeof import.meta.dirname === 'string' && import.meta.dirname.length > 0) {
    const candidate = path.resolve(import.meta.dirname, '../../docs/manifesto/LIMITS.md');
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  let directory = process.cwd();
  while (true) {
    const candidate = path.resolve(directory, 'docs/manifesto/LIMITS.md');
    if (existsSync(candidate)) {
      return candidate;
    }
    const parent = path.dirname(directory);
    if (parent === directory) {
      throw new LimitsError('missing-document', 'Could not locate docs/manifesto/LIMITS.md from the working directory');
    }
    directory = parent;
  }
}

export function readLimits(): Limits {
  return parseLimits(readFileSync(resolveLimitsDocument(), 'utf-8'));
}
