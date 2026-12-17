import path from 'node:path';
import { linesOutsideFences, normalizeRelPath } from './markdown.js';

const posix = path.posix;

function findMermaidBlockEnd(lines) {
  for (let index = 0; index < lines.length; index += 1) {
    const openMatch = lines[index].match(/^\s{0,3}(`{3,}|~{3,})\s*mermaid\b/i);
    if (!openMatch) continue;
    const fence = openMatch[1];
    const closingPattern = new RegExp(`^\\s{0,3}${fence[0]}{${fence.length},}\\s*$`);
    const closingIndex = lines.findIndex((line, nextIndex) => nextIndex > index && closingPattern.test(line));
    return closingIndex;
  }
  return -1;
}

function isLaneHeaderRow(text) {
  const trimmed = text.trim();
  if (!trimmed.startsWith('|')) return false;
  const cells = trimmed
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((cell) => cell.trim());
  return cells.some((cell) => /^lane$/i.test(cell));
}

function isTableSeparatorRow(text) {
  const trimmed = text.trim();
  return /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(trimmed);
}

function hasLaneTable(lines, startIndex) {
  const entries = linesOutsideFences(lines.slice(startIndex).join('\n'));
  for (let index = 0; index < entries.length - 1; index += 1) {
    const entry = entries[index];
    if (entry.insideFence) continue;
    if (!isLaneHeaderRow(entry.text)) continue;
    const next = entries[index + 1];
    if (!next.insideFence && isTableSeparatorRow(next.text)) return true;
  }
  return false;
}

export function checkPhaseDocuments(documents) {
  const errors = [];
  for (const doc of documents) {
    const docPath = normalizeRelPath(doc.path);
    const phaseMatch = posix.basename(docPath).match(/^phase-(\d+)\.md$/);
    if (!phaseMatch) continue;
    const phase = phaseMatch[1];
    const lines = linesOutsideFences(doc.content).filter((entry) => !entry.insideFence);
    const cardPattern = new RegExp(`^###\\s+P${phase}-90\\b`);
    if (!lines.some((entry) => cardPattern.test(entry.text))) {
      errors.push(`${docPath} - Missing closing card heading '### P${phase}-90'`);
    }
    const sectionHeadings = lines.filter((entry) => /^##\s+/.test(entry.text));
    const lastSection = sectionHeadings[sectionHeadings.length - 1];
    if (!lastSection) {
      errors.push(`${docPath} - Missing dependency schema section`);
      continue;
    }
    if (!/dependency schema/i.test(lastSection.text)) {
      errors.push(`${docPath}:${lastSection.line} - Last '##' section is not the dependency schema: '${lastSection.text.trim()}'`);
      continue;
    }
    const sectionLines = String(doc.content).split(/\r?\n/).slice(lastSection.line - 1);
    const mermaidEndIndex = findMermaidBlockEnd(sectionLines);
    if (mermaidEndIndex === -1) {
      errors.push(`${docPath}:${lastSection.line} - Dependency schema section has no mermaid block`);
      continue;
    }
    if (!hasLaneTable(sectionLines, mermaidEndIndex + 1)) {
      errors.push(`${docPath}:${lastSection.line} - Dependency schema section has no lanes table after the mermaid block`);
    }
  }
  return errors;
}
