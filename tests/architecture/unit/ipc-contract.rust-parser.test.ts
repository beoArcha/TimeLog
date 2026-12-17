import { describe, it, expect } from 'vitest';
import { RustHandlerParser } from '../rules/ipc-contract.rust-parser';

describe('RustHandlerParser', () => {
  it('should keep commands with attributes when parsing handler entries with cfg attributes', () => {
    // Arrange
    const source = `
tauri::generate_handler![
  #[cfg(debug_assertions)]
  debug_db::debug_get_tables,
  #[cfg(feature = "desktop")]
  #[allow(dead_code)]
  commands::engine::start_timer,
  commands::engine::stop_timer,
];
`;

    // Act
    const result = RustHandlerParser.parse(source);

    // Assert
    expect(result.found).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.commands).toEqual(['debug_get_tables', 'start_timer', 'stop_timer']);
  });

  it('should merge command names without duplicates when several cfg-gated handler blocks exist', () => {
    // Arrange
    const source = `
#[cfg(debug_assertions)]
tauri::generate_handler![
  commands::engine::start_timer,
  commands::debug::debug_get_tables,
];

#[cfg(not(debug_assertions))]
tauri::generate_handler![
  commands::engine::start_timer,
  commands::engine::stop_timer,
];
`;

    // Act
    const result = RustHandlerParser.parse(source);

    // Assert
    expect(result.found).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.commands).toEqual(['start_timer', 'debug_get_tables', 'stop_timer']);
  });

  it('should ignore handlers inside a cfg(test) module when parsing command lists', () => {
    // Arrange
    const source = `
tauri::generate_handler![commands::engine::start_timer];

#[cfg(test)]
mod tests {
    fn test_handler() {
        tauri::generate_handler![commands::test_only::not_a_real_command];
    }
}
`;

    // Act
    const result = RustHandlerParser.parse(source);

    // Assert
    expect(result.found).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.commands).toEqual(['start_timer']);
  });

  it('should report an error when the same command is listed twice in one handler block', () => {
    // Arrange
    const source = `
tauri::generate_handler![
  commands::engine::start_timer,
  commands::engine::start_timer,
];
`;

    // Act
    const result = RustHandlerParser.parse(source);

    // Assert
    expect(result.commands).toEqual(['start_timer']);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain('registered more than once');
  });
});
