import { describe, it, expect } from 'vitest';
import type { ArchitectureGraphs } from '../../core/architecture-graphs';
import { MaxNestedIfsRule, MAX_ALLOWED_IF_DEPTH, NESTED_IFS_MIGRATION_ALLOWLIST } from '../../rules/max-nested-ifs.rule';

export function registerMaxNestedIfsSuite(graphs: ArchitectureGraphs): void {
  describe('Architecture: Rule of 3 Nested Ifs Governance', () => {
    const rule = new MaxNestedIfsRule();

    it('should not contain if statements nested 3 or more levels deep outside migration allowlist', () => {
      const violations = rule.check(graphs.src(), { allowlist: NESTED_IFS_MIGRATION_ALLOWLIST });

      if (violations.length > 0) {
        const details = violations.map((v) => `  - [${v.file}:${v.line}] ${v.message}`).join('\n');
        expect.fail(
          `Found ${violations.length} nested if statement violation(s) exceeding max depth ${MAX_ALLOWED_IF_DEPTH}:\n${details}\n` +
            `Refactor deeply nested code using early returns / guard clauses or extract helper methods.`
        );
      }

      expect(violations).toHaveLength(0);
    });
  });
}
