/**
 * Tower Raid, the playable plugin. This file is the mechanic's lazy chunk:
 * the shell imports it only when a tower page is opened.
 */
import bakedDays from '../../../content/daily/tower.json';
import type { Mechanic } from '../../shell/view';
import { towerLogic } from './logic';
import type { TowerLevel, TowerState } from './rules';
import { createTowerView } from './view';

const mechanic: Mechanic<TowerLevel, TowerState, number> = {
  logic: towerLogic,
  createView: createTowerView,
  hint: 'Tap a lit room to see what it does. Tap again to go. Beat an alien by having more Power.',
  baked: bakedDays as unknown as Record<string, TowerLevel>,
};

export default mechanic;
