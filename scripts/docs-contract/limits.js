import { linesOutsideFences, normalizeRelPath } from './markdown.js';

export const LIMITS_OPT_OUT = '<!-- limits-ok -->';

function limitValue(values, key) {
  if (!values) return undefined;
  if (values instanceof Map) return values.get(key);
  return values[key];
}

function uniqueLimitValues(values, keys) {
  const result = [];
  for (const key of keys) {
    const value = limitValue(values, key);
    if (value !== undefined && value !== null && !result.includes(value)) {
      result.push(value);
    }
  }
  return result;
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildLimitPatterns(limitValues) {
  const patterns = [];
  const locValues = uniqueLimitValues(limitValues, [
    'loc.source.warning',
    'loc.source.error',
    'loc.test.warning',
    'loc.test.error',
  ]);
  if (locValues.length > 0) {
    const pattern = new RegExp(
      `\\b(${locValues.map(escapeRegExp).join('|')})\\s*(?:(?:physical|logical|net\\s+diff)\\s+)?(?:LOC|lines)\\b`,
      'i'
    );
    patterns.push({ subject: 'file length limit', test: (line) => pattern.test(line) });
  }

  const coreLines = limitValue(limitValues, 'rules.core.max-lines');
  if (coreLines !== undefined) {
    const pattern = new RegExp(`\\b${escapeRegExp(coreLines)}\\s*(?:(?:physical|logical)\\s+)?lines\\b`, 'i');
    patterns.push({ subject: 'rules core size', test: (line) => pattern.test(line) });
  }

  const ifsDepth = limitValue(limitValues, 'ifs.max-depth');
  if (ifsDepth !== undefined) {
    const depth = escapeRegExp(ifsDepth);
    const forward = new RegExp(`nested[^\\n]*depth[^\\n]*\\b${depth}\\b`, 'i');
    const reverse = new RegExp(`depth[^\\n]*nested[^\\n]*\\b${depth}\\b`, 'i');
    patterns.push({ subject: 'nested if depth', test: (line) => forward.test(line) || reverse.test(line) });
  }

  const prMin = limitValue(limitValues, 'pr.target.min');
  const prMax = limitValue(limitValues, 'pr.target.max');
  const prCeiling = limitValue(limitValues, 'pr.ceiling');
  if (prMin !== undefined && prMax !== undefined && prCeiling !== undefined) {
    const pattern = new RegExp(
      `\\b${escapeRegExp(prMin)}\\s*[–—-]\\s*(?:${escapeRegExp(prMax)}|${escapeRegExp(prCeiling)})\\s*(?:net\\s+diff\\s+)?LOC\\b`,
      'i'
    );
    patterns.push({ subject: 'pull request size range', test: (line) => pattern.test(line) });
  }
  const prValues = uniqueLimitValues(limitValues, ['pr.target.min', 'pr.target.max', 'pr.ceiling']);
  if (prValues.length > 0) {
    const pattern = new RegExp(
      `\\b(${prValues.map(escapeRegExp).join('|')})\\s*(?:net\\s+diff\\s+)?LOC\\b`,
      'i'
    );
    patterns.push({
      subject: 'pull request size',
      test: (line) => pattern.test(line) && /(pull request|\bPR\b|ceiling)/i.test(line),
    });
  }

  const vitestTimeout = limitValue(limitValues, 'test.vitest.timeout');
  if (vitestTimeout !== undefined) {
    const seconds = escapeRegExp(vitestTimeout);
    const millis = Number(vitestTimeout) * 1000;
    const millisAlternative = Number.isFinite(millis) ? `|${escapeRegExp(millis)}\\s*ms` : '';
    const pattern = new RegExp(`\\b(?:${seconds}\\s*(?:s|secs?|seconds?)${millisAlternative})\\b`, 'i');
    patterns.push({
      subject: 'test timeout',
      test: (line) => pattern.test(line) && /\btimeout\b/i.test(line),
    });
  }

  const maxDuration = limitValue(limitValues, 'test.max-duration');
  if (maxDuration !== undefined) {
    const pattern = new RegExp(`\\b${escapeRegExp(maxDuration)}\\s*(?:s|seconds?)\\b`, 'i');
    patterns.push({
      subject: 'maximum test duration',
      test: (line) => pattern.test(line) && /(timeout|test|duration)/i.test(line),
    });
  }

  const maxWorkers = limitValue(limitValues, 'test.local.max-workers');
  if (maxWorkers !== undefined) {
    const percentPattern = new RegExp(`\\b${escapeRegExp(maxWorkers)}\\s*%`);
    patterns.push({
      subject: 'local test max workers',
      test: (line) => {
        if (!/(?:maxWorkers|workers?)\b/i.test(line)) return false;
        const withoutCommandFlag = line.replace(/`[^`]*--maxWorkers=[^`]*`/g, '');
        return percentPattern.test(withoutCommandFlag);
      },
    });
  }

  const coverageKeys =
    limitValues instanceof Map
      ? [...limitValues.keys()].filter((key) => key.startsWith('coverage.'))
      : Object.keys(limitValues ?? {}).filter((key) => key.startsWith('coverage.'));
  const coverageValues = uniqueLimitValues(limitValues, coverageKeys);
  if (coverageValues.length > 0) {
    patterns.push({
      subject: 'coverage threshold',
      test: (line) => {
        if (!/coverage/i.test(line)) return false;
        const percents = [...line.matchAll(/\b(\d+(?:\.\d+)?)\s*%/g)].map((match) => Number(match[1]));
        return percents.some((percent) => coverageValues.includes(percent));
      },
    });
  }

  const cardValues = uniqueLimitValues(limitValues, ['card.size.s.max', 'card.size.m.max']);
  if (cardValues.length > 0) {
    const pattern = new RegExp(`\\b(${cardValues.map(escapeRegExp).join('|')})\\s*(?:net\\s+diff\\s+)?LOC\\b`, 'i');
    patterns.push({
      subject: 'task card size',
      test: (line) => pattern.test(line) && /\bcard\b/i.test(line),
    });
  }

  return patterns;
}

export function checkLimitNumbers(documents, limitValues) {
  const errors = [];
  const patterns = buildLimitPatterns(limitValues);
  for (const doc of documents) {
    const docPath = normalizeRelPath(doc.path);
    // Task cards are dated work records that may quote the limit values they introduce.
    if (/^docs\/task_list\/phase-[^/]*\.md$/.test(docPath)) continue;
    for (const { line, text, insideFence } of linesOutsideFences(doc.content)) {
      if (insideFence) continue;
      if (text.includes(LIMITS_OPT_OUT)) continue;
      const matched = patterns.find((pattern) => pattern.test(text));
      if (matched) {
        errors.push(
          `${docPath}:${line} - Limit value restated (${matched.subject}); link to docs/manifesto/LIMITS.md instead: ${text.trim().slice(0, 160)}`
        );
      }
    }
  }
  return errors;
}

export function checkCoreLineLimit(content, maxLines, relPath = 'AGENTS.md') {
  const text = String(content);
  if (!text) return [];
  const lineCount = text.split(/\r?\n/).length - (text.endsWith('\n') ? 1 : 0);
  if (lineCount <= maxLines) return [];
  return [`${relPath} - Rules core has ${lineCount} lines, above the limit of ${maxLines} lines from LIMITS.md`];
}
