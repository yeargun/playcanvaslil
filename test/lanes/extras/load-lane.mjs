// Imports a lane build. The build's external upstream imports are written relative to dist/ ("../upstream/..."), so
// a build under .tmp/lanes/ is copied one level up first, where those paths resolve to this checkout's upstream/.
import { copyFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(new URL('../../..', import.meta.url).pathname);

export async function importLaneBuild(path = join(root, '.tmp/lanes/extras.mjs')) {
  let file = resolve(path);
  if (dirname(dirname(file)) !== root) {
    const copy = join(root, '.tmp', `lane-under-test-${process.pid}.mjs`);
    copyFileSync(file, copy);
    file = copy;
  }
  return import(pathToFileURL(file).href);
}
