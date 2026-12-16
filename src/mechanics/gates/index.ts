/**
 * Gate Run, the playable plugin. This file is the mechanic's lazy chunk.
 */
import bakedDays from '../../../content/daily/gates.json';
import type { Mechanic } from '../../shell/view';
import { gatesLogic } from './logic';
import type { GatesLevel, GatesState } from './rules';
import { createGatesView } from './view';

const mechanic: Mechanic<GatesLevel, GatesState, number> = {
  logic: gatesLogic,
  createView: createGatesView,
  hint: 'Drag to steer. One lane per row. Green gates help, orange gates hurt, beat a pack by having more Power.',
  baked: bakedDays as unknown as Record<string, GatesLevel>,
};

export default mechanic;
