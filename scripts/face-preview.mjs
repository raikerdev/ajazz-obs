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
        { label: 'Counter', value: 0, max: 100 },
        { label: 'Counter', value: 7, max: 100 },
        { label: 'Un nombre largo', value: 42, max: 100 },
        { label: 'Counter', value: 100, max: 100 }
    ];

    sections.push(['Tecla — cuadrada, 144x144',
        samples.map(s => card(R.counterFace(s, 'key'), `${s.value}`)).join('')]);

    sections.push(['Dial — la franja sobre el encoder, 200x100',
        samples.map(s => card(R.counterFace(s, 'dial'), `${s.value}`, true)).join('')]);

    sections.push(['Sin configurar', [
        card(R.unconfiguredFace('Not set', 'key'), 'tecla'),
        card(R.unconfiguredFace('Not set', 'dial'), 'dial', true)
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
