import fs from 'fs';
import path from 'path';
import { SourceCache } from '../core/source-cache';
import { ArchitectureRule, ModuleGraph, RuleViolation } from '../core/types';
import { TypeScriptInvokeExtractor } from './ipc-contract.ts-parser';
import { RustHandlerParser } from './ipc-contract.rust-parser';

const RULE_NAME = 'ipc-contract';

export type IpcUnusedAllowlist =
  | ReadonlySet<string>
  | readonly string[]
  | Readonly<Record<string, string>>;

export interface IpcContractOptions {
  typescriptSources?: Record<string, string>;
  rustHandlerSources?: Record<string, string>;
  unusedCommandAllowlist?: IpcUnusedAllowlist;
}

export const UNUSED_IPC_COMMAND_ALLOWLIST: Readonly<Record<string, string>> = Object.freeze({
  resize:
    'Native window geometry command; the UI resizes through set_layout_variant, which derives layout dimensions.',
  show:
    'Native window restore command; tray handlers call the window API directly from Rust and no TypeScript caller invokes it.',
  set_resizable:
    'Native window resizability command; set_layout_variant applies the resizable flag for each layout variant.',
  debug_get_tables:
    'Debug-only database inspection command guarded by cfg(debug_assertions); retained for developer diagnostics.',
  debug_get_table_rows:
    'Debug-only database inspection command guarded by cfg(debug_assertions); retained for developer diagnostics.',
  debug_update_cell:
    'Debug-only database inspection command guarded by cfg(debug_assertions); retained for developer diagnostics.',
});

const NON_BINDING_TYPE_NAMES: ReadonlySet<string> = new Set([
  'void',
  'null',
  'undefined',
  'never',
  'unknown',
  'any',
  'object',
  'string',
  'number',
  'boolean',
  'bigint',
  'symbol',
  'Array',
  'ReadonlyArray',
  'Record',
  'Partial',
  'Required',
  'Readonly',
  'Pick',
  'Omit',
  'Exclude',
  'Extract',
  'NonNullable',
  'Promise',
  'Map',
  'Set',
  'WeakMap',
  'WeakSet',
  'Date',
  'RegExp',
  'Error',
  'Function',
  'Object',
  'String',
  'Number',
  'Boolean',
  'BigInt',
  'Symbol',
  'Uint8Array',
  'Awaited',
  'ReturnType',
  'Parameters',
  'ConstructorParameters',
  'InstanceType',
]);

function normalizeAllowlist(allowlist: IpcUnusedAllowlist): Set<string> {
  if (Array.isArray(allowlist)) {
    return new Set(allowlist);
  }
  if (allowlist instanceof Set) {
    return new Set(allowlist);
  }
  return new Set(Object.keys(allowlist as Readonly<Record<string, string>>));
}

function reportUnusedRegisteredCommands(
  registered: ReadonlySet<string>,
  invoked: ReadonlySet<string>,
  allowlist: ReadonlySet<string>,
  handlerSourceFile: string,
  violations: RuleViolation[]
): void {
  for (const command of registered) {
    if (invoked.has(command) || allowlist.has(command)) {
      continue;
    }
    violations.push({
      rule: RULE_NAME,
      file: handlerSourceFile || 'src-tauri/src',
      target: command,
      message: `Rust registers Tauri command "${command}", but no TypeScript invoke call uses it and it is not on the intentionally-unused allowlist.`,
    });
  }
}

function reportStaleAllowlistEntries(
  registered: ReadonlySet<string>,
  invoked: ReadonlySet<string>,
  allowlist: ReadonlySet<string>,
  handlerSourceFile: string,
  violations: RuleViolation[]
): void {
  for (const command of allowlist) {
    if (!registered.has(command)) {
      violations.push({
        rule: RULE_NAME,
        file: handlerSourceFile || 'src-tauri/src',
        target: command,
        message: `Unused-command allowlist entry "${command}" is stale: no Rust command with that name is registered in tauri::generate_handler![...]. Remove the allowlist entry.`,
      });
    }
    if (invoked.has(command)) {
      violations.push({
        rule: RULE_NAME,
        file: handlerSourceFile || 'src-tauri/src',
        target: command,
        message: `Unused-command allowlist entry "${command}" is stale: TypeScript now invokes it. Remove the allowlist entry.`,
      });
    }
  }
}

function reportBindingTypeViolations(
  sites: ReturnType<typeof TypeScriptInvokeExtractor.extract>,
  violations: RuleViolation[]
): void {
  for (const site of sites) {
    if (!site.explicitTypeReferences) {
      continue;
    }
    const importedBindings = new Set(site.importedBindingTypes);
    for (const typeName of site.explicitTypeReferences) {
      if (NON_BINDING_TYPE_NAMES.has(typeName) || importedBindings.has(typeName)) {
        continue;
      }
      violations.push({
        rule: RULE_NAME,
        file: site.file,
        line: site.line,
        target: typeName,
        message: `Type "${typeName}" in the invoke<...> type argument on line ${site.line} is not imported from @bindings/... or src/bindings/ in this file. Keep IPC argument and result types on the generated bindings in src/bindings/.`,
      });
    }
  }
}

export class IpcContractAuditor {
  public static audit(input: {
    typescriptSources: Record<string, string>;
    rustHandlerSources: Record<string, string>;
    unusedCommandAllowlist?: IpcUnusedAllowlist;
  }): RuleViolation[] {
    const violations: RuleViolation[] = [];
    const extraction = TypeScriptInvokeExtractor.extractDetailed(input.typescriptSources);
    const invocations = extraction.sites;
    for (const issue of extraction.issues) {
      violations.push({ rule: RULE_NAME, file: issue.file, line: issue.line, message: issue.message });
    }

    const registered = new Set<string>();
    let handlerSourceFile = '';
    let anyHandlerFound = false;

    for (const [file, source] of Object.entries(input.rustHandlerSources)) {
      const parsed = RustHandlerParser.parse(source);
      anyHandlerFound = anyHandlerFound || parsed.found;
      if (parsed.found && !handlerSourceFile) {
        handlerSourceFile = file;
      }
      for (const error of parsed.errors) {
        violations.push({ rule: RULE_NAME, file, message: error });
      }
      for (const command of parsed.commands) {
        registered.add(command);
      }
    }

    if (!anyHandlerFound) {
      violations.push({
        rule: RULE_NAME,
        file: 'src-tauri/src',
        message: 'No tauri::generate_handler![...] command list was found in the Rust sources.',
      });
    }
    if (invocations.length === 0 && extraction.issues.length === 0) {
      violations.push({
        rule: RULE_NAME,
        file: 'src',
        message: 'No Tauri invoke call sites were found in the TypeScript sources.',
      });
    }

    const invoked = new Set<string>();
    for (const site of invocations) {
      if (site.command === null) {
        violations.push({
          rule: RULE_NAME,
          file: site.file,
          line: site.line,
          target: site.rawArgument,
          message: `Could not statically resolve the Tauri command name passed to invoke(${site.rawArgument}) on line ${site.line}. Use a string literal or a constant bound to one.`,
        });
        continue;
      }
      invoked.add(site.command);
      if (!registered.has(site.command)) {
        violations.push({
          rule: RULE_NAME,
          file: site.file,
          line: site.line,
          target: site.command,
          message: `TypeScript invokes Tauri command "${site.command}" on line ${site.line}, but it is not registered in tauri::generate_handler![...].`,
        });
      }
    }

    reportBindingTypeViolations(invocations, violations);

    const allowlist = normalizeAllowlist(input.unusedCommandAllowlist ?? UNUSED_IPC_COMMAND_ALLOWLIST);
    reportUnusedRegisteredCommands(registered, invoked, allowlist, handlerSourceFile, violations);
    reportStaleAllowlistEntries(registered, invoked, allowlist, handlerSourceFile, violations);
    return violations;
  }
}

function collectTypeScriptSources(graph: ModuleGraph): Record<string, string> {
  const sources: Record<string, string> = {};
  for (const [nodeId, node] of graph.nodes) {
    const normalizedId = nodeId.replace(/\\/g, '/');
    if (!/\.(ts|tsx)$/.test(normalizedId) || normalizedId.endsWith('.d.ts')) {
      continue;
    }
    const prefixed = normalizedId.startsWith('src/') ? normalizedId : `src/${normalizedId}`;
    sources[prefixed] = SourceCache.getText(node.absolutePath);
  }
  return sources;
}

function collectRustSources(rootDir: string): Record<string, string> {
  const sources: Record<string, string> = {};
  const projectRoot = path.resolve(__dirname, '../../..');
  const walk = (directory: string): void => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.name.endsWith('.rs')) {
        const relativePath = path.relative(projectRoot, fullPath).replace(/\\/g, '/');
        sources[relativePath] = fs.readFileSync(fullPath, 'utf-8');
      }
    }
  };
  if (fs.existsSync(rootDir)) {
    walk(rootDir);
  }
  return sources;
}

export class IpcContractRule implements ArchitectureRule<IpcContractOptions> {
  public readonly name = RULE_NAME;
  public readonly description =
    'Ensures every TypeScript invoke command is registered in Rust tauri::generate_handler![] and every registered Rust command is used or explicitly allowlisted.';

  public check(graph: ModuleGraph, options?: IpcContractOptions): RuleViolation[] {
    const typescriptSources = options?.typescriptSources ?? collectTypeScriptSources(graph);
    const rustHandlerSources =
      options?.rustHandlerSources ?? collectRustSources(path.resolve(__dirname, '../../../src-tauri/src'));
    return IpcContractAuditor.audit({
      typescriptSources,
      rustHandlerSources,
      unusedCommandAllowlist: options?.unusedCommandAllowlist ?? UNUSED_IPC_COMMAND_ALLOWLIST,
    });
  }
}
