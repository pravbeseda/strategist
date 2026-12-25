import { ARMY } from '../src/army.ts';
import type { ArmyRules } from '../src/army.ts';

/** The army's numbers the tests reckon with, so that tuning the table breaks none of them. */
export const ARMY_IN_TESTS: ArmyRules = { upkeep: 10, recruitPrice: 1_000, mobilisation: 0.01 };

// A setup file of Vitest: it runs before each file of tests.
Object.assign(ARMY, ARMY_IN_TESTS);
