import { describe, expect, it } from 'vitest';
import {
  checkCoreLineLimit,
  checkEnforcedMarkers,
  checkLimitNumbers,
  checkPhaseDocuments,
  checkClaudeImportSet,
  checkRuleFileListing,
  cleanHeadingText,
  githubSlug,
  validateInternalLinks,
} from '../../../scripts/docs-contract.js';

const LIMITS = new Map<string, number>([
  ['loc.source.warning', 400],
  ['loc.source.error', 600],
  ['loc.test.warning', 600],
  ['loc.test.error', 900],
  ['rules.core.max-lines', 300],
  ['ifs.max-depth', 2],
  ['pr.target.min', 100],
  ['pr.target.max', 300],
  ['pr.ceiling', 400],
  ['test.vitest.timeout', 5],
  ['test.max-duration', 60],
  ['test.local.max-workers', 50],
  ['coverage.global.lines', 40],
  ['coverage.global.functions', 60],
  ['card.size.s.max', 50],
  ['card.size.m.max', 200],
]);

describe('githubSlug', () => {
  it('should keep angle brackets inside inline code when slugifying a heading with a generic type', () => {
    // Arrange
    const heading = '`Result<T, E>`';

    // Act
    const cleaned = cleanHeadingText(heading);
    const slug = githubSlug(heading);

    // Assert
    expect(cleaned).toBe('Result<T, E>');
    expect(slug).toBe('resultt-e');
  });

  it('should strip raw HTML tags outside inline code while keeping tags inside a code span', () => {
    // Arrange
    const heading = '`<b>code</b>` <i>html</i>';

    // Act
    const cleaned = cleanHeadingText(heading);

    // Assert
    expect(cleaned).toBe('<b>code</b> html');
  });
});

describe('validateInternalLinks', () => {
  it('should accept valid relative paths and anchors when the target file and heading exist', () => {
    // Arrange
    const documents = [
      {
        path: 'AGENTS.md',
        content: '# Core\n\n[Testing tiers](.agents/rules/testing_standards.md#test-tiers)\n\n[Local](#core)\n',
      },
      {
        path: '.agents/rules/testing_standards.md',
        content: '# Testing\n\n## Test Tiers\n\nBody.\n',
      },
    ];
    const existing = new Set(['AGENTS.md', '.agents/rules/testing_standards.md']);

    // Act
    const errors = validateInternalLinks(documents, { exists: (rel: string) => existing.has(rel) });

    // Assert
    expect(errors).toEqual([]);
  });

  it('should report a broken path and a broken anchor when the target or slug does not exist', () => {
    // Arrange
    const documents = [
      {
        path: 'AGENTS.md',
        content: '# Core\n\n[Missing](.agents/rules/missing.md)\n\n[Bad anchor](.agents/rules/testing_standards.md#no-such-heading)\n',
      },
      {
        path: '.agents/rules/testing_standards.md',
        content: '# Testing\n\n## Test Tiers\n',
      },
    ];
    const existing = new Set(['AGENTS.md', '.agents/rules/testing_standards.md']);

    // Act
    const errors = validateInternalLinks(documents, { exists: (rel: string) => existing.has(rel) });

    // Assert
    expect(errors.some((error) => error.includes('Broken internal link'))).toBe(true);
    expect(errors.some((error) => error.includes("Broken anchor '#no-such-heading'"))).toBe(true);
    expect(errors.some((error) => error.startsWith('AGENTS.md:3'))).toBe(true);
  });

  it('should ignore links inside fenced code blocks when they appear in examples', () => {
    // Arrange
    const documents = [
      {
        path: 'AGENTS.md',
        content: '# Core\n\n```md\n[Example](missing.md#absent)\n```\n',
      },
    ];

    // Act
    const errors = validateInternalLinks(documents, { exists: () => false });

    // Assert
    expect(errors).toEqual([]);
  });
});

describe('checkRuleFileListing', () => {
  it('should pass when listed rule files exist, every rule file is listed, and CLAUDE.md only imports existing files', () => {
    // Arrange
    const agentsContent =
      '| Layer | Files |\n| --- | --- |\n| Area | [`a.md`](.agents/rules/a.md), [`b.md`](.agents/rules/b.md) |\n';
    const claudeContent = '@AGENTS.md\n@.agents/rules/a.md\n\n@.agents/rules/b.md\n';
    const existing = new Set(['AGENTS.md', '.agents/rules/a.md', '.agents/rules/b.md']);

    // Act
    const errors = checkRuleFileListing({
      agentsContent,
      claudeContent,
      ruleFiles: ['.agents/rules/a.md', '.agents/rules/b.md'],
      fileExists: (rel: string) => existing.has(rel),
    });

    // Assert
    expect(errors).toEqual([]);
  });

  it('should report missing, unlisted and non-import lines when the listing and CLAUDE.md drift', () => {
    // Arrange
    const agentsContent =
      '| Layer | Files |\n| --- | --- |\n| Area | [`a.md`](.agents/rules/a.md), [`gone.md`](.agents/rules/gone.md) |\n';
    const claudeContent = '@AGENTS.md\nSome rule text.\n@.agents/rules/missing.md\n';
    const existing = new Set(['AGENTS.md', '.agents/rules/a.md', '.agents/rules/unlisted.md']);

    // Act
    const errors = checkRuleFileListing({
      agentsContent,
      claudeContent,
      ruleFiles: ['.agents/rules/a.md', '.agents/rules/unlisted.md'],
      fileExists: (rel: string) => existing.has(rel),
    });

    // Assert
    expect(errors.some((error) => error.includes('does not exist: .agents/rules/gone.md'))).toBe(true);
    expect(errors.some((error) => error.includes('not listed') && error.includes('unlisted.md'))).toBe(true);
    expect(errors.some((error) => error.includes('CLAUDE.md:2') && error.includes("only '@' import lines"))).toBe(true);
    expect(errors.some((error) => error.includes('Imported file does not exist: .agents/rules/missing.md'))).toBe(true);
  });
});

describe('checkClaudeImportSet', () => {
  const agentsContent =
    '| Layer | Read | Files |\n| --- | --- | --- |\n' +
    '| **Core** | Always | This file |\n' +
    '| **Area** | For code | [`a.md`](.agents/rules/a.md) |\n' +
    '| **On demand** | Later | [`b.md`](.agents/rules/b.md) |\n';

  it('should pass when CLAUDE.md imports exactly AGENTS.md and the area files', () => {
    // Arrange
    const claudeContent = '@AGENTS.md\n@.agents/rules/a.md\n';

    // Act
    const errors = checkClaudeImportSet(agentsContent, claudeContent);

    // Assert
    expect(errors).toEqual([]);
  });

  it('should report a missing area import and an on-demand import when CLAUDE.md drifts from the layer table', () => {
    // Arrange
    const claudeContent = '@AGENTS.md\n@.agents/rules/b.md\n';

    // Act
    const errors = checkClaudeImportSet(agentsContent, claudeContent);

    // Assert
    expect(errors).toEqual([
      'CLAUDE.md - Missing import of an always-loaded file: .agents/rules/a.md',
      'CLAUDE.md - Imports a file outside the core and area layers: .agents/rules/b.md',
    ]);
  });
});

describe('checkEnforcedMarkers', () => {
  it('should pass when every backticked name resolves to an architecture file or ESLint config', () => {
    // Arrange
    const documents = [
      {
        path: 'AGENTS.md',
        content:
          '1. Rule. *(enforced: `engine-boundary`, `error_handling_test.rs` arch tests + ESLint)*\n' +
          '2. Rule. *(enforced: `cyclic_dependencies_test`, `test-governance.suite.ts`, `architecture`)*\n',
      },
    ];
    const archFiles = [
      'tests/architecture/specs/suites/engine-boundary.suite.ts',
      'tests/architecture/specs/suites/test-governance.suite.ts',
      'tests/architecture/specs/architecture.arch.test.ts',
      'src-tauri/tests/architecture/error_handling_test.rs',
      'src-tauri/tests/architecture/cyclic_dependencies_test.rs',
    ];

    // Act
    const errors = checkEnforcedMarkers(documents, archFiles, { eslintExists: true });

    // Assert
    expect(errors).toEqual([]);
  });

  it('should report a name when it exists only under rules, core or unit directories', () => {
    // Arrange
    const documents = [
      {
        path: 'AGENTS.md',
        content: '1. Rule. *(enforced: `engine-boundary`)*\n',
      },
    ];
    const archFiles = [
      'tests/architecture/rules/engine-boundary.rule.ts',
      'tests/architecture/core/engine-boundary.ts',
      'tests/architecture/unit/engine-boundary.test.ts',
    ];

    // Act
    const errors = checkEnforcedMarkers(documents, archFiles, { eslintExists: true });

    // Assert
    expect(errors).toEqual(["AGENTS.md:1 - Enforced marker names a test that does not exist: 'engine-boundary'"]);
  });

  it('should check every enforced marker on a line when several markers appear together', () => {
    // Arrange
    const documents = [
      {
        path: 'AGENTS.md',
        content: '1. Rule. *(enforced: `good-suite`)* Second. *(enforced: `missing-suite`)*\n',
      },
    ];
    const archFiles = ['tests/architecture/specs/suites/good-suite.suite.ts'];

    // Act
    const errors = checkEnforcedMarkers(documents, archFiles, { eslintExists: true });

    // Assert
    expect(errors).toEqual(["AGENTS.md:1 - Enforced marker names a test that does not exist: 'missing-suite'"]);
  });

  it('should stop parsing a marker at its closing parenthesis when backticked text follows', () => {
    // Arrange
    const documents = [
      {
        path: 'AGENTS.md',
        content: '1. Rule. (enforced: `good-suite`) See `not-a-test`.\n',
      },
    ];
    const archFiles = ['tests/architecture/specs/suites/good-suite.suite.ts'];

    // Act
    const errors = checkEnforcedMarkers(documents, archFiles, { eslintExists: true });

    // Assert
    expect(errors).toEqual([]);
  });

  it('should skip enforced markers inside fenced code blocks', () => {
    // Arrange
    const documents = [
      {
        path: 'AGENTS.md',
        content: '# Core\n\n```md\n- Rule. *(enforced: `missing-suite`)*\n```\n',
      },
    ];

    // Act
    const errors = checkEnforcedMarkers(documents, [], { eslintExists: true });

    // Assert
    expect(errors).toEqual([]);
  });

  it('should report each unresolved name with file and line when a marker names a missing test', () => {
    // Arrange
    const documents = [
      {
        path: '.agents/rules/testing_standards.md',
        content: '# T\n\n- Rule. *(enforced: `no-such-rule` arch test + ESLint)*\n',
      },
    ];

    // Act
    const errors = checkEnforcedMarkers(documents, [], { eslintExists: false });

    // Assert
    expect(errors.some((error) => error.startsWith('.agents/rules/testing_standards.md:3'))).toBe(true);
    expect(errors.some((error) => error.includes("'no-such-rule'"))).toBe(true);
    expect(errors.some((error) => error.includes('ESLint'))).toBe(true);
  });
});

describe('checkPhaseDocuments', () => {
  it('should pass when the phase file has its closing card and ends with the mermaid dependency schema', () => {
    // Arrange
    const documents = [
      {
        path: 'docs/task_list/phase-23.md',
        content:
          '# Phase 23\n\n### P23-90 — Verification\n\n## Dependency schema\n\n```mermaid\nflowchart LR\n```\n\n' +
          '| Lane | In this order | Why this order |\n| --- | --- | --- |\n| Gate | P23-90 | after every lane |\n',
      },
    ];

    // Act
    const errors = checkPhaseDocuments(documents);

    // Assert
    expect(errors).toEqual([]);
  });

  it('should report a missing lanes table when the dependency schema has no Lane header after the mermaid block', () => {
    // Arrange
    const documents = [
      {
        path: 'docs/task_list/phase-23.md',
        content:
          '# Phase 23\n\n### P23-90 — Verification\n\n## Dependency schema\n\n```mermaid\nflowchart LR\n```\n\n' +
          '| Order | Card | Why |\n| --- | --- | --- |\n| 1 | P23-90 | last |\n',
      },
    ];

    // Act
    const errors = checkPhaseDocuments(documents);

    // Assert
    expect(errors.some((error) => error.includes('no lanes table'))).toBe(true);
  });

  it('should report a missing closing card when the phase file has no P<N>-90 heading', () => {
    // Arrange
    const documents = [
      {
        path: 'docs/task_list/phase-23.md',
        content: '# Phase 23\n\n### P23-01 — Work\n\n## Dependency schema\n\n```mermaid\nflowchart LR\n```\n',
      },
    ];

    // Act
    const errors = checkPhaseDocuments(documents);

    // Assert
    expect(errors.some((error) => error.includes("Missing closing card heading '### P23-90'"))).toBe(true);
  });

  it('should report a misplaced dependency schema and a missing mermaid block when the schema section is wrong', () => {
    // Arrange
    const documents = [
      {
        path: 'docs/task_list/phase-7.md',
        content:
          '# Phase 7\n\n### P7-90 — Verification\n\n## Dependency schema\n\n```mermaid\nflowchart LR\n```\n\n## Notes\n\nText.\n',
      },
      {
        path: 'docs/task_list/phase-8.md',
        content: '# Phase 8\n\n### P8-90 — Verification\n\n## Dependency schema\n\nNo graph here.\n',
      },
    ];

    // Act
    const errors = checkPhaseDocuments(documents);

    // Assert
    expect(errors.some((error) => error.includes('phase-7.md') && error.includes('not the dependency schema'))).toBe(
      true
    );
    expect(errors.some((error) => error.includes('phase-8.md') && error.includes('no mermaid block'))).toBe(true);
  });
});

describe('checkLimitNumbers', () => {
  it('should pass when no line restates a limit value next to its unit or subject', () => {
    // Arrange
    const documents = [
      {
        path: 'AGENTS.md',
        content: '# Core\n\nFile length follows [LIMITS.md](docs/manifesto/LIMITS.md#file-length).\n',
      },
      {
        path: 'docs/manifesto/MASTERMAP.md',
        content: 'Global test coverage exceeding 87% (all coverage thresholds met).\n',
      },
    ];

    // Act
    const errors = checkLimitNumbers(documents, LIMITS);

    // Assert
    expect(errors).toEqual([]);
  });

  it('should report each restated limit when a line states a limit value next to its unit or subject', () => {
    // Arrange
    const documents = [
      {
        path: '.agents/rules/code_quality_standards.md',
        content:
          'Files over 400 lines warn.\n' +
          'Maximum nested if depth is 2.\n' +
          'Keep PRs at 100–300 LOC.\n' +
          'The Vitest timeout is 5 s.\n' +
          'Coverage must stay above 40% coverage.\n',
      },
    ];

    // Act
    const errors = checkLimitNumbers(documents, LIMITS);

    // Assert
    expect(errors).toHaveLength(5);
    expect(errors.every((error) => error.startsWith('.agents/rules/code_quality_standards.md:'))).toBe(true);
  });

  it('should report each restated limit when qualifiers or alternate units are used', () => {
    // Arrange
    const documents = [
      {
        path: '.agents/rules/code_quality_standards.md',
        content:
          'Source files above 400 physical lines warn.\n' +
          'Keep PRs within 100–300 net diff LOC.\n' +
          'The Vitest timeout is 5 seconds.\n' +
          'The Vitest timeout is 5000 ms.\n' +
          'Local Vitest runs use 50% workers next to Cargo.\n',
      },
    ];

    // Act
    const errors = checkLimitNumbers(documents, LIMITS);

    // Assert
    expect(errors).toHaveLength(5);
  });

  it('should ignore restated limits when they appear inside fenced code blocks', () => {
    // Arrange
    const documents = [
      {
        path: '.agents/rules/code_quality_standards.md',
        content: '# Rules\n\n```md\nFiles over 400 lines warn.\n```\n',
      },
    ];

    // Act
    const errors = checkLimitNumbers(documents, LIMITS);

    // Assert
    expect(errors).toEqual([]);
  });

  it('should ignore phase task cards when they quote limit values as dated work records', () => {
    // Arrange
    const documents = [
      {
        path: 'docs/task_list/phase-23.md',
        content: 'Card P23-02 introduces the 400 lines source file limit.\n',
      },
    ];

    // Act
    const errors = checkLimitNumbers(documents, LIMITS);

    // Assert
    expect(errors).toEqual([]);
  });

  it('should allow the literal maxWorkers command flag when it sits inside inline code', () => {
    // Arrange
    const documents = [
      {
        path: 'AGENTS.md',
        content: '| Vitest under parallel Cargo load | `bun run test -- --maxWorkers=50%` (see LIMITS.md) |\n',
      },
    ];

    // Act
    const errors = checkLimitNumbers(documents, LIMITS);

    // Assert
    expect(errors).toEqual([]);
  });

  it('should allow a line when it carries the limits-ok opt-out comment', () => {
    // Arrange
    const documents = [
      {
        path: 'docs/manifesto/OTHER.md',
        content: 'The old draft split files above 400 lines. <!-- limits-ok -->\n',
      },
    ];

    // Act
    const errors = checkLimitNumbers(documents, LIMITS);

    // Assert
    expect(errors).toEqual([]);
  });
});

describe('checkCoreLineLimit', () => {
  it('should pass when the rules core is at the line limit', () => {
    // Arrange
    const content = 'one\ntwo\nthree\n';

    // Act
    const errors = checkCoreLineLimit(content, 3);

    // Assert
    expect(errors).toEqual([]);
  });

  it('should report the measured count when the rules core is over the line limit', () => {
    // Arrange
    const content = 'one\ntwo\nthree\nfour\n';

    // Act
    const errors = checkCoreLineLimit(content, 3);

    // Assert
    expect(errors).toEqual([
      'AGENTS.md - Rules core has 4 lines, above the limit of 3 lines from LIMITS.md',
    ]);
  });
});
