import { describe, it, expect } from 'vitest';
import type { ArchitectureGraphs } from '../../core/architecture-graphs';
import { NoRawMotionRule } from '../../rules/no-raw-motion.rule';

export function registerNoRawMotionSuite(graphs: ArchitectureGraphs): void {
  describe('Architecture: Motion Primitive Encapsulation', () => {
    const rule = new NoRawMotionRule();

    it('should not contain raw motion primitives outside components composite wrappers', () => {
      const violations = rule.check(graphs.src());

      if (violations.length > 0) {
        const details = violations.map(v => `  - [${v.file}:${v.line}] ${v.message}`).join('\n');
        expect.fail(
          `Found ${violations.length} forbidden raw motion primitive(s) outside components/:\n${details}\n` +
          `Use Design System animation composites (@components/AnimatedCard, @components/AnimatedFade, etc.).`
        );
      }

      expect(violations).toHaveLength(0);
    });
  });
}
