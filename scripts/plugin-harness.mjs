/**
 * Drives the plugin process without the device.
 *
 *   npm run plugin
 *
 * Stands in for the host: opens the WebSocket the plugin dials into, launches
 * `plugin/index.js` with the four positional arguments the host passes, sends it
 * a scripted sequence of events, and prints everything it sends back.
 *
 * This is the fastest way to answer "did my action even fire?". A key that does
 * nothing on the device tells you nothing; here you see the `setImage` come back
 * — or not — with the reason in the plugin's own log.
 *
 * Runs the **sources**, not the bundle, so there is nothing to rebuild between
 * runs and nothing gets installed. The real host is not touched at all.
 *
 * ---------------------------------------------------------------------------
 * LO QUE HAY QUE TOCAR: `SCRIPT`, abajo. Es la secuencia de eventos a mandar.
 * Los nombres y la forma del payload son los del protocolo del host — si no
 * estas seguro de uno, esta en la documentacion oficial, en events-received.
 * ---------------------------------------------------------------------------
 */
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { PLUGIN_DIR, readManifest } from './paths.mjs';

const require = createRequire(join(PLUGIN_DIR, 'plugin', 'package.json'));
const { WebSocketServer } = require('ws');

const PORT = 8103;
const manifest = readManifest();
const ACTION = manifest.Actions[0].UUID;
const CONTEXT = 'harness-context';

/** Pausa entre eventos, para que se lea la respuesta de cada uno. */
const GAP_MS = 350;

/**
 * `controller` es lo unico que dice si la accion esta en una tecla o en un dial,
 * y solo viene en `willAppear`. Cambialo a "Knob" para probar la cara del dial.
 */
const CONTROLLER = process.argv.includes('--dial') ? 'Knob' : 'Keypad';

const SCRIPT = [
    ['willAppear', { settings: { label: 'Demo', step: 5 }, controller: CONTROLLER, coordinates: { column: 0, row: 0 } }],
    ['keyUp', { settings: { label: 'Demo', step: 5 } }],
    ['keyUp', { settings: { label: 'Demo', step: 5 } }],
    ['dialRotate', { settings: { label: 'Demo', step: 5 }, ticks: 3, pressed: false }],
    ['dialDown', { settings: { label: 'Demo', step: 5 } }],
    // Sin label la cara tiene que decir que no esta configurada.
    ['didReceiveSettings', { settings: { label: '', step: 5 } }]
];

const info = JSON.stringify({
    application: {
        language: process.env.HARNESS_LANG || 'en',
        platform: 'windows',
        version: manifest.Software.MinimumVersion
    },
    devices: []
});

/** Everything a `<text>` element in the SVG ended up saying. */
function texts(dataUri) {
    const svg = decodeURIComponent(dataUri.replace(/^data:image\/svg\+xml;charset=utf8,/, ''));
    return [...svg.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)]
        .map(match => match[1].trim())
        .filter(Boolean);
}

const wss = new WebSocketServer({ port: PORT, host: '127.0.0.1' });
let sent = 0;

wss.on('connection', socket => {
    console.log('<< el plugin se conecto\n');

    socket.on('message', raw => {
        const message = JSON.parse(raw.toString());
        const image = message.payload?.image;
        // Una imagen es un data URI larguisimo y mirarlo no dice nada. Lo que
        // importa es que texto quedo dibujado, asi que se extrae eso.
        const summary = image
            ? `setImage → texto: ${texts(image).join(' · ') || '(ninguno)'}`
            : `${message.event} ${JSON.stringify(message.payload ?? {})}`;
        console.log(`<< ${summary}`);
    });

    const next = () => {
        if (sent >= SCRIPT.length) {
            console.log('\nSecuencia terminada. Ctrl+C para salir.');
            return;
        }
        const [event, payload] = SCRIPT[sent++];
        console.log(`\n>> ${event}`);
        socket.send(JSON.stringify({ event, action: ACTION, context: CONTEXT, device: 'harness', payload }));
        setTimeout(next, GAP_MS);
    };
    setTimeout(next, GAP_MS);
});

console.log(`Lanzando ${manifest.Name} contra un host simulado en el puerto ${PORT}`);
console.log(`Accion: ${ACTION}  ·  superficie: ${CONTROLLER === 'Knob' ? 'dial' : 'tecla'}\n`);

// Los argumentos son posicionales y asi los lee utils/plugin.js: argv[3] port,
// argv[5] pluginUUID, argv[7] registerEvent, argv[9] info.
const child = spawn(process.execPath, [
    join(PLUGIN_DIR, 'plugin', 'index.js'),
    '-port', String(PORT),
    '-pluginUUID', 'harness-uuid',
    '-registerEvent', 'registerPlugin',
    '-info', info
], { cwd: PLUGIN_DIR, stdio: ['ignore', 'inherit', 'inherit'] });

child.on('exit', code => {
    console.log(`\nEl proceso del plugin termino con codigo ${code}.`);
    process.exit(code ?? 0);
});

process.on('SIGINT', () => {
    child.kill();
    process.exit(0);
});
