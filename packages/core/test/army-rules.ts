import { ARMY } from '../src/army.ts';
import type { ArmyRules } from '../src/army.ts';

/** The army's numbers the tests reckon with, so that tuning the table breaks none of them. */
export const ARMY_IN_TESTS: ArmyRules = {
  upkeep: 10,
  crowding: 0,
  recruitPrice: 1_000,
  mobilisation: 0.01,
  trainingStrength: 4,
  trainingCost: 10,
  trainingPace: 0.05,
};

// A setup file of Vitest: it runs before each file of tests.
Object.assign(ARMY, ARMY_IN_TESTS);
