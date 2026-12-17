import { describe, it, expect } from 'vitest';
import type { ArchitectureGraphs } from '../../core/architecture-graphs';
import { RootFolderAliasesRule } from '../../rules/root-folder-aliases.rule';

export function registerRootFolderAliasesSuite(graphs: ArchitectureGraphs): void {
  describe('Architecture: Root Folder Aliases', () => {
    const rule = new RootFolderAliasesRule();

    it('should use path aliases when importing across top-level src/ root folders', () => {
      const violations = rule.check(graphs.src());

      if (violations.length > 0) {
        const details = violations.map(v => `  - [Line ${v.line ?? '?'}] ${v.message}`).join('\n');
        expect.fail(
          `Found ${violations.length} root folder boundary violation(s) in src/:\n${details}\n` +
          `Relative imports across top-level folders (common, plugins, features, etc.) are forbidden. Use aliases instead.`
        );
      }

      expect(violations).toHaveLength(0);
    });
  });
}
