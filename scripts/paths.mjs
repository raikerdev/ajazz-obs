/**
 * Where everything is. The one place that knows the plugin's folder name.
 *
 * The folder is **found**, not written down: whatever `*.sdPlugin` directory
 * sits at the repo root is the plugin. That way renaming the plugin is renaming
 * the folder, and no script has to be edited to follow.
 *
 * Importing this from every script also means a broken layout fails once, here,
 * with a sentence — instead of six times with six different stack traces.
 */
import { readdirSync, statSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT_DIR = fileURLToPath(new URL('..', import.meta.url));

const candidates = readdirSync(ROOT_DIR)
    .filter(name => name.endsWith('.sdPlugin') && statSync(join(ROOT_DIR, name)).isDirectory());

if (candidates.length === 0) {
    console.error('No encontre ninguna carpeta *.sdPlugin en la raiz del repositorio.');
    process.exit(1);
}
if (candidates.length > 1) {
    console.error(`Hay mas de una carpeta *.sdPlugin: ${candidates.join(', ')}. Dejá una sola.`);
    process.exit(1);
}

/** e.g. `com.example.demo.sdPlugin` */
export const PLUGIN_NAME = candidates[0];
export const PLUGIN_DIR = join(ROOT_DIR, PLUGIN_NAME);

/** Where the host reads plugins from. Note the lowercase "plugins". */
export const INSTALLED_DIR = join(process.env.APPDATA, 'HotSpot', 'StreamDock', 'plugins', PLUGIN_NAME);

export const HOST_EXE = 'C:\\Program Files (x86)\\Stream Dock AJAZZ Global\\Stream Dock AJAZZ.exe';
export const HOST_PROCESS = 'Stream Dock AJAZZ.exe';

/** The renderer, which is what dev mode watches and the preview re-reads. */
export const RENDERER = join(PLUGIN_DIR, 'plugin', 'render', 'keyFace.js');

export function readManifest() {
    const file = join(PLUGIN_DIR, 'manifest.json');
    if (!existsSync(file)) {
        console.error(`Falta ${file}`);
        process.exit(1);
    }
    return JSON.parse(readFileSync(file, 'utf-8'));
}

/** Language file names, as the host spells them: `en.json`, `zh_CN.json`. */
export const LANGUAGE_FILE = /^[a-z]{2}(_[A-Z]{2})?\.json$/;
