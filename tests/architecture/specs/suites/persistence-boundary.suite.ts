import { describe, it, expect } from 'vitest';
import type { ArchitectureGraphs } from '../../core/architecture-graphs';
import { PersistenceBoundaryRule } from '../../rules/persistence-boundary.rule';

export function registerPersistenceBoundarySuite(graphs: ArchitectureGraphs): void {
  describe('Architecture: Persistence Boundary Enforcement', () => {
    const rule = new PersistenceBoundaryRule();

    it('should not couple presentation components directly to PersistencePlugin or storage managers', () => {
      const violations = rule.check(graphs.src());

      if (violations.length > 0) {
        const details = violations.map(v => `  - [Line ${v.line ?? '?'}] ${v.message}`).join('\n');
        expect.fail(
          `Found ${violations.length} persistence coupling violation(s) in UI components:\n${details}\n` +
          `Presentation components must consume DataContext or high-level hooks.`
        );
      }

      expect(violations).toHaveLength(0);
    });
  });
}
