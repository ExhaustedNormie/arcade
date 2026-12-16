/**
 * Makes the hash for a monthly member code.
 *
 *   npm run code -- "acid marine hive"            print the hash
 *   npm run code -- "acid marine hive" --write    make it this month's code in public/members.json
 *
 * --write keeps last month's hash too, so a patron who opens the game on the
 * first of the month with the old code is not locked out. The code itself is
 * never written to the repository: it goes in the Patreon post, as
 *   https://exhaustednormie.com/?code=acid-marine-hive
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { SITE } from '../src/kit/daily';
import { codeHash, normalizeCode, type Members } from '../src/shell/unlock';

const path = 'public/members.json';
const args = process.argv.slice(2);
const code = args.find((arg) => !arg.startsWith('--'));
if (!code || normalizeCode(code).split('-').length < 3) {
  console.error('Usage: npm run code -- "three word code" [--write]');
  console.error('Use at least three words: the hash file is public.');
  process.exit(1);
}

const members = JSON.parse(readFileSync(path, 'utf8')) as Members;
const hash = await codeHash(code, members.salt, members.iterations);
console.log(`code      ${normalizeCode(code)}`);
console.log(`hash      ${hash}`);
console.log(`deep link https://${SITE}/?code=${normalizeCode(code)}`);

if (args.includes('--write')) {
  const previous = members.hashes[0];
  members.hashes = previous && previous !== hash ? [hash, previous] : [hash];
  writeFileSync(path, `${JSON.stringify(members, null, 2)}\n`);
  console.log(`wrote ${path}: ${members.hashes.length} active code(s)`);
}
