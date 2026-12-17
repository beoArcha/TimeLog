import { spawnSync } from 'node:child_process';

const BINDINGS_REGEN_COMMAND = [
  'cargo',
  'test',
  '--manifest-path',
  'src-tauri/Cargo.toml',
  '--test',
  'export_bindings_when_testing',
];

function run(command: string, args: string[]): boolean {
  console.log(`\n=== bun run verify: ${command} ${args.join(' ')} ===`);
  const result = spawnSync(command, args, { stdio: 'inherit' });
  if (result.error) {
    console.error(`Failed to run ${command} ${args.join(' ')}: ${result.error.message}`);
    return false;
  }
  return result.status === 0;
}

function runScript(name: string): boolean {
  return run('bun', ['run', name]);
}

function checkBindingsDrift(): boolean {
  console.log(`\n=== bun run verify: bindings drift check ===`);
  if (!run(BINDINGS_REGEN_COMMAND[0], BINDINGS_REGEN_COMMAND.slice(1))) {
    return false;
  }

  const diffCommand = 'git diff --exit-code -- src/bindings';
  const diff = spawnSync('git', ['diff', '--exit-code', '--', 'src/bindings'], {
    encoding: 'utf-8',
  });
  if (diff.stdout) process.stdout.write(diff.stdout);
  if (diff.stderr) process.stderr.write(diff.stderr);
  if (diff.error) {
    console.error(`Bindings drift check failed: could not run \`${diffCommand}\`: ${diff.error.message}`);
    return false;
  }
  if (diff.status !== 0 && diff.status !== 1) {
    console.error(
      `Bindings drift check failed: \`${diffCommand}\` exited with status ${diff.status ?? 'unknown'} (expected 0 for no drift or 1 for drift).`,
    );
    return false;
  }

  const statusCommand = 'git status --porcelain -- src/bindings';
  const untracked = spawnSync('git', ['status', '--porcelain', '--', 'src/bindings'], {
    encoding: 'utf-8',
  });
  if (untracked.stdout) process.stdout.write(untracked.stdout);
  if (untracked.stderr) process.stderr.write(untracked.stderr);
  if (untracked.error) {
    console.error(
      `Bindings drift check failed: could not run \`${statusCommand}\`: ${untracked.error.message}`,
    );
    return false;
  }
  if (untracked.status !== 0) {
    console.error(
      `Bindings drift check failed: \`${statusCommand}\` exited with status ${untracked.status ?? 'unknown'}.`,
    );
    return false;
  }

  const hasUntracked = untracked.stdout.split('\n').some((line) => line.startsWith('??'));
  const hasDrift = diff.status === 1 || hasUntracked;
  if (hasDrift) {
    console.error(
      'TypeScript bindings in src/bindings are out of sync with the Rust types.\n' +
        'Run `cargo test --manifest-path src-tauri/Cargo.toml --test export_bindings_when_testing` ' +
        'and commit the regenerated files in src/bindings.',
    );
    return false;
  }
  console.log('Bindings are in sync with the Rust types.');
  return true;
}

const steps: { name: string; run: () => boolean }[] = [
  { name: 'docs:validate', run: () => runScript('docs:validate') },
  { name: 'docs:lint', run: () => runScript('docs:lint') },
  { name: 'typecheck', run: () => runScript('typecheck') },
  { name: 'lint', run: () => runScript('lint') },
  { name: 'test', run: () => runScript('test') },
  { name: 'test:rust', run: () => runScript('test:rust') },
  { name: 'lint:rust', run: () => runScript('lint:rust') },
  { name: 'fmt:rust:check', run: () => runScript('fmt:rust:check') },
  { name: 'test:arch:rust', run: () => runScript('test:arch:rust') },
  { name: 'bindings drift check', run: checkBindingsDrift },
];

for (const step of steps) {
  if (!step.run()) {
    console.error(`\nbun run verify FAILED at step: ${step.name}`);
    process.exit(1);
  }
}

console.log('\nbun run verify: all steps passed.');
