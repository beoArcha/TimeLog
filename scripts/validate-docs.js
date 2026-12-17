import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkCoreLineLimit,
  checkEnforcedMarkers,
  checkLimitNumbers,
  checkPhaseDocuments,
  checkRuleFileListing,
  validateInternalLinks,
} from './docs-contract.js';
import { readLimits } from '../tests/shared/limits.ts';

export const PROJECT_ROOT = path.resolve(import.meta.dirname, '..');
export const WIKI_DIR = path.resolve(PROJECT_ROOT, 'docs/wiki');
export const MANIFESTO_DIR = path.resolve(PROJECT_ROOT, 'docs/manifesto');
export const ROOT_README = path.resolve(PROJECT_ROOT, 'README.md');

export const LOCALES = ['en', 'pl', 'de', 'es', 'fr', 'pt-br'];
export const EXPECTED_FILES = [
  'README.md',
  'getting-started.md',
  'timer.md',
  'cli.md',
  'interface.md',
  'faq.md',
  'advanced-cli.md',
  'architecture.md',
  'automation.md',
  'developer-build.md',
  '_sidebar.md',
];

export const CANONICAL_RELEASE_ARTIFACTS = new Set([
  'oXyFlow_TimeLog-Setup-x64.exe',
  'oXyFlow_TimeLog-Standalone-x64.exe',
  'oXyFlow_TimeLog-Universal.dmg',
  'oXyFlow_TimeLog-x86_64.AppImage',
  'timelog_amd64.deb',
  'timelog.x86_64.rpm',
]);

export const EMOJI_HEADING_REGEX = /^#{1,6}\s+[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;

/**
 * Resolves and validates an internal markdown link.
 *
 * Link resolution & anchor behavior:
 * 1. Markdown anchors (`#heading-id`) are stripped before checking target existence.
 *    - In-page anchors (`#heading`) link to sections within the current document and validate as true.
 *    - Cross-file anchors (`path/to/doc.md#heading`) validate that the target file (`path/to/doc.md`) exists.
 *      Individual section heading slugs inside the target document are not parsed as anchor slugification
 *      varies across markdown engines (Docsify vs GitHub vs VS Code).
 * 2. Root-relative wiki links (starting with `/` in wiki documents) resolve strictly relative to WIKI_DIR:
 *    `path.resolve(WIKI_DIR, cleanUrl.replace(/^\/+/, ''))`.
 * 3. All other relative links resolve STRICTLY relative to the containing markdown file:
 *    `path.resolve(path.dirname(filePath), cleanUrl)`.
 *
 * Strict validation guarantee:
 * - NO loose fallbacks searching source files by basename.
 * - NO blind stripping of `../` prefixes.
 * - Path traversal with `../` must resolve to real, existing files or directories.
 *
 * @param {string} filePath - Absolute path of the markdown file containing the link
 * @param {string} rawUrl - Target URL/path found in the markdown link
 * @param {boolean | { isWiki?: boolean, wikiDir?: string }} [options=false] - Validation options
 * @returns {boolean} True if the link resolves to an existing file or directory, false otherwise
 */
export function resolveInternalLink(filePath, rawUrl, options = false) {
  const isWiki = typeof options === 'boolean' ? options : Boolean(options?.isWiki);
  const wikiDir = typeof options === 'object' && options?.wikiDir ? options.wikiDir : WIKI_DIR;

  // Strip anchor fragments (e.g., #commands, #quick-start)
  const cleanUrl = rawUrl.split('#')[0].trim();
  if (!cleanUrl) {
    // Pure fragment link to an anchor on the same page
    return true;
  }

  // Root-relative wiki links (e.g., /en/getting-started.md)
  if (isWiki && cleanUrl.startsWith('/')) {
    const wikiTarget = path.resolve(wikiDir, cleanUrl.replace(/^\/+/, ''));
    return fs.existsSync(wikiTarget);
  }

  // Strictly relative to the source markdown file's containing directory
  const directTarget = path.resolve(path.dirname(filePath), cleanUrl);
  return fs.existsSync(directTarget);
}

// Validate branding, naming conventions, and release artifacts
export function scanContent(filePath, relPath, options = {}, errors = []) {
  const isNamingSpec = relPath.endsWith('NAMING.md');
  const isWiki = options.isWiki ?? false;
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');

  lines.forEach((line, idx) => {
    const lineNum = idx + 1;

    // Check for obsolete database identifier
    if (line.includes('timelog.db')) {
      errors.push(`${relPath}:${lineNum} - Contains obsolete database identifier 'timelog.db' (must be 'oxytime.db')`);
    }

    // Check for obsolete configuration file
    if (!isNamingSpec && line.includes('dev.config.json')) {
      errors.push(`${relPath}:${lineNum} - Contains obsolete config filename 'dev.config.json' (must be 'app.config.json')`);
    }

    // Check for obsolete app identifier
    if (!isNamingSpec && line.includes('com.oxytime.oxyflow')) {
      errors.push(`${relPath}:${lineNum} - Contains obsolete Tauri identifier 'com.oxytime.oxyflow' (must be 'com.oxyflow.timelog')`);
    }

    // Check for obsolete crate names
    if (!isNamingSpec && (line.includes('oxy_flow') || line.includes('oxy-flow'))) {
      errors.push(`${relPath}:${lineNum} - Contains obsolete crate name 'oxy_flow' / 'oxy-flow' (must be 'oxyflow_timelog' / 'oxyflow-timelog')`);
    }

    // Check for incorrectly cased group name
    if (!isNamingSpec && line.includes('OxyFlow')) {
      errors.push(`${relPath}:${lineNum} - Contains incorrectly cased 'OxyFlow' (must be 'oXyFlow')`);
    }

    // Check for inverted product name
    if (!isNamingSpec && line.includes('LogTime')) {
      errors.push(`${relPath}:${lineNum} - Contains obsolete/inverted product name 'LogTime' (must be 'TimeLog')`);
    }

    // Check for non-existent 'oxy list'
    if (/\boxy list\b/.test(line) && !line.includes('oxy project ls') && !line.includes('oxy task ls')) {
      errors.push(`${relPath}:${lineNum} - Contains invalid CLI command 'oxy list'`);
    }

    // Check for decorative emojis in headings (enforced strictly on wiki)
    if (isWiki && EMOJI_HEADING_REGEX.test(line.trim())) {
      errors.push(`${relPath}:${lineNum} - Heading contains decorative emoji: "${line.trim()}"`);
    }

    // Check release artifact names in links or package references
    const releaseLinkMatch = line.match(/\/download\/([^)\s]+)/);
    if (releaseLinkMatch) {
      const artifactName = releaseLinkMatch[1];
      if (!CANONICAL_RELEASE_ARTIFACTS.has(artifactName)) {
        errors.push(`${relPath}:${lineNum} - Download link refers to non-canonical release asset: '${artifactName}'`);
      }
    }

    // Check standalone versioned artifact pattern
    if (/oXyFlow_TimeLog-Standalone-x64-v/i.test(line)) {
      errors.push(`${relPath}:${lineNum} - References versioned standalone executable instead of canonical 'oXyFlow_TimeLog-Standalone-x64.exe'`);
    }
  });

  // Check internal markdown links across ALL documents
  const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g;
  let match;
  while ((match = linkRegex.exec(content)) !== null) {
    const url = match[2].trim();
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('mailto:') || url.startsWith('#')) {
      continue;
    }

    if (!resolveInternalLink(filePath, url, { isWiki, wikiDir: options.wikiDir })) {
      errors.push(`${relPath} - Broken internal link to: ${url}`);
    }
  }

  return errors;
}

function toPosixRel(absPath) {
  return path.relative(PROJECT_ROOT, absPath).split(path.sep).join('/');
}

function walkRelFiles(dir) {
  const absDir = path.join(PROJECT_ROOT, dir);
  if (!fs.existsSync(absDir)) return [];
  const results = [];
  const stack = [absDir];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        stack.push(path.join(current, entry.name));
      } else if (entry.isFile()) {
        results.push(toPosixRel(path.join(current, entry.name)));
      }
    }
  }
  return results.sort();
}

function readDocument(relPath) {
  return { path: relPath, content: fs.readFileSync(path.join(PROJECT_ROOT, relPath), 'utf-8') };
}

function validateDocumentationContract(errors) {
  const fileExists = (relPath) => fs.existsSync(path.join(PROJECT_ROOT, relPath));

  const ruleFiles = walkRelFiles('.agents/rules').filter((file) => file.endsWith('.md'));
  const taskListFiles = walkRelFiles('docs/task_list').filter((file) => file.endsWith('.md'));
  const reviewFiles = walkRelFiles('docs/reviews').filter((file) => file.endsWith('.md'));
  const manifestoFiles = walkRelFiles('docs/manifesto').filter((file) => file.endsWith('.md'));

  const contractPaths = [];
  for (const relPath of ['AGENTS.md', 'CLAUDE.md']) {
    if (fileExists(relPath)) contractPaths.push(relPath);
  }
  contractPaths.push(...ruleFiles, ...taskListFiles, ...reviewFiles);
  if (fileExists('README.md')) contractPaths.push('README.md');
  contractPaths.push(...manifestoFiles.filter(fileExists));

  const contractDocs = contractPaths.map(readDocument);
  const anchorPaths = [...new Set([...contractPaths, 'README.md', ...manifestoFiles].filter(fileExists))];
  const anchorDocuments = anchorPaths.map(readDocument);

  errors.push(...validateInternalLinks(contractDocs, { exists: fileExists, anchorDocuments }));

  const agentsDoc = contractDocs.find((doc) => doc.path === 'AGENTS.md');
  const claudeDoc = contractDocs.find((doc) => doc.path === 'CLAUDE.md');
  if (agentsDoc) {
    errors.push(
      ...checkRuleFileListing({
        agentsContent: agentsDoc.content,
        claudeContent: claudeDoc?.content ?? '',
        ruleFiles,
        fileExists,
      })
    );
  }

  const archFiles = [
    ...walkRelFiles('tests/architecture/specs/suites').filter((file) => file.endsWith('.suite.ts')),
    ...walkRelFiles('tests/architecture/specs').filter((file) => file.endsWith('.arch.test.ts')),
    ...walkRelFiles('src-tauri/tests/architecture').filter((file) => file.endsWith('_test.rs')),
  ];
  const enforcedDocs = contractDocs.filter(
    (doc) => doc.path === 'AGENTS.md' || doc.path.startsWith('.agents/rules/')
  );
  errors.push(
    ...checkEnforcedMarkers(enforcedDocs, archFiles, { eslintExists: fileExists('eslint.config.js') })
  );

  const phaseDocs = contractDocs.filter((doc) => /^docs\/task_list\/phase-\d+\.md$/.test(doc.path));
  errors.push(...checkPhaseDocuments(phaseDocs));

  let limits;
  try {
    limits = readLimits();
  } catch (error) {
    errors.push(`Failed to read limits from docs/manifesto/LIMITS.md: ${error.message}`);
    return;
  }

  const limitDocs = [
    ...(agentsDoc ? [agentsDoc] : []),
    ...contractDocs.filter((doc) => doc.path.startsWith('.agents/rules/')),
    ...contractDocs.filter((doc) => doc.path === 'docs/task_list/README.md'),
    ...anchorDocuments.filter(
      (doc) => doc.path.startsWith('docs/manifesto/') && doc.path !== 'docs/manifesto/LIMITS.md'
    ),
  ];
  errors.push(...checkLimitNumbers(limitDocs, limits.values));

  if (agentsDoc) {
    errors.push(...checkCoreLineLimit(agentsDoc.content, limits.require('rules.core.max-lines')));
  }
}

export function runValidation() {
  const errors = [];

  console.log('--- Validating oXyFlow Documentation Parity, Integrity & Rebranding Scope ---\n');

  // 1. Verify wiki directory and file parity across locales
  for (const locale of LOCALES) {
    const dir = path.join(WIKI_DIR, locale);
    if (!fs.existsSync(dir)) {
      errors.push(`Missing locale directory: ${locale}`);
      continue;
    }

    const files = fs.readdirSync(dir).sort();
    const missing = EXPECTED_FILES.filter((f) => !files.includes(f));
    const extra = files.filter((f) => !EXPECTED_FILES.includes(f));

    if (missing.length > 0) {
      errors.push(`[${locale}] Missing files: ${missing.join(', ')}`);
    }
    if (extra.length > 0) {
      errors.push(`[${locale}] Unexpected files: ${extra.join(', ')}`);
    }
  }

  // 2. Scan root README.md
  if (fs.existsSync(ROOT_README)) {
    scanContent(ROOT_README, 'README.md', { isWiki: false }, errors);
  } else {
    errors.push('Missing root README.md');
  }

  // 3. Scan all markdown files in docs/manifesto/
  if (fs.existsSync(MANIFESTO_DIR)) {
    const manifestoFiles = fs.readdirSync(MANIFESTO_DIR).filter((f) => f.endsWith('.md'));
    for (const file of manifestoFiles) {
      scanContent(path.join(MANIFESTO_DIR, file), `docs/manifesto/${file}`, { isWiki: false }, errors);
    }
  } else {
    errors.push('Missing docs/manifesto directory');
  }

  // 4. Scan all wiki locale files
  for (const locale of LOCALES) {
    const dir = path.join(WIKI_DIR, locale);
    if (!fs.existsSync(dir)) continue;

    for (const file of EXPECTED_FILES) {
      const fullPath = path.join(dir, file);
      if (fs.existsSync(fullPath)) {
        scanContent(fullPath, `docs/wiki/${locale}/${file}`, { isWiki: true }, errors);
      }
    }
  }

  // 5. Scan root wiki files if present
  if (fs.existsSync(path.join(WIKI_DIR, 'README.md'))) {
    scanContent(path.join(WIKI_DIR, 'README.md'), 'docs/wiki/README.md', { isWiki: true }, errors);
  }

  // 6. Documentation contract: links, rule listing, enforced markers, phase
  //    structure, limit numbers and rules core size.
  validateDocumentationContract(errors);

  if (errors.length > 0) {
    console.error(`\x1b[31mValidation failed with ${errors.length} error(s):\x1b[0m\n`);
    for (const err of errors) {
      console.error(` - ${err}`);
    }
    process.exit(1);
  } else {
    console.log(`\x1b[32mSuccess! Full rebranding scope verified: root README.md, docs/manifesto/**, and all ${LOCALES.length * EXPECTED_FILES.length} wiki files are 100% compliant with canonical naming, valid release artifacts, and zero broken links.\x1b[0m`);
  }
}

const currentFile = import.meta.filename ?? fileURLToPath(import.meta.url);
const isDirectExecution =
  Boolean(import.meta.main) ||
  (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(currentFile));

if (isDirectExecution) {
  runValidation();
}
