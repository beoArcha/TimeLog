import { describe, it, expect } from 'vitest';
import type { ArchitectureGraphs } from '../../core/architecture-graphs';
import { IpcContractRule } from '../../rules/ipc-contract.rule';

export function registerIpcContractSuite(graphs: ArchitectureGraphs): void {
  describe('Architecture: IPC Contract', () => {
    const rule = new IpcContractRule();

    it('should keep TypeScript invoke calls and Rust generate_handler commands in sync', () => {
      const violations = rule.check(graphs.src());

      if (violations.length > 0) {
        const details = violations.map(v => `  - [${v.file}${v.line ? `:${v.line}` : ''}] ${v.message}`).join('\n');
        expect.fail(
          `Found ${violations.length} Tauri IPC contract violation(s):\n${details}\n` +
          `Keep every invoke command registered in tauri::generate_handler![] and allowlist intentionally unused commands.`
        );
      }

      expect(violations).toHaveLength(0);
    });
  });
}
