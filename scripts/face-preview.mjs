/**
 * Renders every key face in a browser, at the size the device actually shows
 * them.
 *
 *   npm run faces
 *
 * The renderer is re-read on every request, so editing `render/keyFace.js` and
 * refreshing is enough — no rebuild, no device. This is for judging the artwork;
 * to see it on the device itself use `npm run dev:on`.
 *
 * If the renderer does not compile, the page shows the stack instead of dying.
 *
 * ---------------------------------------------------------------------------
 * LO QUE HAY QUE TOCAR: `buildPage()`. Una seccion por cara y por estado que
 * quieras mirar de un golpe — sobre todo los feos, que son los que nadie mira
 * hasta que aparecen en el aparato.
 * ---------------------------------------------------------------------------
 */
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { PLUGIN_DIR, RENDERER, readManifest } from './paths.mjs';

const require = createRequire(join(PLUGIN_DIR, 'plugin', 'package.json'));
const PORT = 8102;
const manifest = readManifest();

/** Fresh copy of the renderer, so a save is visible on the next refresh. */
function loadRenderer() {
    delete require.cache[RENDERER];
    return require(RENDERER);
}

const card = (svg, caption, wide) =>
    `<figure class="${wide ? 'wide' : 'square'}">${svg}<figcaption>${caption}</figcaption></figure>`;

function buildPage() {
    const R = loadRenderer();
    const sections = [];

    const samples = [
        { text: 'Gameplay', active: true, connected: true, caption: 'al aire' },
        { text: 'Just Chatting', active: false, connected: true, caption: 'configurada' },
        { text: '[Screen][H] Just Chatting With Friends', active: false, connected: true, caption: 'nombre largo, 3 líneas' },
        { text: 'Gameplay', active: true, connected: false, caption: 'OBS desconectado' },
        { text: '', active: true, connected: true, caption: 'con título nativo (en blanco a propósito)' }
    ];

    sections.push(['Selector de escena — tecla cuadrada, 144x144',
        samples.map(s => card(R.sceneKeyFace(s), s.caption)).join('')]);

    const muteSamples = [
        { text: 'Mic/Aux', muted: false, connected: true, caption: 'con audio' },
        { text: 'Mic/Aux', muted: true, connected: true, caption: 'silenciada' },
        { text: 'Mic/Aux', muted: false, connected: false, caption: 'OBS desconectado' },
        { text: '', muted: true, connected: true, caption: 'con título nativo (en blanco a propósito)' }
    ];
    sections.push(['Silenciar fuente — tecla cuadrada, 144x144',
        muteSamples.map(s => card(R.muteKeyFace(s), s.caption)).join('')]);

    const volumeSamples = [
        { label: 'Mic/Aux', db: -12, muted: false, connected: true, mutedText: 'Muted', caption: '-12 dB' },
        { label: 'Mic/Aux', db: -12, muted: true, connected: true, mutedText: 'Muted', caption: 'silenciada' },
        { label: 'Desktop Audio', db: -45, muted: false, connected: true, mutedText: 'Muted', caption: 'volumen bajo, -45 dB' },
        // Por encima de 0dB el gauge se queda lleno en vez de desbordar — era acá donde
        // se rompía visualmente antes de clamparse `fraction` dentro de gauge().
        { label: 'Mic/Aux', db: 12, muted: false, connected: true, mutedText: 'Muted', caption: 'boost, +12 dB (antes rompía el dial)' },
        { label: 'Mic/Aux', db: -95.8, muted: false, connected: true, mutedText: 'Muted', caption: 'casi al piso, -95.8 dB' },
        { label: 'Mic/Aux', db: 0, muted: false, connected: false, mutedText: 'Muted', caption: 'OBS desconectado' }
    ];
    sections.push(['Control de volumen — tira de dial, 200x100',
        volumeSamples.map(s => card(R.volumeDialFace(s), s.caption, true)).join('')]);

    const recordSamples = [
        { text: 'Record', active: false, connected: true, caption: 'parada' },
        { text: 'Recording', active: true, connected: true, caption: 'grabando' },
        { text: 'Record', active: false, connected: false, caption: 'OBS desconectado' }
    ];
    sections.push(['Grabar — tecla cuadrada, 144x144',
        recordSamples.map(s => card(R.recordKeyFace(s), s.caption)).join('')]);

    const streamSamples = [
        { text: 'Stream', active: false, connected: true, caption: 'parado' },
        { text: 'Live', active: true, connected: true, caption: 'en vivo' },
        { text: 'Stream', active: false, connected: false, caption: 'OBS desconectado' }
    ];
    sections.push(['Transmitir — tecla cuadrada, 144x144',
        streamSamples.map(s => card(R.streamKeyFace(s), s.caption)).join('')]);

    const sceneStepSamples = [
        { text: 'Just Chatting', next: true, connected: true, caption: 'siguiente' },
        { text: 'Gameplay', next: false, connected: true, caption: 'anterior' },
        { text: '', next: true, connected: true, caption: 'sin nombre de escena aún' },
        { text: 'Just Chatting', next: true, connected: false, caption: 'OBS desconectado' }
    ];
    sections.push(['Escena anterior/siguiente — tecla cuadrada, 144x144',
        sceneStepSamples.map(s => card(R.sceneStepFace(s), s.caption)).join('')]);

    sections.push(['Sin configurar', [
        card(R.unconfiguredFace('Not set'), 'tecla')
    ].join('')]);

    sections.push(['Calibracion — para medir la proporcion real del panel', [
        card(R.calibrationFace('key'), 'tecla'),
        card(R.calibrationFace('dial'), 'dial', true)
    ].join('')]);

    return `<!doctype html><meta charset="utf-8"><title>Caras — ${manifest.Name}</title>
<style>
  body { background:#1b1b1b; color:#ddd; font-family:sans-serif; padding:16px; margin:0 }
  h2 { font-size:13px; color:#9aa; font-weight:normal; margin:22px 0 8px }
  .row { display:flex; gap:14px; flex-wrap:wrap }
  figure { margin:0; text-align:center }
  figcaption { font-size:10px; color:#889; margin-top:4px }
  .wide svg { width:200px; height:100px; display:block }
  .square svg { width:100px; height:100px; display:block }
  footer { margin-top:28px; font-size:11px; color:#667 }
</style>
${sections.map(([title, html]) => `<h2>${title}</h2><div class="row">${html}</div>`).join('')}
<footer>Editá plugin/render/keyFace.js y recargá.</footer>`;
}

createServer((_, res) => {
    try {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(buildPage());
    } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(`El renderer no compila:\n\n${err.stack}`);
    }
}).listen(PORT, '127.0.0.1');

console.log(`\nCaras en http://127.0.0.1:${PORT}/`);
console.log('Editá plugin/render/keyFace.js y recargá la pagina. Ctrl+C para salir.');
