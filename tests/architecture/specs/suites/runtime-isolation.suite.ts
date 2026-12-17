import { describe, it, expect } from 'vitest';
import type { ArchitectureGraphs } from '../../core/architecture-graphs';
import { RuntimeIsolationRule } from '../../rules/runtime-isolation.rule';

export function registerRuntimeIsolationSuite(graphs: ArchitectureGraphs): void {
  describe('Architecture: Runtime Isolation', () => {
    const rule = new RuntimeIsolationRule();

    it('should not leak @tauri-apps/* imports into shared UI components, layouts or plugins', () => {
      const violations = rule.check(graphs.src());

      if (violations.length > 0) {
        const details = violations.map(v => `  - [Line ${v.line ?? '?'}] ${v.message}`).join('\n');
        expect.fail(
          `Found ${violations.length} runtime leakage violation(s) in src/:\n${details}\n` +
          `Direct @tauri-apps/* imports are only permitted in app-tauri/ and common/tauri/ native adapters.`
        );
      }

      expect(violations).toHaveLength(0);
    });
  });
}
