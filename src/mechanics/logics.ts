/**
 * Every mechanic's headless logic, in one list.
 *
 * Tests, the daily tool and the page builder import this file. It must stay
 * free of views and of anything that touches the DOM. To add a mechanic, add
 * its logic here and its lazy view import in registry.ts.
 */
import type { MechanicLogic } from '../kit/mechanic';
import { gatesLogic } from './gates/logic';
import { towerLogic } from './tower/logic';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyLogic = MechanicLogic<any, any, any>;

export const logics: readonly AnyLogic[] = [towerLogic, gatesLogic];

export const mechanicIds: readonly string[] = logics.map((logic) => logic.id);

export function logicFor(id: string): AnyLogic | undefined {
  return logics.find((logic) => logic.id === id);
}
