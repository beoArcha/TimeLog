import path from 'node:path';

const posix = path.posix;

const FENCE_PATTERN = /^\s{0,3}(```+|~~~+)/;
const ATX_HEADING_PATTERN = /^(\s{0,3})(#{1,6})\s+(.*?)\s*#*\s*$/;
const CODE_SPAN_PATTERN = /(`+)([\s\S]*?)\1/g;
const CODE_PLACEHOLDER_PATTERN = /\u0000(\d+)\u0000/g;

export function linesOutsideFences(content) {
  const result = [];
  let fenceChar = null;
  let fenceLength = 0;
  const lines = String(content).split(/\r?\n/);
  lines.forEach((text, index) => {
    const fenceMatch = text.match(FENCE_PATTERN);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!fenceChar) {
        fenceChar = marker[0];
        fenceLength = marker.length;
        result.push({ line: index + 1, text: '', insideFence: true });
        return;
      }
      if (marker[0] === fenceChar && marker.length >= fenceLength) {
        fenceChar = null;
        fenceLength = 0;
        result.push({ line: index + 1, text: '', insideFence: true });
        return;
      }
    }
    result.push({ line: index + 1, text, insideFence: Boolean(fenceChar) });
  });
  return result;
}

export function cleanHeadingText(text) {
  const codeSpans = [];
  const withPlaceholders = String(text).replace(CODE_SPAN_PATTERN, (_match, _ticks, inner) => {
    const index = codeSpans.push(inner) - 1;
    return `\u0000${index}\u0000`;
  });
  const cleaned = withPlaceholders
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/[*~]/g, '');
  return cleaned.replace(CODE_PLACEHOLDER_PATTERN, (_match, index) => codeSpans[Number(index)]);
}

export function githubSlug(heading) {
  return cleanHeadingText(heading)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}_\- ]/gu, '')
    .trim()
    .replace(/ /g, '-');
}

export function collectAnchors(content) {
  const anchors = new Set();
  const counts = new Map();
  const addAnchor = (slug) => {
    if (!slug) return;
    const seen = counts.get(slug) ?? 0;
    counts.set(slug, seen + 1);
    anchors.add(seen === 0 ? slug : `${slug}-${seen}`);
  };
  for (const { text, insideFence } of linesOutsideFences(content)) {
    if (insideFence) continue;
    const headingMatch = text.match(ATX_HEADING_PATTERN);
    if (headingMatch) {
      addAnchor(githubSlug(headingMatch[3]));
    }
    for (const anchorMatch of text.matchAll(/<a\s[^>]*(?:id|name)\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
      anchors.add(anchorMatch[1]);
    }
    for (const idMatch of text.matchAll(/\sid\s*=\s*["']([^"']+)["']/gi)) {
      anchors.add(idMatch[1]);
    }
  }
  return anchors;
}

function stripInlineCodeSpans(line) {
  return line.replace(/(`+)[\s\S]*?\1/g, '');
}

export function extractMarkdownLinks(content) {
  const links = [];
  const inlinePattern = /!?\[[^\]]*\]\(\s*(<[^>]+>|[^\s)]+)(?:\s+["'][^)]*["'])?\s*\)/g;
  const referencePattern = /^\s{0,3}\[([^\]]+)\]:\s*(<[^>]+>|\S+)/;
  for (const { line, insideFence, text: rawText } of linesOutsideFences(content)) {
    if (insideFence) continue;
    const text = stripInlineCodeSpans(rawText);
    for (const match of text.matchAll(inlinePattern)) {
      links.push({ line, url: match[1].trim().replace(/^<|>$/g, '') });
    }
    const referenceMatch = text.match(referencePattern);
    if (referenceMatch) {
      links.push({ line, url: referenceMatch[2].trim().replace(/^<|>$/g, '') });
    }
  }
  return links;
}

export function normalizeRelPath(relPath) {
  const normalized = posix.normalize(String(relPath).replace(/\\/g, '/'));
  return normalized.startsWith('./') ? normalized.slice(2) : normalized;
}

function resolveLinkPath(docPath, urlPath) {
  if (urlPath.startsWith('/')) {
    return normalizeRelPath(urlPath.replace(/^\/+/, ''));
  }
  const dir = posix.dirname(normalizeRelPath(docPath));
  return normalizeRelPath(dir === '.' ? urlPath : posix.join(dir, urlPath));
}

function decodePart(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function validateInternalLinks(documents, options = {}) {
  const errors = [];
  const exists = options.exists ?? (() => false);
  const anchorDocuments = options.anchorDocuments ?? documents;
  const anchorMap = new Map();
  for (const doc of anchorDocuments) {
    anchorMap.set(normalizeRelPath(doc.path), collectAnchors(doc.content));
  }

  for (const doc of documents) {
    const docPath = normalizeRelPath(doc.path);
    for (const { line, url } of extractMarkdownLinks(doc.content)) {
      if (/^(https?:)?\/\//i.test(url) || /^(mailto|tel|data|javascript):/i.test(url)) {
        continue;
      }
      const withoutQuery = url.split('?')[0];
      const hashIndex = withoutQuery.indexOf('#');
      const rawPath = hashIndex === -1 ? withoutQuery : withoutQuery.slice(0, hashIndex);
      const fragment = hashIndex === -1 ? '' : decodePart(withoutQuery.slice(hashIndex + 1));
      const urlPath = decodePart(rawPath);

      if (!urlPath) {
        if (fragment && !anchorMap.get(docPath)?.has(fragment)) {
          errors.push(`${docPath}:${line} - Broken anchor '#${fragment}' in same document`);
        }
        continue;
      }

      const resolved = resolveLinkPath(docPath, urlPath);
      const candidates = [resolved, `${resolved}.md`, `${resolved}/README.md`];
      const existing = candidates.find((candidate) => exists(candidate));
      if (!existing) {
        errors.push(`${docPath}:${line} - Broken internal link to: ${url}`);
        continue;
      }

      if (!fragment) continue;
      const targetDoc = [existing, resolved, `${resolved}.md`, `${resolved}/README.md`].find((candidate) =>
        anchorMap.has(normalizeRelPath(candidate))
      );
      if (!targetDoc) continue;
      const anchors = anchorMap.get(normalizeRelPath(targetDoc));
      if (!anchors?.has(fragment)) {
        errors.push(`${docPath}:${line} - Broken anchor '#${fragment}' in link to: ${url}`);
      }
    }
  }
  return errors;
}
