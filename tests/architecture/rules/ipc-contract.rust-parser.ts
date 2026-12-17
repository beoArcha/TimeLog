interface RustToken {
  kind: 'ident' | 'punct' | 'literal';
  value: string;
  offset: number;
}

function rawStringStart(
  source: string,
  index: number
): { quoteIndex: number; hashes: number } | null {
  let cursor = index;
  if (source[cursor] === 'b' && source[cursor + 1] === 'r') {
    cursor++;
  }
  if (source[cursor] !== 'r') {
    return null;
  }
  cursor++;
  let hashes = 0;
  while (source[cursor] === '#') {
    hashes++;
    cursor++;
  }
  return source[cursor] === '"' ? { quoteIndex: cursor, hashes } : null;
}

function skipQuotedString(source: string, quoteIndex: number): number {
  let cursor = quoteIndex + 1;
  while (cursor < source.length) {
    if (source[cursor] === '\\') {
      cursor += 2;
    } else if (source[cursor] === '"') {
      return cursor + 1;
    } else {
      cursor++;
    }
  }
  return source.length;
}

function skipRawString(source: string, raw: { quoteIndex: number; hashes: number }): number {
  const closing = `"${'#'.repeat(raw.hashes)}`;
  const closingIndex = source.indexOf(closing, raw.quoteIndex + 1);
  return closingIndex === -1 ? source.length : closingIndex + closing.length;
}

function charLiteralEnd(source: string, quoteIndex: number): number {
  let cursor = quoteIndex + 1;
  if (cursor >= source.length) {
    return -1;
  }
  if (source[cursor] === '\\') {
    cursor++;
    if (source[cursor] === 'u' && source[cursor + 1] === '{') {
      cursor += 2;
      while (cursor < source.length && source[cursor] !== '}') {
        cursor++;
      }
      cursor++;
    } else if (source[cursor] === 'x') {
      cursor += 3;
    } else {
      cursor++;
    }
  } else {
    cursor++;
  }
  return source[cursor] === "'" ? cursor : -1;
}

function skipBlockComment(source: string, start: number): number {
  let cursor = start + 2;
  let depth = 1;
  while (cursor < source.length && depth > 0) {
    if (source[cursor] === '/' && source[cursor + 1] === '*') {
      depth++;
      cursor += 2;
    } else if (source[cursor] === '*' && source[cursor + 1] === '/') {
      depth--;
      cursor += 2;
    } else {
      cursor++;
    }
  }
  return cursor;
}

function tokenizeRust(source: string): RustToken[] {
  const tokens: RustToken[] = [];
  let cursor = 0;
  while (cursor < source.length) {
    const character = source[cursor];
    if (/\s/.test(character)) {
      cursor++;
    } else if (character === '/' && source[cursor + 1] === '/') {
      const newline = source.indexOf('\n', cursor + 2);
      cursor = newline === -1 ? source.length : newline + 1;
    } else if (character === '/' && source[cursor + 1] === '*') {
      cursor = skipBlockComment(source, cursor);
    } else if (rawStringStart(source, cursor)) {
      tokens.push({ kind: 'literal', value: '', offset: cursor });
      cursor = skipRawString(source, rawStringStart(source, cursor)!);
    } else if (character === '"' || ((character === 'b' || character === 'c') && source[cursor + 1] === '"')) {
      const quoteIndex = character === '"' ? cursor : cursor + 1;
      tokens.push({ kind: 'literal', value: '', offset: cursor });
      cursor = skipQuotedString(source, quoteIndex);
    } else if (character === "'") {
      const end = charLiteralEnd(source, cursor);
      if (end !== -1) {
        tokens.push({ kind: 'literal', value: '', offset: cursor });
      }
      cursor = end === -1 ? cursor + 1 : end + 1;
    } else if (/[A-Za-z_]/.test(character)) {
      const start = cursor;
      while (cursor < source.length && /[A-Za-z0-9_]/.test(source[cursor])) {
        cursor++;
      }
      tokens.push({ kind: 'ident', value: source.slice(start, cursor), offset: start });
    } else if (/[0-9]/.test(character)) {
      const start = cursor;
      while (cursor < source.length && /[A-Za-z0-9_.]/.test(source[cursor])) {
        cursor++;
      }
      tokens.push({ kind: 'literal', value: source.slice(start, cursor), offset: start });
    } else if (character === ':' && source[cursor + 1] === ':') {
      tokens.push({ kind: 'punct', value: '::', offset: cursor });
      cursor += 2;
    } else {
      tokens.push({ kind: 'punct', value: character, offset: cursor });
      cursor++;
    }
  }
  return tokens;
}

function lineNumberAt(source: string, offset: number): number {
  let line = 1;
  for (let index = 0; index < offset && index < source.length; index++) {
    if (source[index] === '\n') {
      line++;
    }
  }
  return line;
}

export interface RustHandlerParseResult {
  found: boolean;
  commands: string[];
  errors: string[];
}

function findClosingToken(
  tokens: readonly RustToken[],
  openIndex: number,
  open: string,
  close: string
): number {
  let depth = 0;
  for (let index = openIndex; index < tokens.length; index++) {
    if (tokens[index].value === open) {
      depth++;
    } else if (tokens[index].value === close) {
      depth--;
      if (depth === 0) {
        return index;
      }
    }
  }
  return -1;
}

function skipAttributeAt(tokens: readonly RustToken[], index: number): number | null {
  if (tokens[index]?.value !== '#') {
    return null;
  }
  let cursor = index + 1;
  if (tokens[cursor]?.value === '!') {
    cursor++;
  }
  if (tokens[cursor]?.value !== '[') {
    return null;
  }
  const close = findClosingToken(tokens, cursor, '[', ']');
  return close === -1 ? null : close + 1;
}

function stripLeadingAttributes(tokens: readonly RustToken[]): RustToken[] {
  let cursor = 0;
  while (true) {
    const next = skipAttributeAt(tokens, cursor);
    if (next === null) {
      return tokens.slice(cursor);
    }
    cursor = next;
  }
}

function flushHandlerEntry(
  entryTokens: RustToken[],
  source: string,
  commands: string[],
  errors: string[],
  blockSeen: Set<string>
): void {
  const stripped = stripLeadingAttributes(entryTokens);
  if (stripped.length === 0) {
    return;
  }
  const isPath =
    stripped.length % 2 === 1 &&
    stripped.every((token, index) => (index % 2 === 0 ? token.kind === 'ident' : token.value === '::'));
  if (!isPath) {
    const rawEntry = stripped.map((token) => token.value).join('');
    const line = lineNumberAt(source, stripped[0].offset);
    errors.push(`Unsupported tauri::generate_handler! entry "${rawEntry}" on line ${line}.`);
    return;
  }
  const command = stripped[stripped.length - 1].value;
  if (blockSeen.has(command)) {
    const line = lineNumberAt(source, stripped[0].offset);
    errors.push(
      `Tauri command "${command}" is registered more than once in tauri::generate_handler![...] on line ${line}.`
    );
    return;
  }
  blockSeen.add(command);
  commands.push(command);
}

interface HandlerBlockResult {
  commands: string[];
  errors: string[];
  closingIndex: number;
}

function parseHandlerBlock(
  tokens: readonly RustToken[],
  startIndex: number,
  source: string
): HandlerBlockResult {
  const commands: string[] = [];
  const errors: string[] = [];
  const blockSeen = new Set<string>();
  let depth = 1;
  let entryTokens: RustToken[] = [];
  let cursor = startIndex + 3;
  while (cursor < tokens.length && depth > 0) {
    const current = tokens[cursor];
    if (current.value === '[' || current.value === '(' || current.value === '{') {
      depth++;
      entryTokens.push(current);
    } else if (current.value === ']' || current.value === ')' || current.value === '}') {
      depth--;
      if (depth === 0) {
        flushHandlerEntry(entryTokens, source, commands, errors, blockSeen);
        break;
      }
      entryTokens.push(current);
    } else if (current.value === ',' && depth === 1) {
      flushHandlerEntry(entryTokens, source, commands, errors, blockSeen);
      entryTokens = [];
    } else {
      entryTokens.push(current);
    }
    cursor++;
  }
  if (depth !== 0) {
    errors.push('Unclosed tauri::generate_handler![...] command list.');
  }
  return { commands, errors, closingIndex: cursor };
}

function isCfgTestAttribute(tokens: readonly RustToken[], attributeStart: number): boolean {
  const open = attributeStart + 1;
  if (tokens[open]?.value !== '[') {
    return false;
  }
  const close = findClosingToken(tokens, open, '[', ']');
  if (close === -1) {
    return false;
  }
  const inner = tokens.slice(open + 1, close).map((token) => token.value);
  return inner.length === 4 && inner[0] === 'cfg' && inner[1] === '(' && inner[2] === 'test' && inner[3] === ')';
}

function skipVisibility(tokens: readonly RustToken[], startIndex: number): number {
  let cursor = startIndex;
  if (tokens[cursor]?.value === 'pub') {
    cursor++;
    if (tokens[cursor]?.value === '(') {
      const close = findClosingToken(tokens, cursor, '(', ')');
      cursor = close === -1 ? cursor + 1 : close + 1;
    }
  }
  if (tokens[cursor]?.value === 'unsafe') {
    cursor++;
  }
  return cursor;
}

function skipCfgTestModule(tokens: readonly RustToken[], startIndex: number): number {
  if (tokens[startIndex]?.value !== '#') {
    return -1;
  }
  let cursor = startIndex;
  let hasCfgTest = false;
  while (cursor < tokens.length && tokens[cursor]?.value === '#') {
    if (isCfgTestAttribute(tokens, cursor)) {
      hasCfgTest = true;
    }
    const next = skipAttributeAt(tokens, cursor);
    if (next === null) {
      return -1;
    }
    cursor = next;
  }
  if (!hasCfgTest) {
    return -1;
  }
  cursor = skipVisibility(tokens, cursor);
  if (tokens[cursor]?.value !== 'mod') {
    return -1;
  }
  cursor++;
  while (cursor < tokens.length && tokens[cursor].value !== '{' && tokens[cursor].value !== ';') {
    cursor++;
  }
  if (tokens[cursor]?.value === ';') {
    return cursor;
  }
  if (tokens[cursor]?.value !== '{') {
    return -1;
  }
  const close = findClosingToken(tokens, cursor, '{', '}');
  return close === -1 ? -1 : close;
}

export class RustHandlerParser {
  public static parse(source: string): RustHandlerParseResult {
    const tokens = tokenizeRust(source);
    const commands: string[] = [];
    const unionSeen = new Set<string>();
    const errors: string[] = [];
    let found = false;

    for (let index = 0; index < tokens.length; index++) {
      const skipped = skipCfgTestModule(tokens, index);
      if (skipped !== -1) {
        index = skipped;
        continue;
      }
      const token = tokens[index];
      const isHandler =
        token.kind === 'ident' &&
        token.value === 'generate_handler' &&
        tokens[index + 1]?.value === '!' &&
        tokens[index + 2]?.value === '[';
      if (!isHandler) {
        continue;
      }
      found = true;
      const block = parseHandlerBlock(tokens, index, source);
      errors.push(...block.errors);
      for (const command of block.commands) {
        if (unionSeen.has(command)) {
          continue;
        }
        unionSeen.add(command);
        commands.push(command);
      }
      index = block.closingIndex;
    }
    return { found, commands, errors };
  }
}
