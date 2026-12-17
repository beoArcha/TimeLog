import { extractMarkdownLinks, linesOutsideFences, normalizeRelPath } from './markdown.js';

const KNOWN_SUFFIXES = [
  '.arch.test.ts',
  '.arch.test',
  '.suite.ts',
  '.suite',
  '.rule.ts',
  '.rule',
  '_test.rs',
  '_test',
  '.test.ts',
  '.test',
  '.tsx',
  '.ts',
  '.rs',
  '.js',
];

const REGISTERED_SPEC_PATTERNS = [
  /^tests\/architecture\/specs\/suites\/[^/]+\.suite\.ts$/,
  /^tests\/architecture\/specs\/[^/]+\.arch\.test\.ts$/,
  /^src-tauri\/tests\/architecture\/[^/]+_test\.rs$/,
];

export function checkRuleFileListing({ agentsContent, claudeContent, ruleFiles, fileExists }) {
  const errors = [];
  const listed = [];
  String(agentsContent)
    .split(/\r?\n/)
    .forEach((line, index) => {
      if (!line.trimStart().startsWith('|')) return;
      for (const { url } of extractMarkdownLinks(line)) {
        if (url.startsWith('.agents/rules/') && url.endsWith('.md')) {
          listed.push({ path: normalizeRelPath(url), line: index + 1 });
        }
      }
    });

  const ruleFileSet = new Set((ruleFiles ?? []).map((file) => normalizeRelPath(file)));
  const listedSet = new Set();
  for (const entry of listed) {
    listedSet.add(entry.path);
    if (!ruleFileSet.has(entry.path) && !(fileExists && fileExists(entry.path))) {
      errors.push(`AGENTS.md:${entry.line} - Rule file listed in AGENTS.md does not exist: ${entry.path}`);
    }
  }
  for (const file of [...ruleFileSet].sort()) {
    if (!listedSet.has(file)) {
      errors.push(`AGENTS.md - Rule file exists but is not listed in the layer table: ${file}`);
    }
  }

  errors.push(...checkClaudeImportSet(agentsContent, claudeContent));

  String(claudeContent ?? '')
    .split(/\r?\n/)
    .forEach((line, index) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      if (!/^@\S+$/.test(trimmed)) {
        errors.push(`CLAUDE.md:${index + 1} - CLAUDE.md must contain only '@' import lines and blank lines`);
        return;
      }
      const target = normalizeRelPath(trimmed.slice(1));
      if (fileExists && !fileExists(target)) {
        errors.push(`CLAUDE.md:${index + 1} - Imported file does not exist: ${target}`);
      }
    });

  return errors;
}

const ALWAYS_LOADED_LAYERS = ['Core', 'Area'];

// CLAUDE.md loads files in every session, so it must import exactly AGENTS.md and the files of the
// always-loaded layers in its layer table; on-demand files stay out to keep the session context small.
function expectedClaudeImports(agentsContent) {
  const expected = new Set(['AGENTS.md']);
  for (const line of String(agentsContent).split(/\r?\n/)) {
    const cells = line.split('|').map((cell) => cell.replace(/\*/g, '').trim());
    if (!ALWAYS_LOADED_LAYERS.includes(cells[1])) continue;
    for (const { url } of extractMarkdownLinks(line)) {
      if (url.startsWith('.agents/rules/')) expected.add(normalizeRelPath(url));
    }
  }
  return expected;
}

export function checkClaudeImportSet(agentsContent, claudeContent) {
  const expected = expectedClaudeImports(agentsContent);
  const imported = new Set(
    String(claudeContent ?? '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.startsWith('@'))
      .map((line) => normalizeRelPath(line.slice(1)))
  );
  const missing = [...expected].filter((file) => !imported.has(file)).sort();
  const extra = [...imported].filter((file) => !expected.has(file)).sort();
  return [
    ...missing.map((file) => `CLAUDE.md - Missing import of an always-loaded file: ${file}`),
    ...extra.map((file) => `CLAUDE.md - Imports a file outside the core and area layers: ${file}`),
  ];
}

function stemCandidates(name) {
  const base = String(name).split(/[\\/]/).pop();
  const candidates = new Set([base]);
  let current = base;
  let changed = true;
  while (changed) {
    changed = false;
    for (const suffix of KNOWN_SUFFIXES) {
      if (current.endsWith(suffix) && current.length > suffix.length) {
        current = current.slice(0, -suffix.length);
        candidates.add(current);
        changed = true;
        break;
      }
    }
  }
  return candidates;
}

function isRegisteredSpecFile(file) {
  const relPath = normalizeRelPath(file);
  return REGISTERED_SPEC_PATTERNS.some((pattern) => pattern.test(relPath));
}

export function resolveEnforcedName(name, archFiles) {
  const wanted = stemCandidates(name);
  return (archFiles ?? []).filter(isRegisteredSpecFile).some((file) => {
    const fileCandidates = stemCandidates(file);
    return [...wanted].some((candidate) => fileCandidates.has(candidate));
  });
}

function extractEnforcedSegments(line) {
  const segments = [];
  const marker = '(enforced:';
  let searchFrom = 0;
  while (searchFrom < line.length) {
    const markerIndex = line.indexOf(marker, searchFrom);
    if (markerIndex === -1) break;
    const contentStart = markerIndex + marker.length;
    const closeIndex = line.indexOf(')', contentStart);
    if (closeIndex === -1) {
      segments.push(line.slice(contentStart));
      break;
    }
    segments.push(line.slice(contentStart, closeIndex));
    searchFrom = closeIndex + 1;
  }
  return segments;
}

function checkEnforcedSegment(segment, context) {
  const { docPath, line, archFiles, eslintExists, errors } = context;
  for (const match of segment.matchAll(/`([^`]+)`/g)) {
    const name = match[1].trim();
    if (!resolveEnforcedName(name, archFiles)) {
      errors.push(`${docPath}:${line} - Enforced marker names a test that does not exist: '${name}'`);
    }
  }
  if (/\bESLint\b/.test(segment) && !eslintExists) {
    errors.push(`${docPath}:${line} - Enforced marker mentions ESLint but eslint.config.js does not exist`);
  }
}

export function checkEnforcedMarkers(documents, archFiles, options = {}) {
  const errors = [];
  const eslintExists =
    options.eslintExists ?? (archFiles ?? []).some((file) => normalizeRelPath(file).endsWith('eslint.config.js'));
  for (const doc of documents) {
    const docPath = normalizeRelPath(doc.path);
    for (const { line, text, insideFence } of linesOutsideFences(doc.content)) {
      if (insideFence) continue;
      for (const segment of extractEnforcedSegments(text)) {
        checkEnforcedSegment(segment, { docPath, line, archFiles, eslintExists, errors });
      }
    }
  }
  return errors;
}
