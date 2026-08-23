/**
 * Turns the artwork live-reload on or off.
 *
 *   node scripts/dev-mode.mjs on           edit keyFace.js, save, see it on the device
 *   node scripts/dev-mode.mjs calibrate    same, but every key shows the test pattern
 *   node scripts/dev-mode.mjs off          back to the bundled renderer
 *
 * Writes a `dev.json` into the *installed* plugin and restarts the host so it is
 * picked up. Nothing is written to the source tree, so a plain
 * `npm run install-plugin` always lands a clean build — and the packaging
 * allowlist cannot ship the `dev.json` either.
 */
import { writeFileSync, rmSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawn, execSync } from 'node:child_process';
import { INSTALLED_DIR, HOST_EXE, HOST_PROCESS, RENDERER } from './paths.mjs';

const installedDir = INSTALLED_DIR;
const configPath = join(installedDir, 'dev.json');
const rendererPath = RENDERER.replace(/\\/g, '/');

const mode = (process.argv[2] || 'on').toLowerCase();
if (!['on', 'off', 'calibrate'].includes(mode)) {
    console.error(`Modo desconocido "${mode}". Usá: on | off | calibrate`);
    process.exit(1);
}

if (!existsSync(installedDir)) {
    console.error(`El plugin no está instalado en ${installedDir}. Corré primero: npm run install-plugin`);
    process.exit(1);
}

if (mode === 'off') {
    rmSync(configPath, { force: true });
    console.log('Modo dev APAGADO — vuelve a usar el renderer compilado.');
} else {
    if (!existsSync(rendererPath)) {
        console.error(`No encuentro el renderer en ${rendererPath}`);
        process.exit(1);
    }
    mkdirSync(installedDir, { recursive: true });
    writeFileSync(configPath, `${JSON.stringify({ renderer: rendererPath, calibrate: mode === 'calibrate' }, null, 2)}\n`);
    console.log(`Modo dev ENCENDIDO${mode === 'calibrate' ? ' (patrón de calibración)' : ''}`);
    console.log(`Editá  ${rendererPath}`);
    console.log('Guardá el archivo y el dispositivo se redibuja solo. No hace falta reinstalar.');
}

try {
    execSync(`taskkill /IM "${HOST_PROCESS}" /F`, { stdio: 'ignore' });
} catch {
    // not running
}

if (existsSync(HOST_EXE)) {
    spawn(HOST_EXE, [], { cwd: dirname(HOST_EXE), detached: true, stdio: 'ignore' }).unref();
    console.log('Stream Dock AJAZZ reiniciado.');
}
