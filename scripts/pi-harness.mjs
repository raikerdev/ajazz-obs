/**
 * Stands in for the Stream Dock host so the property inspector can be worked on
 * in a normal browser, without touching the device.
 *
 *   npm run pi
 *
 * Then open one of the URLs it prints. The page connects by itself — the harness
 * injects the call the host would normally make — and everything the inspector
 * sends back is logged, so you can see exactly what it would persist.
 *
 * Settings are kept in memory per action, so saving and reloading behaves like
 * the real thing.
 *
 * ---------------------------------------------------------------------------
 * LO QUE HAY QUE TOCAR AL HACER TU PLUGIN
 *
 * `reply()`, abajo. Es el unico lugar que sabe de tu plugin: recibe lo que la
 * pantalla manda con `sendToPlugin` y devuelve lo que tu proceso devolveria.
 *
 * **Mantenelo en sintonia con tu `plugin/index.js`.** Si el arnes contesta algo
 * distinto de lo que contesta el plugin de verdad, la pantalla anda aca y falla
 * en el aparato, que es la peor forma de fallar. Ya paso una vez.
 *
 * Si tu plugin habla con una aplicacion externa, este es el lugar para
 * importar su cliente y contestar con datos reales — se puede, y vale mucho la
 * pena: la pantalla se prueba contra lo que de verdad va a recibir.
 * ---------------------------------------------------------------------------
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, dirname, basename } from 'node:path';
import { createRequire } from 'node:module';
import { PLUGIN_DIR, readManifest } from './paths.mjs';

const require = createRequire(join(PLUGIN_DIR, 'plugin', 'package.json'));
const { WebSocketServer } = require('ws');
const { Obs } = require(join(PLUGIN_DIR, 'plugin', 'obs.js'));

// The scene picker talks to the real OBS on this machine, same as the plugin
// process does — no point faking scene names when the real client is one
// `require` away and the connection is auto-discovered anyway.
const obs = new Obs({ info: msg => console.log(`   ${msg}`), error: msg => console.error(`   ${msg}`) });
obs.start();

const PI_ROOT = join(PLUGIN_DIR, 'propertyInspector');
const HTTP_PORT = 8099;
const WS_PORT = 8100;

const manifest = readManifest();

/**
 * Which page each action opens, straight from the manifest — so adding an action
 * needs no edit here. Skips actions with nothing to configure (recordToggle,
 * streamToggle, scenePrevious, sceneNext): they declare no
 * `PropertyInspectorPath` on purpose, and have no page for this harness to serve.
 */
const PAGES = Object.fromEntries(manifest.Actions
    .filter(action => action.PropertyInspectorPath)
    .map(action => [
        action.UUID.split('.').pop(),
        action.PropertyInspectorPath.replace(/^propertyInspector\//, '')
    ]));

const DEFAULT_ACTION = Object.keys(PAGES)[0];

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    // Los archivos de idioma. El charset importa: zh_CN.json es todo multibyte.
    '.json': 'application/json; charset=utf-8'
};

/** Persisted settings, keyed by action — the host's job, faked in memory. */
const settingsByAction = new Map();

/**
 * What the plugin would answer to a `sendToPlugin`, one branch per action —
 * mirrors `plugin/index.js`'s own `sendToPlugin` handlers. Return `undefined`
 * to stay silent, exactly as a plugin that ignores a message would.
 *
 * @param {string} action  last segment of the action UUID
 * @param {object} payload what the inspector sent
 */
async function reply(action, payload) {
    if (action === 'sceneSwitch' && payload?.type === 'getConfig') {
        return {
            type: 'config',
            settings: settingsByAction.get(action) || { sceneName: '', cachedTitle: '' },
            scenes: obs.sceneNames,
            connected: obs.connected
        };
    }
    if ((action === 'muteToggle' || action === 'volumeControl') && payload?.type === 'getConfig') {
        return {
            type: 'config',
            settings: settingsByAction.get(action) || { inputName: '' },
            inputs: obs.inputNames,
            connected: obs.connected
        };
    }
    if (action === 'sourceVisibility') {
        if (payload?.type === 'getConfig') {
            return {
                type: 'config',
                settings: settingsByAction.get(action) || { sceneName: '', sourceName: '' },
                scenes: obs.sceneNames,
                connected: obs.connected
            };
        }
        if (payload?.type === 'getItems') {
            const sceneName = String(payload?.sceneName || '').trim();
            return { type: 'items', sceneName, items: await obs.sceneItems(sceneName) };
        }
    }
    return undefined;
}

/**
 * The host calls the page's entry function once the webview is up. Injecting the
 * same call means you just open a URL instead of pasting anything into a console.
 */
function autoConnect(uuid, action, lang) {
    return `
<script>
  (() => {
    const action = '${uuid}';
    const context = 'harness-${action}';
    const info = JSON.stringify({ application: { language: '${lang}', platform: 'windows', version: '${manifest.Software.MinimumVersion}' } });
    const actionInfo = JSON.stringify({ action, context, payload: { settings: {} } });
    const connect = window.connectMiraBoxSDSocket || window.connectElgatoStreamDeckSocket;
    connect(${WS_PORT}, context, 'registerPropertyInspector', info, actionInfo);
  })();
<\/script>`;
}

createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${HTTP_PORT}`);
    const action = url.searchParams.get('action') || DEFAULT_ACTION;
    // The host reports the app's language; `?lang=` fakes it so the translation
    // can be checked without changing anything on the machine.
    const lang = url.searchParams.get('lang') || 'en';

    // Redirect rather than serve the page at "/": the inspector loads its scripts
    // with relative paths, and from the root they resolve to the wrong folder.
    if (url.pathname === '/') {
        const page = PAGES[action] || PAGES[DEFAULT_ACTION];
        res.writeHead(302, { Location: `/${page}?action=${action}&lang=${lang}` });
        res.end();
        return;
    }

    const path = url.pathname;

    try {
        // The inspector fetches `../../<lang>.json`, which climbs out of the
        // property inspector folder; the browser normalises that to `/en.json`.
        const root = /^\/[^/]+\.json$/.test(path) ? PLUGIN_DIR : PI_ROOT;
        const file = join(root, decodeURIComponent(path));
        let body = await readFile(file);

        if (extname(file) === '.html') {
            const uuid = manifest.Actions.find(a => a.UUID.endsWith(`.${action}`))?.UUID
                || manifest.Actions[0].UUID;
            body = `${body.toString()}\n${autoConnect(uuid, action, lang)}`;
        }

        res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
        res.end(body);
    } catch {
        res.writeHead(404);
        res.end('not found');
    }
}).listen(HTTP_PORT, '127.0.0.1');

const wss = new WebSocketServer({ port: WS_PORT, host: '127.0.0.1' });

/**
 * Open sockets showing a picker, so an OBS state change can push to them
 * live — same gating `plugin/index.js`'s `pushScenesToPi`/`pushInputsToPi` do
 * for the action currently open. `sourceVisibility` gets no live push here
 * either, because the real plugin doesn't push one to it (its scene list is
 * only sent once, in the `getConfig` reply).
 */
const scenePickers = new Set();
const inputPickers = new Set();

for (const event of ['connect', 'disconnect', 'scenes']) {
    obs.on(event, () => {
        const payload = { type: 'scenes', scenes: obs.sceneNames, connected: obs.connected };
        for (const socket of scenePickers) {
            socket.send(JSON.stringify({ event: 'sendToPropertyInspector', payload }));
        }
    });
}

for (const event of ['connect', 'disconnect', 'inputs']) {
    obs.on(event, () => {
        const payload = { type: 'inputs', inputs: obs.inputNames, connected: obs.connected };
        for (const socket of inputPickers) {
            socket.send(JSON.stringify({ event: 'sendToPropertyInspector', payload }));
        }
    });
}

wss.on('connection', socket => {
    let action = DEFAULT_ACTION;

    socket.on('close', () => {
        scenePickers.delete(socket);
        inputPickers.delete(socket);
    });

    socket.on('message', async data => {
        const message = JSON.parse(data.toString());
        const name = message.action?.split('.').pop();
        if (name) action = name;

        switch (message.event) {
            case 'registerPropertyInspector':
                console.log(`\n>> la pantalla se registro como "${message.uuid}"`);
                if (action === 'sceneSwitch') scenePickers.add(socket);
                else if (action === 'muteToggle' || action === 'volumeControl') inputPickers.add(socket);
                break;

            case 'sendToPlugin': {
                console.log(`>> sendToPlugin ${JSON.stringify(message.payload)}`);
                const payload = await reply(action, message.payload);
                if (!payload) break;
                socket.send(JSON.stringify({
                    event: 'sendToPropertyInspector',
                    action: message.action,
                    context: message.context,
                    payload
                }));
                console.log(`<< ${JSON.stringify(payload)}`);
                break;
            }

            case 'setSettings':
                settingsByAction.set(action, message.payload);
                console.log(`>> GUARDA ${JSON.stringify(message.payload)}`);
                break;

            default:
                console.log(`>> ${message.event}`);
        }
    });
});

console.log(`\nArnes listo, simulando al host para ${manifest.Name}.\n`);
for (const name of Object.keys(PAGES)) {
    console.log(`   ${name.padEnd(14)} http://127.0.0.1:${HTTP_PORT}/?action=${name}`);
}
console.log('\n   Agregale &lang=es o &lang=zh_CN para ver la pantalla en ese idioma.');
console.log('\nLo que la pantalla guarde se ve aca abajo. Ctrl+C para salir.');
