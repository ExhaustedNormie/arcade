import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Architecture rules that the type checker cannot enforce by itself.
 *
 * tsconfig.logic.json already compiles headless code without the DOM library.
 * This test adds the rest of CLAUDE.md's "headless logic" rule: no clock, no
 * unseeded randomness, no float-producing math, no timers, and no import that
 * reaches from logic into the shell or a view.
 */
const root = join(__dirname);

function walk(dir: string): string[] {
  const files: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files.push(...walk(path));
    else if (path.endsWith('.ts')) files.push(path);
  }
  return files;
}

const isView = (path: string): boolean => /[\\/](view|index)\.ts$/.test(path);
const isTest = (path: string): boolean => path.endsWith('.test.ts');

const headless = [
  ...walk(join(root, 'kit')),
  ...walk(join(root, 'mechanics')).filter((path) => !isView(path) && !path.endsWith('registry.ts')),
].filter((path) => !isTest(path));

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const FORBIDDEN: [RegExp, string][] = [
  [/\bMath\.random\b/, 'Math.random (use kit/rng)'],
  [/\bDate\b/, 'Date (pass Unix seconds in from the shell)'],
  [/\bperformance\b/, 'performance (no clock in logic)'],
  [/\b(setTimeout|setInterval|requestAnimationFrame)\b/, 'timers (time lives in the view)'],
  [/\b(document|window|localStorage|navigator|fetch)\b/, 'browser globals'],
  [/\bMath\.(sin|cos|tan|atan2?|sqrt|pow|exp|log|log2|log10|hypot|cbrt)\b/, 'float math (integers only)'],
  [/from\s+['"][^'"]*\/shell\//, 'an import from the shell'],
  [/from\s+['"][^'"]*\/view['"]/, 'an import of a view'],
];

describe('headless logic stays headless', () => {
  it('finds the files it is supposed to guard', () => {
    const names = headless.map((path) => relative(root, path).replace(/\\/g, '/'));
    expect(names).toContain('kit/numbers.ts');
    expect(names).toContain('mechanics/tower/solver.ts');
    expect(names).toContain('mechanics/gates/rules.ts');
    expect(names).not.toContain('mechanics/tower/view.ts');
  });

  for (const path of headless) {
    const name = relative(root, path).replace(/\\/g, '/');
    it(`${name} uses no clock, randomness, floats, timers or browser APIs`, () => {
      const code = stripComments(readFileSync(path, 'utf8'));
      for (const [pattern, what] of FORBIDDEN) {
        expect(pattern.test(code), `${name} uses ${what}`).toBe(false);
      }
    });
  }

  it('keeps mechanics out of the shell bundle: the shell imports the registry and nothing else from mechanics/', () => {
    // Importing logics.ts or a mechanic folder from the shell would put every
    // generator and solver into the first download of every page.
    for (const path of walk(join(root, 'shell')).filter((file) => !isTest(file))) {
      const code = stripComments(readFileSync(path, 'utf8'));
      const imports = code.match(/from\s+['"][^'"]*mechanics\/[^'"]*['"]/g) ?? [];
      for (const found of imports) {
        expect(/mechanics\/registry['"]$/.test(found), `${relative(root, path)} imports ${found}`).toBe(true);
      }
    }
  });

  it('gives every mechanic folder the same four parts', () => {
    const mechanics = join(root, 'mechanics');
    for (const id of readdirSync(mechanics)) {
      const dir = join(mechanics, id);
      if (!statSync(dir).isDirectory()) continue;
      const files = readdirSync(dir);
      for (const required of ['rules.ts', 'logic.ts', 'view.ts', 'index.ts']) {
        expect(files, `mechanics/${id} is missing ${required}`).toContain(required);
      }
      expect(files.some((file) => file.endsWith('.test.ts')), `mechanics/${id} has no tests`).toBe(true);
    }
  });
});
