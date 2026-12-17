import { describe, it, expect } from 'vitest';
import type { ArchitectureGraphs } from '../../core/architecture-graphs';
import { CircularDependenciesRule } from '../../rules/circular-dependencies.rule';

export function registerCircularDependenciesSuite(graphs: ArchitectureGraphs): void {
  describe('Architecture: Circular Dependencies', () => {
    const rule = new CircularDependenciesRule();

    it('should have zero circular dependencies across all components and modules in src/', () => {
      const violations = rule.check(graphs.src());

      if (violations.length > 0) {
        const details = violations.map(v => `  - ${v.message}`).join('\n');
        expect.fail(`Found ${violations.length} circular dependency cycle(s) in src/:\n${details}`);
      }

      expect(violations).toHaveLength(0);
    });
  });
}
