/**
 * Architecture graphs shared by the suite modules in `tests/architecture/specs/suites/`,
 * built once by the entry spec.
 */
import type { ModuleGraph } from './types';

export interface ArchitectureGraphs {
  src(): ModuleGraph;
  tests(): ModuleGraph;
}
