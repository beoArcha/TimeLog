import { describe, it, expect } from 'vitest';
import { LimitsError, parseLimits } from '../../shared/limits';

const VALID_TABLE = `
# Limits

## File length

| Key | Value | Unit |
| --- | --- | --- |
| \`loc.source.warning\` | 400 | physical lines |
| \`loc.source.error\` | 600 | physical lines |

## Nested if depth

| Key | Value | Unit |
| --- | --- | --- |
| \`ifs.max-depth\` | 2 | levels |
`;

describe('parseLimits', () => {
  it('should parse every table row into numbers when the document is a valid limits table', () => {
    // Arrange
    const markdown = VALID_TABLE;

    // Act
    const limits = parseLimits(markdown);

    // Assert
    expect(limits.require('loc.source.warning')).toBe(400);
    expect(limits.require('loc.source.error')).toBe(600);
    expect(limits.require('ifs.max-depth')).toBe(2);
    expect(limits.values.size).toBe(3);
  });

  it('should throw a missing-key error when a required key is absent', () => {
    // Arrange
    const limits = parseLimits(VALID_TABLE);

    // Act
    let thrown: unknown;
    try {
      limits.require('missing.key');
    } catch (error) {
      thrown = error;
    }

    // Assert
    expect(thrown).toBeInstanceOf(LimitsError);
    expect((thrown as LimitsError).code).toBe('missing-key');
    expect((thrown as LimitsError).message).toContain('missing.key');
  });

  it('should throw a non-numeric-value error when a row value is not numeric', () => {
    // Arrange
    const markdown = `
| Key | Value | Unit |
| --- | --- | --- |
| \`ifs.max-depth\` | two | levels |
`;

    // Act
    let thrown: unknown;
    try {
      parseLimits(markdown);
    } catch (error) {
      thrown = error;
    }

    // Assert
    expect(thrown).toBeInstanceOf(LimitsError);
    expect((thrown as LimitsError).code).toBe('non-numeric-value');
    expect((thrown as LimitsError).message).toContain('ifs.max-depth');
    expect((thrown as LimitsError).message).toContain('two');
  });

  it('should throw a non-numeric-value error when a row value is a decimal', () => {
    // Arrange
    const markdown = `
| Key | Value | Unit |
| --- | --- | --- |
| \`ifs.max-depth\` | 2.5 | levels |
`;

    // Act
    let thrown: unknown;
    try {
      parseLimits(markdown);
    } catch (error) {
      thrown = error;
    }

    // Assert
    expect(thrown).toBeInstanceOf(LimitsError);
    expect((thrown as LimitsError).code).toBe('non-numeric-value');
    expect((thrown as LimitsError).message).toContain('ifs.max-depth');
    expect((thrown as LimitsError).message).toContain('2.5');
  });

  it('should ignore a table whose header is not Key and Value when parsing valid limits', () => {
    // Arrange
    const markdown = `
| Key | Value | Unit |
| --- | --- | --- |
| \`ifs.max-depth\` | 2 | levels |

| Name | Score |
| --- | --- |
| \`ifs.max-depth\` | not-a-number |
`;

    // Act
    const limits = parseLimits(markdown);

    // Assert
    expect(limits.require('ifs.max-depth')).toBe(2);
    expect(limits.values.size).toBe(1);
  });

  it('should ignore a limits table inside a fenced code block when parsing valid limits', () => {
    // Arrange
    const markdown = `
\`\`\`
| Key | Value | Unit |
| --- | --- | --- |
| \`ifs.max-depth\` | 2.5 | levels |
\`\`\`

| Key | Value | Unit |
| --- | --- | --- |
| \`ifs.max-depth\` | 2 | levels |
`;

    // Act
    const limits = parseLimits(markdown);

    // Assert
    expect(limits.require('ifs.max-depth')).toBe(2);
    expect(limits.values.size).toBe(1);
  });

  it('should throw a duplicate-key error when a key appears twice', () => {
    // Arrange
    const markdown = `
| Key | Value | Unit |
| --- | --- | --- |
| \`ifs.max-depth\` | 2 | levels |
| \`ifs.max-depth\` | 2 | levels |
`;

    // Act
    let thrown: unknown;
    try {
      parseLimits(markdown);
    } catch (error) {
      thrown = error;
    }

    // Assert
    expect(thrown).toBeInstanceOf(LimitsError);
    expect((thrown as LimitsError).code).toBe('duplicate-key');
    expect((thrown as LimitsError).message).toContain('ifs.max-depth');
  });
});
