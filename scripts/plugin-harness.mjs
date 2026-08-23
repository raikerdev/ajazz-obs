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
const CONTEXT = 'harness-context';

/** Pausa entre eventos, para que se lea la respuesta de cada uno. */
const GAP_MS = 350;

/**
 * Que accion probar. Por indice (`--action=1`) o por el ultimo segmento del UUID
 * (`--action=sceneSwitch`). Sin flag, la primera del manifest. Con una sola
 * accion en el manifest esto es casi decorativo, pero queda listo para cuando
 * haya una segunda.
 */
const actionArg = process.argv.find(arg => arg.startsWith('--action='))?.split('=')[1];
const actionIndex = actionArg
    ? Math.max(0, manifest.Actions.findIndex((action, i) =>
        String(i) === actionArg || action.UUID.split('.').pop() === actionArg))
    : 0;
const ACTION = manifest.Actions[actionIndex].UUID;

/** Cada accion tiene su propio Settings de ejemplo — no hay uno generico que sirva para todas. */
const SCRIPTS = {
    sceneSwitch: [
        ['willAppear', { settings: { sceneName: 'Test Scene' }, controller: 'Keypad', coordinates: { column: 0, row: 0 } }],
        // 'Test Scene' no existe en tu OBS real, asi que esto tiene que dar showAlert
        // (o showOk, si por casualidad tenes una escena con ese nombre) segun el
        // log del plugin. Para probar con una escena que sí existe, cambiá este
        // nombre por uno real de tu OBS.
        ['keyUp', { settings: { sceneName: 'Test Scene' } }],
        // El host solo avisa el titulo cuando cambia — nunca en willAppear — asi
        // que esto es lo unico que le hace saber al plugin que hay uno puesto.
        // El primer setImage que sigue tiene que salir en blanco (sin <text>).
        ['titleParametersDidChange', { title: 'Cámara — Escritorio (un título largo de prueba)' }],
        // Y al volver a vaciarlo, se repinta el nombre de la escena de nuevo.
        ['titleParametersDidChange', { title: '' }],
        ['didReceiveSettings', { settings: { sceneName: '' } }]
    ],
    // 'Mic/Aux' es un nombre de ejemplo — cambialo por una fuente de audio real de
    // tu OBS para ver el mute/volumen moverse de verdad; si no existe, el log del
    // plugin va a mostrar el error de OBS y listo, sin romper nada.
    muteToggle: [
        ['willAppear', { settings: { inputName: 'Mic/Aux' }, controller: 'Keypad', coordinates: { column: 0, row: 0 } }],
        ['keyUp', { settings: { inputName: 'Mic/Aux' } }],
        ['didReceiveSettings', { settings: { inputName: '' } }]
    ],
    volumeControl: [
        ['willAppear', { settings: { inputName: 'Mic/Aux' }, controller: 'Knob', coordinates: { column: 0, row: 0 } }],
        // Ticks positivos suben, negativos bajan — VOLUME_STEP_DB por tick (ver plugin/index.js).
        ['dialRotate', { settings: { inputName: 'Mic/Aux' }, ticks: 3 }],
        ['dialRotate', { settings: { inputName: 'Mic/Aux' }, ticks: -1 }],
        // Apretar el dial silencia/reactiva, igual que la tecla de muteToggle.
        ['dialDown', { settings: { inputName: 'Mic/Aux' } }],
        ['didReceiveSettings', { settings: { inputName: '' } }]
    ],
    recordToggle: [
        ['willAppear', { settings: {}, controller: 'Keypad', coordinates: { column: 0, row: 0 } }]
        // A diferencia de las demás, el keyUp de esta acción arranca o para una
        // grabación DE VERDAD en tu OBS y deja un archivo en disco — por eso no
        // está en la secuencia por defecto. Descomentá esto solo cuando quieras
        // probarlo a propósito:
        // ['keyUp', {}]
    ],
    streamToggle: [
        ['willAppear', { settings: {}, controller: 'Keypad', coordinates: { column: 0, row: 0 } }]
        // Ojo, más todavía que con recordToggle: el keyUp de esta acción arranca
        // o para una transmisión DE VERDAD — si tenés un destino configurado en
        // OBS (Twitch, YouTube...), sale al aire de verdad. No lo descomentes
        // sin querer probar exactamente eso:
        // ['keyUp', {}]
    ],
    scenePrevious: [
        ['willAppear', { settings: {}, controller: 'Keypad', coordinates: { column: 0, row: 0 } }],
        ['keyUp', {}]
    ],
    sceneNext: [
        ['willAppear', { settings: {}, controller: 'Keypad', coordinates: { column: 0, row: 0 } }],
        ['keyUp', {}]
    ],
    // 'Test Scene' / 'Test Source' son de ejemplo — cambialos por una escena y
    // una fuente reales de tu OBS para ver la visibilidad moverse de verdad.
    sourceVisibility: [
        ['willAppear', { settings: { sceneName: 'Test Scene', sourceName: 'Test Source' }, controller: 'Keypad', coordinates: { column: 0, row: 0 } }],
        ['keyUp', { settings: { sceneName: 'Test Scene', sourceName: 'Test Source' } }],
        ['didReceiveSettings', { settings: { sceneName: '', sourceName: '' } }]
    ]
};
const SCRIPT = SCRIPTS[ACTION.split('.').pop()] || SCRIPTS[Object.keys(SCRIPTS)[0]];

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
console.log(`Accion: ${ACTION}\n`);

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
