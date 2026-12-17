import path from 'path';
import { DependencyGraphBuilder } from '../core/dependency-graph';
import type { ArchitectureGraphs } from '../core/architecture-graphs';
import { registerCircularDependenciesSuite } from './suites/circular-dependencies.suite';
import { registerComponentsBoundarySuite } from './suites/components-boundary.suite';
import { registerEngineBoundarySuite } from './suites/engine-boundary.suite';
import { registerExporterIsolationSuite } from './suites/exporter-isolation.suite';
import { registerFileLengthSuite } from './suites/file-length.suite';
import { registerI18nQualityGatesSuite } from './suites/i18n-quality-gates.suite';
import { registerIpcContractSuite } from './suites/ipc-contract.suite';
import { registerJsxContentModelSuite } from './suites/jsx-content-model.suite';
import { registerMaxNestedIfsSuite } from './suites/max-nested-ifs.suite';
import { registerNoInlineThemeTernariesSuite } from './suites/no-inline-theme-ternaries.suite';
import { registerNoNestedTernariesSuite } from './suites/no-nested-ternaries.suite';
import { registerNoRawHtmlPrimitivesSuite } from './suites/no-raw-html-primitives.suite';
import { registerNoRawMotionSuite } from './suites/no-raw-motion.suite';
import { registerPersistenceBoundarySuite } from './suites/persistence-boundary.suite';
import { registerRootFolderAliasesSuite } from './suites/root-folder-aliases.suite';
import { registerRuntimeIsolationSuite } from './suites/runtime-isolation.suite';
import { registerTestGovernanceSuite } from './suites/test-governance.suite';
import { registerTimerLiveCalculationSuite } from './suites/timer-live-calculation.suite';

// Building the graph in every spec file meant parsing all of src/ once per parallel worker, and
// a beforeAll regularly missed the 10 s hook timeout under load. The graphs are built once, while
// Vitest collects this file: collection has no hook timeout, so a busy machine (e.g. a parallel
// cargo build) slows the run down instead of failing it. Every rule then reuses the same parsed
// sources through SourceCache; the suites under ./suites/ read the graphs through ArchitectureGraphs.
const srcGraph = DependencyGraphBuilder.buildGraph(path.resolve(__dirname, '../../../src'), true);
const testsGraph = DependencyGraphBuilder.buildGraph(path.resolve(__dirname, '../../../tests'), true);

const graphs: ArchitectureGraphs = {
  src: () => srcGraph,
  tests: () => testsGraph,
};

registerCircularDependenciesSuite(graphs);
registerComponentsBoundarySuite(graphs);
registerEngineBoundarySuite(graphs);
registerExporterIsolationSuite(graphs);
registerFileLengthSuite();
registerI18nQualityGatesSuite(graphs);
registerIpcContractSuite(graphs);
registerJsxContentModelSuite(graphs);
registerMaxNestedIfsSuite(graphs);
registerNoInlineThemeTernariesSuite(graphs);
registerNoNestedTernariesSuite(graphs);
registerNoRawHtmlPrimitivesSuite(graphs);
registerNoRawMotionSuite(graphs);
registerPersistenceBoundarySuite(graphs);
registerRootFolderAliasesSuite(graphs);
registerRuntimeIsolationSuite(graphs);
registerTestGovernanceSuite(graphs);
registerTimerLiveCalculationSuite(graphs);
