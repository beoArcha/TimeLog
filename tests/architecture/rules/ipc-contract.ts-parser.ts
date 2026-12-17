import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { parseSource } from '../core/source-cache';

const TAURI_CORE_MODULE = '@tauri-apps/api/core';

export interface TsInvokeSite {
  file: string; line: number; command: string | null; rawArgument: string;
  explicitTypeReferences: string[] | null; importedBindingTypes: string[];
}
export interface TsParserIssue { file: string; line: number; message: string; }
export interface TsInvokeExtractionResult { sites: TsInvokeSite[]; issues: TsParserIssue[]; }

interface PathAliasRule { prefix: string; suffix: string; wildcard: boolean; targets: string[]; }
interface RawTsconfig { compilerOptions?: { paths?: Record<string, string[]> }; }
type BindingMap = Map<string, ts.Expression | null>;

let pathAliasCache: PathAliasRule[] | null = null;

function compileAliasRule(pattern: string, targets: readonly string[]): PathAliasRule | null {
  const firstStar = pattern.indexOf('*');
  if (firstStar === -1) {
    return { prefix: pattern, suffix: '', wildcard: false, targets: [...targets] };
  }
  if (pattern.indexOf('*', firstStar + 1) !== -1) {
    return null;
  }
  return {
    prefix: pattern.slice(0, firstStar), suffix: pattern.slice(firstStar + 1),
    wildcard: true, targets: [...targets],
  };
}

function buildPathAliasRules(paths: Record<string, string[]>): PathAliasRule[] {
  const rules: PathAliasRule[] = [];
  for (const [pattern, targets] of Object.entries(paths)) {
    const rule = compileAliasRule(pattern, targets);
    if (rule) {
      rules.push(rule);
    }
  }
  return rules.sort((left, right) => right.prefix.length - left.prefix.length);
}

function loadPathAliasRules(): PathAliasRule[] {
  if (pathAliasCache) {
    return pathAliasCache;
  }
  pathAliasCache = [];
  const tsconfigPath = path.resolve(__dirname, '../../../tsconfig.json');
  if (!fs.existsSync(tsconfigPath)) {
    return pathAliasCache;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(tsconfigPath, 'utf-8')) as RawTsconfig;
    pathAliasCache = buildPathAliasRules(raw.compilerOptions?.paths ?? {});
  } catch {
    // A malformed or unreadable tsconfig leaves only relative imports resolvable.
  }
  return pathAliasCache;
}

function normalizeSources(sources: Record<string, string>): Map<string, string> {
  const normalized = new Map<string, string>();
  for (const [filePath, content] of Object.entries(sources)) {
    normalized.set(filePath.replace(/\\/g, '/').replace(/^\.\//, ''), content);
  }
  return normalized;
}

function findSourceCandidate(base: string, sources: Map<string, string>): string | null {
  const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}.d.ts`, `${base}/index.ts`, `${base}/index.tsx`];
  return candidates.find((candidate) => sources.has(candidate)) ?? null;
}

function resolveRelativeModule(fromFile: string, specifier: string, sources: Map<string, string>): string | null {
  if (!specifier.startsWith('.')) {
    return null;
  }
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), specifier));
  return findSourceCandidate(base, sources);
}

function matchAliasWildcard(rule: PathAliasRule, specifier: string): string | null {
  if (!specifier.startsWith(rule.prefix) || !specifier.endsWith(rule.suffix)) {
    return null;
  }
  if (!rule.wildcard) {
    return specifier === rule.prefix ? '' : null;
  }
  return specifier.slice(rule.prefix.length, specifier.length - rule.suffix.length);
}

function resolveAliasTarget(
  target: string, wildcardValue: string, rule: PathAliasRule, sources: Map<string, string>
): string | null {
  const expanded = rule.wildcard ? target.replace('*', wildcardValue) : target;
  return findSourceCandidate(path.posix.normalize(expanded), sources);
}

function resolvePathAliasModule(
  specifier: string, sources: Map<string, string>, aliases: readonly PathAliasRule[]
): string | null {
  for (const rule of aliases) {
    const wildcardValue = matchAliasWildcard(rule, specifier);
    if (wildcardValue === null) {
      continue;
    }
    for (const target of rule.targets) {
      const resolved = resolveAliasTarget(target, wildcardValue, rule, sources);
      if (resolved) {
        return resolved;
      }
    }
    return null;
  }
  return null;
}

function resolveModuleSpecifier(
  fromFile: string, specifier: string, sources: Map<string, string>, aliases: readonly PathAliasRule[]
): string | null {
  return specifier.startsWith('.')
    ? resolveRelativeModule(fromFile, specifier, sources)
    : resolvePathAliasModule(specifier, sources, aliases);
}

function unwrapExpression(expression: ts.Expression): ts.Expression {
  let current = expression;
  while (
    ts.isParenthesizedExpression(current) || ts.isAsExpression(current) ||
    ts.isSatisfiesExpression(current) || ts.isTypeAssertionExpression(current) ||
    ts.isNonNullExpression(current)
  ) {
    current = current.expression;
  }
  return current;
}

function propertyNameText(name: ts.PropertyName): string | null {
  return ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name) ? name.text : null;
}

function findObjectProperty(objectLiteral: ts.ObjectLiteralExpression, propertyName: string): ts.Expression | null {
  for (const property of objectLiteral.properties) {
    if (ts.isPropertyAssignment(property) && propertyNameText(property.name) === propertyName) {
      return property.initializer;
    }
    if (ts.isShorthandPropertyAssignment(property) && property.name.text === propertyName) {
      return property.name;
    }
  }
  return null;
}

interface ModuleImportBinding { targetPath: string; importedName: string; }
interface ModuleInfo {
  filePath: string; sourceFile: ts.SourceFile; invokeLocals: Set<string>; namespaceLocals: Set<string>;
  moduleImports: Map<string, ModuleImportBinding>; exportedExpressions: Map<string, ts.Expression>;
  topLevelBindings: BindingMap; topLevelConsts: Map<string, ts.Expression>;
  bindingTypeImports: Set<string>; issues: TsParserIssue[];
}

function isConstDeclarationList(list: ts.VariableDeclarationList): boolean {
  return (list.flags & ts.NodeFlags.Const) !== 0;
}

function getBindingNames(name: ts.BindingName, names: string[] = []): string[] {
  if (ts.isIdentifier(name)) {
    names.push(name.text);
    return names;
  }
  for (const element of name.elements) {
    if (ts.isBindingElement(element)) {
      getBindingNames(element.name, names);
    }
  }
  return names;
}

function declareBindingNames(name: ts.BindingName, bindings: BindingMap, value: ts.Expression | null): void {
  for (const text of getBindingNames(name)) {
    bindings.set(text, value);
  }
}

function isBindingsImport(specifier: string, targetPath: string | null): boolean {
  return specifier.startsWith('@bindings/') || specifier.startsWith('src/bindings/') ||
    (targetPath?.startsWith('src/bindings/') ?? false);
}

function isCoreModuleSpecifier(node: ts.Node | undefined): boolean {
  if (!node) {
    return false;
  }
  return (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && node.text === TAURI_CORE_MODULE;
}

class SourceModuleIndex {
  private readonly modules = new Map<string, ModuleInfo>();

  constructor(private readonly sources: Map<string, string>) {}

  public filePaths(): string[] {
    return Array.from(this.sources.keys());
  }

  public get(filePath: string): ModuleInfo | null {
    const cached = this.modules.get(filePath);
    if (cached) {
      return cached;
    }
    const content = this.sources.get(filePath);
    if (content === undefined) {
      return null;
    }
    const info = this.build(filePath, content);
    this.modules.set(filePath, info);
    return info;
  }

  private build(filePath: string, content: string): ModuleInfo {
    const sourceFile = parseSource(filePath, content);
    const info: ModuleInfo = {
      filePath, sourceFile, invokeLocals: new Set(), namespaceLocals: new Set(), moduleImports: new Map(),
      exportedExpressions: new Map(), topLevelBindings: new Map(), topLevelConsts: new Map(),
      bindingTypeImports: new Set(), issues: [],
    };
    const exportAliases: Array<{ localName: string; exportedName: string }> = [];
    for (const statement of sourceFile.statements) {
      if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
        this.collectImport(info, statement, statement.moduleSpecifier.text);
      } else if (ts.isVariableStatement(statement)) {
        const exported =
          statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) ?? false;
        this.collectTopLevelVariables(info, statement, exported);
      } else if (
        ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause)
      ) {
        for (const element of statement.exportClause.elements) {
          exportAliases.push({
            localName: (element.propertyName ?? element.name).text, exportedName: element.name.text,
          });
        }
      }
    }
    for (const alias of exportAliases) {
      const expression = info.topLevelConsts.get(alias.localName);
      if (expression) {
        info.exportedExpressions.set(alias.exportedName, expression);
      }
    }
    info.issues = collectUnsupportedCoreUsage(info);
    return info;
  }

  private collectTopLevelVariables(info: ModuleInfo, statement: ts.VariableStatement, exported: boolean): void {
    const isConst = isConstDeclarationList(statement.declarationList);
    for (const declaration of statement.declarationList.declarations) {
      this.collectTopLevelDeclaration(info, declaration, isConst, exported);
    }
  }

  private collectTopLevelDeclaration(
    info: ModuleInfo, declaration: ts.VariableDeclaration, isConst: boolean, exported: boolean
  ): void {
    if (!ts.isIdentifier(declaration.name)) {
      for (const name of getBindingNames(declaration.name)) {
        info.topLevelBindings.set(name, null);
      }
      return;
    }
    const name = declaration.name.text;
    if (!isConst) {
      info.topLevelBindings.set(name, null);
      return;
    }
    const initializer = declaration.initializer ?? null;
    info.topLevelBindings.set(name, initializer);
    if (!initializer) {
      return;
    }
    info.topLevelConsts.set(name, initializer);
    if (exported) {
      info.exportedExpressions.set(name, initializer);
    }
  }

  private collectImport(info: ModuleInfo, statement: ts.ImportDeclaration, specifier: string): void {
    const clause = statement.importClause;
    if (!clause) {
      return;
    }
    if (specifier === TAURI_CORE_MODULE) {
      this.collectTauriCoreImport(info, clause);
      return;
    }
    const bindings = clause.namedBindings;
    if (bindings && ts.isNamedImports(bindings)) {
      this.collectNamedImport(info, specifier, bindings);
    }
  }

  private collectTauriCoreImport(info: ModuleInfo, clause: ts.ImportClause): void {
    const bindings = clause.namedBindings;
    if (!bindings) {
      return;
    }
    if (ts.isNamespaceImport(bindings)) {
      info.namespaceLocals.add(bindings.name.text);
      return;
    }
    if (ts.isNamedImports(bindings)) {
      for (const element of bindings.elements) {
        if ((element.propertyName ?? element.name).text === 'invoke') {
          info.invokeLocals.add(element.name.text);
        }
      }
    }
  }

  private collectNamedImport(info: ModuleInfo, specifier: string, bindings: ts.NamedImports): void {
    const targetPath = resolveModuleSpecifier(info.filePath, specifier, this.sources, loadPathAliasRules());
    if (isBindingsImport(specifier, targetPath)) {
      for (const element of bindings.elements) {
        info.bindingTypeImports.add(element.name.text);
      }
    }
    if (!targetPath) {
      return;
    }
    for (const element of bindings.elements) {
      info.moduleImports.set(element.name.text, {
        targetPath, importedName: (element.propertyName ?? element.name).text,
      });
    }
  }
}

function isFunctionLikeNode(node: ts.Node): boolean {
  return ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node) ||
    ts.isMethodDeclaration(node) || ts.isConstructorDeclaration(node) ||
    ts.isGetAccessorDeclaration(node) || ts.isSetAccessorDeclaration(node);
}

function collectUnsupportedCoreUsage(info: ModuleInfo): TsParserIssue[] {
  const issues: TsParserIssue[] = [];
  const addIssue = (node: ts.Node, message: string): void => {
    const { line } = info.sourceFile.getLineAndCharacterOfPosition(node.getStart(info.sourceFile));
    issues.push({ file: info.filePath, line: line + 1, message });
  };
  for (const statement of info.sourceFile.statements) {
    if (ts.isExportDeclaration(statement) && isCoreModuleSpecifier(statement.moduleSpecifier)) {
      addIssue(statement, `Module re-exports from "${TAURI_CORE_MODULE}", so invoke call sites through this re-export cannot be verified. Import invoke directly from the Tauri core module instead.`);
    } else if (
      ts.isImportEqualsDeclaration(statement) &&
      ts.isExternalModuleReference(statement.moduleReference) &&
      isCoreModuleSpecifier(statement.moduleReference.expression)
    ) {
      addIssue(statement, `Module imports "${TAURI_CORE_MODULE}" with an import-equals declaration, which cannot be verified statically. Import invoke statically instead.`);
    }
  }
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      isCoreModuleSpecifier(node.arguments[0])) {
      addIssue(node, `Module dynamically imports "${TAURI_CORE_MODULE}", so invoke call sites through that import cannot be verified. Import invoke statically instead.`);
    }
    ts.forEachChild(node, visit);
  };
  visit(info.sourceFile);
  return issues;
}

interface ResolutionState { index: SourceModuleIndex; seen: Set<string>; }
type ScopeStack = ReadonlyArray<BindingMap>;
interface ScopeLookup { found: boolean; initializer: ts.Expression | null; }

function lookupInScopes(name: string, scopes: ScopeStack): ScopeLookup {
  for (let index = scopes.length - 1; index >= 0; index--) {
    const scope = scopes[index];
    if (scope.has(name)) {
      return { found: true, initializer: scope.get(name) ?? null };
    }
  }
  return { found: false, initializer: null };
}

function resolveImportedExpression(
  name: string, filePath: string, state: ResolutionState
): { filePath: string; expression: ts.Expression; scopes: ScopeStack } | null {
  const binding = state.index.get(filePath)?.moduleImports.get(name);
  const targetInfo = binding ? state.index.get(binding.targetPath) : null;
  const exported = binding ? targetInfo?.exportedExpressions.get(binding.importedName) : null;
  if (!binding || !targetInfo || !exported) {
    return null;
  }
  return { filePath: binding.targetPath, expression: exported, scopes: [targetInfo.topLevelBindings] };
}

function resolveIdentifier(name: string, filePath: string, scopes: ScopeStack, state: ResolutionState): string | null {
  const key = `${filePath}::${name}`;
  if (state.seen.has(key)) return null;
  state.seen.add(key);
  try {
    const local = lookupInScopes(name, scopes);
    if (local.found) {
      return local.initializer ? resolveCommandExpression(local.initializer, filePath, scopes, state) : null;
    }
    const imported = resolveImportedExpression(name, filePath, state);
    return imported ? resolveCommandExpression(imported.expression, imported.filePath, imported.scopes, state) : null;
  } finally {
    state.seen.delete(key);
  }
}

function resolvePropertyAccess(
  baseName: string, propertyName: string, filePath: string, scopes: ScopeStack, state: ResolutionState
): string | null {
  const key = `${filePath}::${baseName}.${propertyName}`;
  if (state.seen.has(key)) return null;
  state.seen.add(key);
  try {
    const local = lookupInScopes(baseName, scopes);
    if (local.found) {
      return local.initializer
        ? resolvePropertyFromObject(local.initializer, propertyName, filePath, scopes, state) : null;
    }
    const imported = resolveImportedExpression(baseName, filePath, state);
    return imported
      ? resolvePropertyFromObject(imported.expression, propertyName, imported.filePath, imported.scopes, state) : null;
  } finally {
    state.seen.delete(key);
  }
}

function resolvePropertyFromObject(
  objectExpression: ts.Expression, propertyName: string, filePath: string, scopes: ScopeStack, state: ResolutionState
): string | null {
  const unwrapped = unwrapExpression(objectExpression);
  if (!ts.isObjectLiteralExpression(unwrapped)) return null;
  const propertyExpression = findObjectProperty(unwrapped, propertyName);
  return propertyExpression ? resolveCommandExpression(propertyExpression, filePath, scopes, state) : null;
}

function resolveCommandExpression(
  expression: ts.Expression, filePath: string, scopes: ScopeStack, state: ResolutionState
): string | null {
  const unwrapped = unwrapExpression(expression);
  if (ts.isStringLiteral(unwrapped) || ts.isNoSubstitutionTemplateLiteral(unwrapped)) return unwrapped.text;
  if (ts.isIdentifier(unwrapped)) return resolveIdentifier(unwrapped.text, filePath, scopes, state);
  if (ts.isPropertyAccessExpression(unwrapped) && ts.isIdentifier(unwrapped.expression)) {
    return resolvePropertyAccess(unwrapped.expression.text, unwrapped.name.text, filePath, scopes, state);
  }
  return null;
}

function isTauriInvokeCall(expression: ts.Expression, info: ModuleInfo): boolean {
  if (ts.isIdentifier(expression)) return info.invokeLocals.has(expression.text);
  if (ts.isPropertyAccessExpression(expression) && ts.isIdentifier(expression.expression)) {
    return info.namespaceLocals.has(expression.expression.text) && expression.name.text === 'invoke';
  }
  return false;
}

function getEntityLeftmostName(name: ts.EntityName): string {
  return ts.isIdentifier(name) ? name.text : getEntityLeftmostName(name.left);
}

function collectTypeReferenceNames(typeNode: ts.TypeNode): string[] {
  const names = new Set<string>();
  const visit = (node: ts.Node): void => {
    if (ts.isTypeReferenceNode(node)) names.add(getEntityLeftmostName(node.typeName));
    ts.forEachChild(node, visit);
  };
  visit(typeNode);
  return Array.from(names);
}

function pushScopeForNode(
  node: ts.Node, info: ModuleInfo, scopes: BindingMap[], functionScopeIndexes: number[]
): boolean {
  if (ts.isSourceFile(node)) {
    scopes.push(new Map(info.topLevelBindings));
    functionScopeIndexes.push(scopes.length - 1);
    return true;
  }
  if (isFunctionLikeNode(node)) {
    const bindings: BindingMap = new Map();
    for (const parameter of (node as ts.SignatureDeclaration).parameters) {
      declareBindingNames(parameter.name, bindings, null);
    }
    scopes.push(bindings);
    functionScopeIndexes.push(scopes.length - 1);
    return true;
  }
  if (ts.isCatchClause(node)) {
    const bindings: BindingMap = new Map();
    if (node.variableDeclaration) {
      declareBindingNames(node.variableDeclaration.name, bindings, null);
    }
    scopes.push(bindings);
    return true;
  }
  if (ts.isBlock(node) || ts.isModuleBlock(node) || ts.isCaseBlock(node)) {
    scopes.push(new Map());
    return true;
  }
  return false;
}

function popScopeForNode(node: ts.Node, scopes: BindingMap[], functionScopeIndexes: number[]): void {
  scopes.pop();
  if (ts.isSourceFile(node) || isFunctionLikeNode(node)) functionScopeIndexes.pop();
}

function recordLocalVariable(node: ts.Node, scopes: BindingMap[], functionScopeIndexes: number[]): void {
  if (!ts.isVariableDeclaration(node) || !ts.isVariableDeclarationList(node.parent)) return;
  const list = node.parent;
  const currentScope = scopes[scopes.length - 1];
  if (!currentScope) return;
  if (isConstDeclarationList(list)) {
    if (ts.isIdentifier(node.name) && node.initializer) {
      currentScope.set(node.name.text, node.initializer);
      return;
    }
    declareBindingNames(node.name, currentScope, null);
    return;
  }
  const isVar = (list.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const)) === 0;
  const targetScope = isVar
    ? scopes[functionScopeIndexes[functionScopeIndexes.length - 1] ?? scopes.length - 1] : currentScope;
  declareBindingNames(node.name, targetScope, null);
}

function recordInvokeSite(
  node: ts.CallExpression, info: ModuleInfo, scopes: ScopeStack, index: SourceModuleIndex, sites: TsInvokeSite[]
): void {
  const line = info.sourceFile.getLineAndCharacterOfPosition(node.getStart(info.sourceFile)).line + 1;
  const argument = node.arguments[0];
  const command = argument
    ? resolveCommandExpression(argument, info.filePath, scopes, { index, seen: new Set() }) : null;
  const typeArgument = node.typeArguments?.[0] ?? null;
  sites.push({
    file: info.filePath, line, command,
    rawArgument: argument ? argument.getText(info.sourceFile) : '',
    explicitTypeReferences: typeArgument ? collectTypeReferenceNames(typeArgument) : null,
    importedBindingTypes: Array.from(info.bindingTypeImports),
  });
}

function collectInvokeSites(info: ModuleInfo, index: SourceModuleIndex): TsInvokeSite[] {
  const sites: TsInvokeSite[] = [];
  const scopes: BindingMap[] = [];
  const functionScopeIndexes: number[] = [];
  const visit = (node: ts.Node): void => {
    const pushed = pushScopeForNode(node, info, scopes, functionScopeIndexes);
    recordLocalVariable(node, scopes, functionScopeIndexes);
    if (ts.isCallExpression(node) && isTauriInvokeCall(node.expression, info)) {
      recordInvokeSite(node, info, scopes, index, sites);
    }
    ts.forEachChild(node, visit);
    if (pushed) popScopeForNode(node, scopes, functionScopeIndexes);
  };
  visit(info.sourceFile);
  return sites;
}

export class TypeScriptInvokeExtractor {
  public static extract(sources: Record<string, string>): TsInvokeSite[] {
    return this.extractDetailed(sources).sites;
  }

  public static extractDetailed(sources: Record<string, string>): TsInvokeExtractionResult {
    const normalized = normalizeSources(sources);
    const index = new SourceModuleIndex(normalized);
    const sites: TsInvokeSite[] = [];
    const issues: TsParserIssue[] = [];
    for (const filePath of index.filePaths()) {
      if (!/\.(ts|tsx)$/.test(filePath) || filePath.endsWith('.d.ts')) continue;
      if (!(normalized.get(filePath) ?? '').includes(TAURI_CORE_MODULE)) continue;
      const info = index.get(filePath);
      if (!info) continue;
      issues.push(...info.issues);
      if (info.invokeLocals.size > 0 || info.namespaceLocals.size > 0) {
        sites.push(...collectInvokeSites(info, index));
      }
    }
    return { sites, issues };
  }
}
