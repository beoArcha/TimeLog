import { describe, it, expect } from 'vitest';
import type { ArchitectureGraphs } from '../../core/architecture-graphs';
import { NoInlineThemeTernariesRule, THEME_TERNARY_ALLOWLIST } from '../../rules/no-inline-theme-ternaries.rule';

export function registerNoInlineThemeTernariesSuite(graphs: ArchitectureGraphs): void {
  describe('Architecture: No Inline Theme Ternaries Enforcement', () => {
    const rule = new NoInlineThemeTernariesRule();

    it('should not contain inline theme checks outside migration allowlist', () => {
      const violations = rule.check(graphs.src(), { allowlist: THEME_TERNARY_ALLOWLIST });

      if (violations.length > 0) {
        const details = violations.map(v => `  - [${v.file}:${v.line}] ${v.message}`).join('\n');
        expect.fail(
          `Found ${violations.length} forbidden inline theme comparison(s):\n${details}\n` +
          `Rely on CSS variables or theme DIP abstractions in src/styles/.`
        );
      }

      expect(violations).toHaveLength(0);
    });
  });
}
