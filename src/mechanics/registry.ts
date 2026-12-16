/**
 * Mechanic id to lazy chunk. Each entry becomes its own file in the build, so
 * a visitor to /gates never downloads the tower, and a tenth mechanic costs
 * the first page nothing.
 *
 * The shell imports this file and NOT logics.ts: importing a logic here would
 * pull every generator and solver into the first download. Titles are
 * repeated so the end sheet can link to the other games without loading them;
 * a test keeps them equal to the logic's own.
 *
 * To add a mechanic: one entry here, one line in logics.ts.
 */
import type { AnyMechanic } from '../shell/view';

export interface RegistryEntry {
  title: string;
  load: () => Promise<{ default: AnyMechanic }>;
}

export const registry: Record<string, RegistryEntry> = {
  tower: { title: 'Tower Raid', load: () => import('./tower/index') },
  gates: { title: 'Gate Run', load: () => import('./gates/index') },
};

export const registeredIds: readonly string[] = Object.keys(registry);
