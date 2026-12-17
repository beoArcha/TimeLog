import { describe, it, expect } from 'vitest';
import { TypeScriptInvokeExtractor } from '../rules/ipc-contract.ts-parser';

describe('TypeScriptInvokeExtractor', () => {
  it('should resolve a top-level const declared after the function that uses it when extracting invoke sites', () => {
    // Arrange
    const sources = {
      'src/common/engine/TauriTimerEngine.ts': `
import { invoke } from '@tauri-apps/api/core';
export async function start(): Promise<void> {
  await invoke(TAURI_COMMAND);
}
const TAURI_COMMAND = 'start_timer';
`,
    };

    // Act
    const sites = TypeScriptInvokeExtractor.extract(sources);

    // Assert
    expect(sites).toHaveLength(1);
    expect(sites[0].command).toBe('start_timer');
  });

  it('should not resolve a top-level let binding when extracting invoke sites', () => {
    // Arrange
    const sources = {
      'src/common/engine/TauriTimerEngine.ts': `
import { invoke } from '@tauri-apps/api/core';
let TAURI_COMMAND = 'start_timer';
export async function start(): Promise<void> {
  await invoke(TAURI_COMMAND);
}
`,
    };

    // Act
    const sites = TypeScriptInvokeExtractor.extract(sources);

    // Assert
    expect(sites).toHaveLength(1);
    expect(sites[0].command).toBeNull();
  });

  it('should not resolve an exported let binding when another module imports it', () => {
    // Arrange
    const sources = {
      'src/common/tauri/commands.ts': `
export let TAURI_COMMAND = 'start_timer';
`,
      'src/common/tauri/useCommand.ts': `
import { invoke } from '@tauri-apps/api/core';
import { TAURI_COMMAND } from './commands';
export async function start(): Promise<void> {
  await invoke(TAURI_COMMAND);
}
`,
    };

    // Act
    const sites = TypeScriptInvokeExtractor.extract(sources);

    // Assert
    expect(sites).toHaveLength(1);
    expect(sites[0].command).toBeNull();
  });

  it('should report a shadowing function parameter as unresolvable when resolving invoke sites', () => {
    // Arrange
    const sources = {
      'src/common/engine/TauriTimerEngine.ts': `
import { invoke } from '@tauri-apps/api/core';
const command = 'start_timer';
export async function run(command: string): Promise<void> {
  await invoke(command);
}
`,
    };

    // Act
    const sites = TypeScriptInvokeExtractor.extract(sources);

    // Assert
    expect(sites).toHaveLength(1);
    expect(sites[0].command).toBeNull();
  });

  it('should report shadowing let and var declarations as unresolvable when resolving invoke sites', () => {
    // Arrange
    const sources = {
      'src/common/engine/TauriTimerEngine.ts': `
import { invoke } from '@tauri-apps/api/core';
const command = 'start_timer';
export async function run(): Promise<void> {
  let localCommand = 'start_timer';
  var otherCommand = 'start_timer';
  await invoke(localCommand);
  await invoke(otherCommand);
}
`,
    };

    // Act
    const sites = TypeScriptInvokeExtractor.extract(sources);

    // Assert
    expect(sites).toHaveLength(2);
    expect(sites.map((site) => site.command)).toEqual([null, null]);
  });

  it('should report a shadowing catch clause variable as unresolvable when resolving invoke sites', () => {
    // Arrange
    const sources = {
      'src/common/engine/TauriTimerEngine.ts': `
import { invoke } from '@tauri-apps/api/core';
const error = 'start_timer';
export async function run(): Promise<void> {
  try {
    await invoke('start_timer');
  } catch (error) {
    await invoke(error);
  }
}
`,
    };

    // Act
    const sites = TypeScriptInvokeExtractor.extract(sources);

    // Assert
    expect(sites).toHaveLength(2);
    expect(sites[1].command).toBeNull();
  });

  it('should resolve a command map imported through a tsconfig path alias when extracting invoke sites', () => {
    // Arrange
    const sources = {
      'src/common/tauri/commands.ts': `
export const TAURI_COMMANDS = {
  START: 'start_timer',
} as const;
`,
      'src/common/tauri/useCommand.ts': `
import { invoke } from '@tauri-apps/api/core';
import { TAURI_COMMANDS } from '@common/tauri/commands';
export async function start(): Promise<void> {
  await invoke(TAURI_COMMANDS.START);
}
`,
    };

    // Act
    const sites = TypeScriptInvokeExtractor.extract(sources);

    // Assert
    expect(sites).toHaveLength(1);
    expect(sites[0].command).toBe('start_timer');
  });

  it('should report an unsupported re-export module when invoke is re-exported from Tauri core', () => {
    // Arrange
    const sources = {
      'src/common/tauri/invoke.ts': `
export { invoke } from '@tauri-apps/api/core';
`,
      'src/common/tauri/useCommand.ts': `
import { invoke } from './invoke';
export async function start(): Promise<void> {
  await invoke('start_timer');
}
`,
    };

    // Act
    const result = TypeScriptInvokeExtractor.extractDetailed(sources);

    // Assert
    expect(result.sites).toHaveLength(0);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0].file).toBe('src/common/tauri/invoke.ts');
    expect(result.issues[0].message).toContain('re-exports');
  });

  it('should report an unsupported module when invoke is loaded with a dynamic import', () => {
    // Arrange
    const sources = {
      'src/common/tauri/useCommand.ts': `
export async function start(): Promise<void> {
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('start_timer');
}
`,
    };

    // Act
    const result = TypeScriptInvokeExtractor.extractDetailed(sources);

    // Assert
    expect(result.sites).toHaveLength(0);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0].file).toBe('src/common/tauri/useCommand.ts');
    expect(result.issues[0].message).toContain('dynamic');
  });
});
