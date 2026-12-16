/**
 * Gate Run as a mechanic plugin: the headless half.
 * An action is the lane the squad is in at the next step.
 */
import type { MechanicLogic } from '../../kit/mechanic';
import { GEN_VERSION, generateGates } from './generator';
import { advance, describe, labelPlay, legalLanes, outcome, routeText, solveGates, start, validate, type GatesLevel, type GatesState } from './rules';

export const gatesLogic: MechanicLogic<GatesLevel, GatesState, number> = {
  id: 'gates',
  title: 'Gate Run',
  genVersion: GEN_VERSION,
  generate: generateGates,
  validate,
  best: (level) => level.maxScore,
  solve: solveGates,
  start,
  actions: legalLanes,
  apply: advance,
  outcome,
  baseline: (level) => labelPlay(level).outcome,
  describe,
  routeText,
};
