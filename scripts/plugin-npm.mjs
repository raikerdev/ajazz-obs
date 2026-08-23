/**
 * Runs npm inside the plugin's own package.
 *
 *   node scripts/plugin-npm.mjs install
 *   node scripts/plugin-npm.mjs run build
 *
 * Exists for two reasons.
 *
 * The folder name comes from `paths.mjs`, so renaming the plugin does not mean
 * editing `package.json` — nothing in the repo hardcodes the name.
 *
 * And it is **not** `npm --prefix <dir>`: with `--prefix`, npm writes a bogus
 * self-dependency into the subpackage's `package.json`, something like
 * `"your-repo": "file:../.."`. Running npm with the cwd set is the way.
 */
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { PLUGIN_DIR } from './paths.mjs';

const args = process.argv.slice(2);
if (!args.length) {
    console.error('Uso: node scripts/plugin-npm.mjs <argumentos de npm>');
    process.exit(1);
}

try {
    execFileSync('npm', args, {
        cwd: join(PLUGIN_DIR, 'plugin'),
        stdio: 'inherit',
        shell: true
    });
} catch {
    process.exit(1);
}
