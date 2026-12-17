import { describe, it, expect } from 'vitest';
import type { ArchitectureGraphs } from '../../core/architecture-graphs';
import { NoNestedTernariesRule, NO_NESTED_TERNARIES_ALLOWLIST } from '../../rules/no-nested-ternaries.rule';

export function registerNoNestedTernariesSuite(graphs: ArchitectureGraphs): void {
  describe('Architecture: No Nested Ternaries Governance', () => {
    const rule = new NoNestedTernariesRule();

    it('should not contain nested ternaries or deep nullish chains outside allowlist', () => {
      const violations = rule.check(graphs.src(), { allowlist: NO_NESTED_TERNARIES_ALLOWLIST });

      if (violations.length > 0) {
        const details = violations.map((v) => `  - [${v.file}:${v.line}] ${v.message}`).join('\n');
        expect.fail(
          `Found ${violations.length} nested ternary violation(s):\n${details}\n` +
            `Refactor nested/chained ternaries into if/else statements, helper functions, or map lookups.`
        );
      }

      expect(violations).toHaveLength(0);
    });
  });
}
