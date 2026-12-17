import { describe, it, expect } from 'vitest';
import type { ArchitectureGraphs } from '../../core/architecture-graphs';
import { ComponentsBoundaryRule } from '../../rules/components-boundary.rule';

export function registerComponentsBoundarySuite(graphs: ArchitectureGraphs): void {
  describe('Architecture: Components Boundary Enforcement', () => {
    const rule = new ComponentsBoundaryRule();

    it('should not leak sinks, persistence, engine, plugins, features, or layouts into src/components/', () => {
      const violations = rule.check(graphs.src());

      if (violations.length > 0) {
        const details = violations.map(v => `  - [Line ${v.line ?? '?'}] ${v.message}`).join('\n');
        expect.fail(
          `Found ${violations.length} components boundary violation(s) in src/components/:\n${details}\n` +
          `Shared components in src/components/ must only depend on top-level types (@common/types/, @bindings/) and safe UI primitives.`
        );
      }

      expect(violations).toHaveLength(0);
    });
  });
}
