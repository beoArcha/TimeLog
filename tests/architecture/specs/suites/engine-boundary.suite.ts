import { describe, it, expect } from 'vitest';
import type { ArchitectureGraphs } from '../../core/architecture-graphs';
import { EngineBoundaryRule } from '../../rules/engine-boundary.rule';

export function registerEngineBoundarySuite(graphs: ArchitectureGraphs): void {
  describe('Architecture: Engine Boundary Enforcement', () => {
    const rule = new EngineBoundaryRule();

    it('should not leak EnginePlugin or internal plugin elapsed calculations into presentation layers or hooks', () => {
      const violations = rule.check(graphs.src());

      if (violations.length > 0) {
        const details = violations.map(v => `  - [Line ${v.line ?? '?'}] ${v.message}`).join('\n');
        expect.fail(
          `Found ${violations.length} engine coupling violation(s) in UI/hooks:\n${details}\n` +
          `Presentation layers and hooks must consume EngineRouter or metrics snapshots.`
        );
      }

      expect(violations).toHaveLength(0);
    });
  });
}
