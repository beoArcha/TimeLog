import { describe, it, expect } from 'vitest';
import type { ArchitectureGraphs } from '../../core/architecture-graphs';
import { TimerLiveCalculationRule } from '../../rules/timer-live-calculation.rule';

export function registerTimerLiveCalculationSuite(graphs: ArchitectureGraphs): void {
  describe('Architecture: Live Timer Calculation (Single Source of Truth)', () => {
    const rule = new TimerLiveCalculationRule();

    it('should not call setInterval in UI components or layouts (must use useLiveTaskElapsed/useLiveProjectElapsed)', () => {
      const violations = rule.check(graphs.src());

      if (violations.length > 0) {
        const details = violations.map(v => `  - [Line ${v.line ?? '?'}] ${v.message}`).join('\n');
        expect.fail(
          `Found ${violations.length} custom setInterval ticker(s) in UI:\n${details}\n` +
          `Components must use useLiveTaskElapsed or useLiveProjectElapsed for unified time reckoning.`
        );
      }

      expect(violations).toHaveLength(0);
    });
  });
}
