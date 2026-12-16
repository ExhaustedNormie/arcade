/**
 * Tower Raid as a mechanic plugin: the headless half.
 * An action is the index of the room that was tapped.
 */
import type { MechanicLogic } from '../../kit/mechanic';
import { GEN_VERSION, generateTower } from './generator';
import { describe, legalMoves, move, outcome, routeText, start, validate, type TowerLevel, type TowerState } from './rules';
import { obviousPlay, solveTower } from './solver';

export const towerLogic: MechanicLogic<TowerLevel, TowerState, number> = {
  id: 'tower',
  title: 'Tower Raid',
  genVersion: GEN_VERSION,
  generate: generateTower,
  validate,
  best: (level) => level.maxScore,
  solve: solveTower,
  start,
  actions: legalMoves,
  apply: move,
  outcome,
  baseline: (level) => obviousPlay(level).outcome,
  describe,
  routeText,
};
