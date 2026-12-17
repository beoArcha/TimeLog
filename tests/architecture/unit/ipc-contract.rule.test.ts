import { describe, it, expect } from 'vitest';
import { IpcContractRule, IpcUnusedAllowlist } from '../rules/ipc-contract.rule';
import { ModuleGraph } from '../core/types';

const EMPTY_GRAPH: ModuleGraph = {
  nodes: new Map(),
  adjacencyList: new Map(),
};

describe('IpcContractRule', () => {
  const rule = new IpcContractRule();

  const audit = (
    typescriptSources: Record<string, string>,
    rustHandlerSources: Record<string, string>,
    unusedCommandAllowlist?: IpcUnusedAllowlist
  ) => rule.check(EMPTY_GRAPH, { typescriptSources, rustHandlerSources, unusedCommandAllowlist });

  it('should pass when TypeScript invokes a command registered through a nested Rust module path', () => {
    // Arrange
    const typescriptSources = {
      'src/common/engine/TauriTimerEngine.ts': `
import { invoke } from '@tauri-apps/api/core';
export async function start(): Promise<void> {
  const cmd = 'start_timer';
  await invoke(cmd, { taskId: 'task-1' });
}
`,
    };
    const rustHandlerSources = {
      'src-tauri/src/app/builder.rs': `
tauri::Builder::default().invoke_handler(tauri::generate_handler![
  // nested module path resolves to the final function segment
  crate::commands::engine::timer::start_timer,
]);
`,
    };

    // Act
    const violations = audit(typescriptSources, rustHandlerSources, []);

    // Assert
    expect(violations).toHaveLength(0);
  });

  it('should fail when TypeScript invokes a command missing from the Rust handler list', () => {
    // Arrange
    const typescriptSources = {
      'src/common/engine/TauriTimerEngine.ts': `
import { invoke } from '@tauri-apps/api/core';
export async function run(): Promise<void> {
  await invoke('start_timer', { taskId: 'task-1' });
  await invoke('missing_command');
}
`,
    };
    const rustHandlerSources = {
      'src-tauri/src/app/builder.rs': `tauri::generate_handler![commands::engine::start_timer]`,
    };

    // Act
    const violations = audit(typescriptSources, rustHandlerSources, []);

    // Assert
    expect(violations).toHaveLength(1);
    expect(violations[0].target).toBe('missing_command');
    expect(violations[0].message).toContain('not registered in tauri::generate_handler');
  });

  it('should fail when a registered Rust command is unused and not allowlisted', () => {
    // Arrange
    const typescriptSources = {
      'src/common/engine/TauriTimerEngine.ts': `
import { invoke } from '@tauri-apps/api/core';
export async function start(): Promise<void> {
  await invoke('start_timer', { taskId: 'task-1' });
}
`,
    };
    const rustHandlerSources = {
      'src-tauri/src/app/builder.rs': `
tauri::generate_handler![
  commands::engine::start_timer,
  commands::window::unused_command,
]
`,
    };

    // Act
    const violations = audit(typescriptSources, rustHandlerSources, []);

    // Assert
    expect(violations).toHaveLength(1);
    expect(violations[0].target).toBe('unused_command');
    expect(violations[0].message).toContain('not on the intentionally-unused allowlist');
  });

  it('should pass when an unused Rust command is explicitly allowlisted', () => {
    // Arrange
    const typescriptSources = {
      'src/common/engine/TauriTimerEngine.ts': `
import { invoke } from '@tauri-apps/api/core';
export async function start(): Promise<void> {
  await invoke('start_timer', { taskId: 'task-1' });
}
`,
    };
    const rustHandlerSources = {
      'src-tauri/src/app/builder.rs': `
tauri::generate_handler![
  commands::engine::start_timer,
  commands::window::unused_command,
]
`,
    };

    // Act
    const violations = audit(typescriptSources, rustHandlerSources, {
      unused_command: 'Called from Rust tray handlers only.',
    });

    // Assert
    expect(violations).toHaveLength(0);
  });

  it('should pass when invoke receives a command name from an imported constant map', () => {
    // Arrange
    const typescriptSources = {
      'src/common/tauri/tauri-commands.ts': `
export const TAURI_COMMANDS = {
  HIDE_WINDOW: 'hide',
} as const;
`,
      'src/common/tauri/useTauriWindow.ts': `
import { invoke } from '@tauri-apps/api/core';
import { TAURI_COMMANDS } from './tauri-commands';
export async function hideWindow(): Promise<void> {
  await invoke(TAURI_COMMANDS.HIDE_WINDOW);
}
`,
    };
    const rustHandlerSources = {
      'src-tauri/src/app/builder.rs': `tauri::generate_handler![commands::window::hide]`,
    };

    // Act
    const violations = audit(typescriptSources, rustHandlerSources, []);

    // Assert
    expect(violations).toHaveLength(0);
  });

  it('should fail when invoke receives a command name that cannot be resolved statically', () => {
    // Arrange
    const typescriptSources = {
      'src/common/engine/TauriTimerEngine.ts': `
import { invoke } from '@tauri-apps/api/core';
export async function run(commandName: string): Promise<void> {
  await invoke('start_timer', { taskId: 'task-1' });
  await invoke(commandName);
}
`,
    };
    const rustHandlerSources = {
      'src-tauri/src/app/builder.rs': `tauri::generate_handler![commands::engine::start_timer]`,
    };

    // Act
    const violations = audit(typescriptSources, rustHandlerSources, []);

    // Assert
    expect(violations).toHaveLength(1);
    expect(violations[0].message).toContain('Could not statically resolve');
  });

  it('should ignore invoke calls when the function is not imported from Tauri core', () => {
    // Arrange
    const typescriptSources = {
      'src/common/engine/TauriTimerEngine.ts': `
import { invoke } from '@tauri-apps/api/core';
export async function start(): Promise<void> {
  await invoke('start_timer');
}
`,
      'src/common/utils/localInvoke.ts': `
function invoke(command: string): string {
  return command;
}
export const local = invoke('not_a_tauri_command');
`,
    };
    const rustHandlerSources = {
      'src-tauri/src/app/builder.rs': `tauri::generate_handler![commands::engine::start_timer]`,
    };

    // Act
    const violations = audit(typescriptSources, rustHandlerSources, []);

    // Assert
    expect(violations).toHaveLength(0);
  });

  it('should parse handler entries when Rust source contains comments and strings with fake commands', () => {
    // Arrange
    const typescriptSources = {
      'src/common/engine/TauriTimerEngine.ts': `
import { invoke } from '@tauri-apps/api/core';
export async function run(): Promise<void> {
  await invoke('start_timer');
  await invoke('get_state');
}
`,
    };
    const rustHandlerSources = {
      'src-tauri/src/app/builder.rs': `
const NOTE: &str = "generate_handler![fake::command]";
/* tauri::generate_handler![fake::block_comment] */
tauri::generate_handler![
  // comments are ignored by the tokenizer
  commands::engine::start_timer,
  crate::commands::persistence::core::get_state,
];
`,
    };

    // Act
    const violations = audit(typescriptSources, rustHandlerSources, []);

    // Assert
    expect(violations).toHaveLength(0);
  });

  it('should report an unsupported re-export module when invoke is re-exported from Tauri core', () => {
    // Arrange
    const typescriptSources = {
      'src/common/tauri/invoke.ts': `export { invoke } from '@tauri-apps/api/core';`,
      'src/common/tauri/useCommand.ts': `
import { invoke } from './invoke';
export async function start(): Promise<void> {
  await invoke('start_timer');
}
`,
    };
    const rustHandlerSources = {
      'src-tauri/src/app/builder.rs': `tauri::generate_handler![commands::engine::start_timer]`,
    };

    // Act
    const violations = audit(typescriptSources, rustHandlerSources, {
      start_timer: 'Hidden by the unsupported re-export.',
    });

    // Assert
    expect(violations).toHaveLength(1);
    expect(violations[0].file).toBe('src/common/tauri/invoke.ts');
    expect(violations[0].message).toContain('re-exports');
  });

  it('should merge commands without a duplicate violation when several cfg-gated handler blocks exist across files', () => {
    // Arrange
    const typescriptSources = {
      'src/common/engine/TauriTimerEngine.ts': `
import { invoke } from '@tauri-apps/api/core';
export async function start(): Promise<void> {
  await invoke('start_timer');
  await invoke('debug_get_tables');
}
`,
    };
    const rustHandlerSources = {
      'src-tauri/src/app/builder_debug.rs': `
#[cfg(debug_assertions)]
tauri::generate_handler![
  #[cfg(debug_assertions)]
  commands::engine::start_timer,
  commands::debug::debug_get_tables,
];
`,
      'src-tauri/src/app/builder_release.rs': `
#[cfg(not(debug_assertions))]
tauri::generate_handler![commands::engine::start_timer];
`,
    };

    // Act
    const violations = audit(typescriptSources, rustHandlerSources, []);

    // Assert
    expect(violations).toHaveLength(0);
  });

  it('should fail when an allowlist entry names a command that is not registered in Rust', () => {
    // Arrange
    const typescriptSources = {
      'src/common/engine/TauriTimerEngine.ts': `
import { invoke } from '@tauri-apps/api/core';
export async function start(): Promise<void> {
  await invoke('start_timer');
}
`,
    };
    const rustHandlerSources = {
      'src-tauri/src/app/builder.rs': `tauri::generate_handler![commands::engine::start_timer]`,
    };

    // Act
    const violations = audit(typescriptSources, rustHandlerSources, {
      removed_command: 'Legacy command that no longer exists in Rust.',
    });

    // Assert
    expect(violations).toHaveLength(1);
    expect(violations[0].target).toBe('removed_command');
    expect(violations[0].message).toContain('stale');
  });

  it('should fail when an allowlist entry names a command that TypeScript invokes', () => {
    // Arrange
    const typescriptSources = {
      'src/common/engine/TauriTimerEngine.ts': `
import { invoke } from '@tauri-apps/api/core';
export async function start(): Promise<void> {
  await invoke('start_timer');
}
`,
    };
    const rustHandlerSources = {
      'src-tauri/src/app/builder.rs': `tauri::generate_handler![commands::engine::start_timer]`,
    };

    // Act
    const violations = audit(typescriptSources, rustHandlerSources, {
      start_timer: 'Previously unused command.',
    });

    // Assert
    expect(violations).toHaveLength(1);
    expect(violations[0].target).toBe('start_timer');
    expect(violations[0].message).toContain('stale');
  });

  it('should pass when explicit invoke result types are imported from bindings alongside built-in generics', () => {
    // Arrange
    const typescriptSources = {
      'src/common/engine/TauriTimerEngine.ts': `
import { invoke } from '@tauri-apps/api/core';
import type { MyResult } from '@bindings/MyResult';
import { MyItem } from 'src/bindings/MyItem';
export async function load(): Promise<Record<string, MyItem[]> | MyResult | null> {
  return invoke<Record<string, MyItem[]> | MyResult | null>('start_timer');
}
`,
    };
    const rustHandlerSources = {
      'src-tauri/src/app/builder.rs': `tauri::generate_handler![commands::engine::start_timer]`,
    };

    // Act
    const violations = audit(typescriptSources, rustHandlerSources, []);

    // Assert
    expect(violations).toHaveLength(0);
  });

  it('should fail when an explicit invoke result type is not imported from bindings', () => {
    // Arrange
    const typescriptSources = {
      'src/common/engine/TauriTimerEngine.ts': `
import { invoke } from '@tauri-apps/api/core';
import type { MyResult } from './localTypes';
export async function load(): Promise<MyResult> {
  return invoke<Promise<MyResult>>('start_timer');
}
`,
    };
    const rustHandlerSources = {
      'src-tauri/src/app/builder.rs': `tauri::generate_handler![commands::engine::start_timer]`,
    };

    // Act
    const violations = audit(typescriptSources, rustHandlerSources, []);

    // Assert
    expect(violations).toHaveLength(1);
    expect(violations[0].target).toBe('MyResult');
    expect(violations[0].message).toContain('not imported from @bindings');
  });
});
