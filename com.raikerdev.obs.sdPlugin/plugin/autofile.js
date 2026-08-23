/**
 * Post-build install step, adapted from the official SDNodeJsSDKV2 template.
 *
 * On top of the template's copy it stops and restarts the Stream Dock host: the
 * host only scans the plugins folder at startup, and it holds the installed
 * files open while running, so replacing them under a live host fails.
 *
 * Runs from `npm run build` in this folder, which the repo root exposes as
 * `npm run install-plugin`.
 */
const path = require('path');
const fs = require('fs-extra');
const { execSync, spawn } = require('child_process');

const HOST_PROCESS = 'Stream Dock AJAZZ.exe';
const HOST_EXE = 'C:\\Program Files (x86)\\Stream Dock AJAZZ Global\\Stream Dock AJAZZ.exe';

const sourceDir = path.resolve(__dirname, '..');
const pluginName = path.basename(sourceDir);
const pluginsRoot = path.join(process.env.APPDATA, 'HotSpot', 'StreamDock', 'plugins');
const pluginPath = path.join(pluginsRoot, pluginName);

/**
 * What never travels. `plugin` goes in whole and comes back as the bundle: the
 * sources under it only exist to build that bundle, and listing them one by one
 * is how a new folder ends up shipped as dead weight the first time somebody
 * adds one.
 */
const EXCLUDED = ['plugin', '.git', '.vscode'];

function kill(imageName) {
    try {
        execSync(`taskkill /IM "${imageName}" /F`, { stdio: 'ignore' });
        console.log(`Detenido ${imageName}`);
    } catch {
        // Not running — nothing to stop.
    }
}

kill(HOST_PROCESS);

try {
    fs.removeSync(pluginPath);
    fs.ensureDirSync(pluginsRoot);

    fs.copySync(sourceDir, pluginPath, {
        filter: src => {
            const rel = path.relative(sourceDir, src);
            return !EXCLUDED.some(excluded => rel === excluded || rel.startsWith(`${excluded}${path.sep}`));
        }
    });

    // The bundled entry point takes the place of the sources excluded above.
    fs.copySync(path.join(__dirname, 'build'), path.join(pluginPath, 'plugin'));

    console.log(`Instalado "${pluginName}" en "${pluginPath}"`);
} catch (err) {
    console.error(`Fallo la instalacion de "${pluginName}":`, err);
    process.exit(1);
}

if (fs.existsSync(HOST_EXE)) {
    // Detached, with an explicit cwd so the host does not drop its logs in this repo.
    spawn(HOST_EXE, [], { cwd: path.dirname(HOST_EXE), detached: true, stdio: 'ignore' }).unref();
    console.log('Stream Dock AJAZZ reiniciado');
} else {
    console.warn(`No se encontro ${HOST_EXE} - abri Stream Dock AJAZZ a mano.`);
}
