/**
 * Draws the marketing images for the AJAZZ store listing.
 *
 *   npm run store            imagenes en ingles
 *   npm run store -- --lang=zh
 *   npm run store -- --lang=all
 *
 * La ficha pide 16:9, asi que salen en 1920x1080. El avatar 480x480 **no** se
 * hace aca: sale de `npm run icons`, porque es la misma marca que el icono del
 * plugin y no tiene sentido mantener dos dibujos.
 *
 * Dos decisiones que valen la pena conservar al adaptarlo:
 *
 * 1. **Las teclas son las de verdad.** Las caras salen de
 *    `plugin/render/keyFace.js`, el mismo modulo que dibuja lo que se ve en el
 *    aparato. Si el diseño cambia, estas imagenes cambian con el; no hay una
 *    maqueta que se pueda quedar vieja.
 * 2. **La pantalla de configuracion tambien.** Se lee el `index.html` real y se
 *    le inyectan nada mas los valores que en vivo pone el plugin. El CSS viene
 *    tal cual del archivo, asi que no puede desincronizarse.
 *
 * Rasteriza con el Chrome o el Edge que ya esta instalado, en modo headless. No
 * se agrega ninguna dependencia por esto.
 *
 * ---------------------------------------------------------------------------
 * LO QUE HAY QUE TOCAR: `COPY` (los textos), las caras que arma cada imagen, y
 * `PANEL_EDITS` si tu pantalla de configuracion tiene otros campos.
 * ---------------------------------------------------------------------------
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { PLUGIN_DIR, ROOT_DIR, RENDERER, readManifest } from './paths.mjs';

const require = createRequire(join(PLUGIN_DIR, 'plugin', 'package.json'));
const face = require(RENDERER);

const manifest = readManifest();
const OUT_ROOT = join(ROOT_DIR, 'store');
const WIDTH = 1920;
const HEIGHT = 1080;

/** Which inspector to photograph, and what to fill it with. */
const PANEL_PAGE = manifest.Actions[0].PropertyInspectorPath;
const PANEL_SCENES = ['Starting Soon', 'Gameplay', 'Just Chatting', 'BRB'];
const PANEL_EDITS = [
    ['<select class="form-select" id="sceneSelect"></select>',
        `<select class="form-select" id="sceneSelect">${PANEL_SCENES
            .map(name => `<option${name === 'Gameplay' ? ' selected' : ''}>${name}</option>`).join('')}</select>`]
];

// ---------------------------------------------------------------------------
// El navegador que rasteriza
// ---------------------------------------------------------------------------

const CANDIDATES = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe'
].filter(Boolean);

const BROWSER = CANDIDATES.find(path => existsSync(path));
if (!BROWSER) {
    console.error('No encontre Chrome ni Edge para rasterizar.');
    console.error('Pasa la ruta con la variable de entorno CHROME_PATH.');
    process.exit(1);
}

const SCRATCH = join(tmpdir(), 'streamdock-store-images');
mkdirSync(SCRATCH, { recursive: true });

function shoot(html, outPath) {
    const page = join(SCRATCH, 'page.html');
    writeFileSync(page, html, 'utf-8');
    execFileSync(BROWSER, [
        '--headless',
        '--disable-gpu',
        '--hide-scrollbars',
        '--force-device-scale-factor=1',
        // Le da tiempo a que asiente el layout sin quedarse esperando de mas.
        '--virtual-time-budget=3000',
        `--window-size=${WIDTH},${HEIGHT}`,
        `--screenshot=${outPath}`,
        `file:///${page.replace(/\\/g, '/')}`
    ], { stdio: 'pipe' });

    if (!existsSync(outPath)) throw new Error(`no se genero ${outPath}`);
}

// ---------------------------------------------------------------------------
// Textos. Reemplazalos por los tuyos.
// ---------------------------------------------------------------------------

const COPY = {
    en: {
        eyebrow: 'STREAM DOCK PLUGIN',
        title: manifest.Name,
        tagline: 'One line that says what it does, and why someone would want it.',
        chips: ['Windows', 'Free and open source'],

        actionsTitle: 'What it does',
        actionsSub: 'Drag it onto a key, pick a scene, done.',
        captions: ['Live now', 'Configured', 'Before setup'],

        setupTitle: 'Setup is one panel.',
        setupSub: 'Choosing saves — there is no save button.',
        setupPoints: [
            'Say something true about how little there is to configure.',
            'Say what the key shows while it runs.',
            'Say what happens when things go wrong.'
        ]
    },

    zh: {
        eyebrow: 'STREAM DOCK 插件',
        title: manifest.Name,
        tagline: '一句话说明它做什么，以及为什么有人会需要它。',
        chips: ['Windows', '免费开源'],

        actionsTitle: '它能做什么',
        actionsSub: '拖到按键上，选一个场景，就可以用了。',
        captions: ['正在直播', '已配置', '配置之前'],

        setupTitle: '配置只有一个面板。',
        setupSub: '选中即保存，没有保存按钮。',
        setupPoints: [
            '写一句关于配置有多简单的实话。',
            '写清楚运行时按键上会显示什么。',
            '写清楚出问题时会发生什么。'
        ]
    }
};

// ---------------------------------------------------------------------------
// La pagina
// ---------------------------------------------------------------------------

const CSS = `
  * { box-sizing: border-box; }
  body {
    margin: 0; width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden;
    background: #0e0f13; color: #fff;
    font-family: "Segoe UI", "Microsoft YaHei", system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  /* Dos luces frias detras de todo, para que el fondo no sea un plano muerto. */
  .glow { position: absolute; border-radius: 50%; filter: blur(180px); opacity: .55; }
  .glow.a { width: 900px; height: 900px; left: -220px; top: -320px; background: #3a46c8; }
  .glow.b { width: 800px; height: 800px; right: -260px; bottom: -340px; background: #16736f; }

  /* Centrado vertical: el contenido de cada imagen ocupa lo que ocupa, y no hay
     forma de anclarlo arriba que no deje media imagen vacia. */
  .stage {
    position: relative; width: 100%; height: 100%; padding: 88px 104px;
    display: flex; flex-direction: column; justify-content: center;
  }
  .head { margin-bottom: 74px; }
  .mark { position: absolute; right: 104px; top: 88px; width: 168px; opacity: .95; }

  .eyebrow { font-size: 22px; letter-spacing: .42em; color: #8fa0ff; font-weight: 600; margin-bottom: 26px; }
  h1 { font-size: 104px; line-height: 1; margin: 0 0 26px; font-weight: 800; letter-spacing: -.02em; }
  h2 { font-size: 68px; line-height: 1.1; margin: 0 0 18px; font-weight: 800; letter-spacing: -.015em; }
  .sub { font-size: 30px; line-height: 1.45; color: #b9c0cf; margin: 0; max-width: 1100px; }

  .chips { display: flex; gap: 16px; }
  .chip {
    font-size: 22px; color: #cfd6e6; padding: 12px 24px; border-radius: 999px;
    border: 1px solid rgba(255,255,255,.16); background: rgba(255,255,255,.05);
  }

  .face { filter: drop-shadow(0 22px 46px rgba(0,0,0,.6)); }
  .face svg { display: block; width: 100%; height: auto; border-radius: 14px; }

  .caption { font-size: 24px; color: #98a1b3; margin-top: 22px; text-align: center; }

  ul.points { margin: 0; padding: 0; list-style: none; }
  ul.points li {
    font-size: 28px; line-height: 1.4; color: #cfd6e6; margin-bottom: 30px;
    padding-left: 42px; position: relative;
  }
  ul.points li::before {
    content: ""; position: absolute; left: 0; top: 14px;
    width: 16px; height: 16px; border-radius: 50%; background: #2DBEB9;
  }

  .row { display: flex; align-items: flex-start; }
  .footer { position: absolute; left: 104px; bottom: 68px; }
`;

/**
 * `before` va **antes** del CSS de la pagina. Ahi entra Bootstrap, que trae su
 * propio reboot: puesto despues le pisaba los tamaños a los titulos.
 */
function page(body, { before = '', after = '' } = {}) {
    return `<!doctype html><html><head><meta charset="utf-8">
<style>${before}</style><style>${CSS}</style><style>${after}</style></head>
<body><div class="glow a"></div><div class="glow b"></div>
<div class="stage">${body}</div></body></html>`;
}

/** La marca, para la esquina de la portada. La genera `npm run icons`. */
function markImage() {
    const file = join(OUT_ROOT, 'product-avatar.png');
    if (!existsSync(file)) return '';
    return `<img class="mark" src="data:image/png;base64,${readFileSync(file).toString('base64')}" alt="">`;
}

/** Mete una cara al ancho pedido; el SVG trae su propia proporcion. */
function tile(svg, width) {
    return `<div class="face" style="width:${width}px">${svg}</div>`;
}

// ---------------------------------------------------------------------------
// Las imagenes
// ---------------------------------------------------------------------------

function hero(copy) {
    return page(`
    ${markImage()}
    <div class="head">
      <div class="eyebrow">${copy.eyebrow}</div>
      <h1>${copy.title}</h1>
      <p class="sub" style="max-width:1080px">${copy.tagline}</p>
    </div>
    <div class="row" style="gap:52px; align-items:center">
      ${tile(face.sceneKeyFace({ name: 'Gameplay', active: true, connected: true }), 320)}
      ${tile(face.sceneKeyFace({ name: 'Just Chatting', active: false, connected: true }), 320)}
      ${tile(face.sceneKeyFace({ name: 'BRB', active: false, connected: true }), 320)}
    </div>
    <div class="footer">
      <div class="chips">${copy.chips.map(c => `<div class="chip">${c}</div>`).join('')}</div>
    </div>
  `);
}

function actions(copy) {
    const cards = [
        [face.sceneKeyFace({ name: 'Gameplay', active: true, connected: true }), 300, false],
        [face.sceneKeyFace({ name: 'Just Chatting', active: false, connected: true }), 300, false],
        [face.unconfiguredFace('Not set'), 300, false]
    ].map(([svg, width], i) => `
      <div style="width:${width}px">
        ${tile(svg, width)}
        <div class="caption">${copy.captions[i]}</div>
      </div>`).join('');

    return page(`
    <div class="head">
      <h2>${copy.actionsTitle}</h2>
      <p class="sub">${copy.actionsSub}</p>
    </div>
    <div class="row" style="gap:60px; align-items:center">${cards}</div>
  `);
}

/**
 * Arma la pantalla de configuracion a partir del `index.html` real.
 *
 * Cada reemplazo se verifica: si el markup cambia y alguno deja de aplicar,
 * conviene enterarse aca y no mirando una imagen equivocada en la tienda.
 */
function settingsPanel(lang) {
    const html = readFileSync(join(PLUGIN_DIR, PANEL_PAGE), 'utf-8');
    const bootstrap = readFileSync(join(PLUGIN_DIR, 'propertyInspector', 'utils', 'bootstrap.min.css'), 'utf-8');

    const styleMatch = html.match(/<style>[\s\S]*?<\/style>/);
    const start = html.indexOf('<div class="sdpi-wrapper">');
    const end = html.indexOf('<script src=');
    if (!styleMatch || start < 0 || end < 0) throw new Error('no pude leer la pantalla de configuracion');

    let markup = html.slice(start, end).trim();

    // El `body {}` de la pantalla no puede pisar el de la imagen.
    const style = styleMatch[0].replace('body {', '.panel {');
    if (style === styleMatch[0]) throw new Error('la pantalla ya no define body {}');

    for (const [from, to] of PANEL_EDITS) {
        if (!markup.includes(from)) throw new Error(`la pantalla ya no contiene: ${from}`);
        markup = markup.replace(from, to);
    }

    const strings = JSON.parse(
        readFileSync(join(PLUGIN_DIR, lang === 'zh' ? 'zh_CN.json' : 'en.json'), 'utf-8')
    ).Localization;

    markup = markup.replace(
        '<div id="status" class="status">Connecting...</div>',
        `<div id="status" class="status">${strings['Connected to OBS.']}</div>`
    );

    // El resto del texto estatico se traduce igual que lo haria el SDK: nodo de
    // texto completo contra clave completa.
    if (lang === 'zh') {
        for (const [key, value] of Object.entries(strings)) {
            markup = markup.split(`>${key}<`).join(`>${value}<`);
        }
    }

    return { markup, css: `${bootstrap}\n${style.replace(/<\/?style>/g, '')}` };
}

function setup(copy, lang) {
    const panel = settingsPanel(lang);

    return page(`
    <div class="head">
      <h2>${copy.setupTitle}</h2>
      <p class="sub">${copy.setupSub}</p>
    </div>
    <div class="row" style="gap:130px; align-items:center">
      <div class="panel-frame"><div class="panel">${panel.markup}</div></div>
      <ul class="points" style="max-width:760px">
        ${copy.setupPoints.map(p => `<li>${p}</li>`).join('')}
      </ul>
    </div>
  `, {
        before: panel.css,
        after: `
    .panel-frame {
      border-radius: 18px; overflow: hidden; width: 620px;
      box-shadow: 0 30px 70px rgba(0,0,0,.6);
      border: 1px solid rgba(255,255,255,.10);
    }
    /* La pantalla real mide poco mas de 300px de ancho: se amplia para que se lea. */
    .panel { zoom: 1.9; padding: 14px 16px 18px; }
  `
    });
}

// ---------------------------------------------------------------------------

const IMAGES = [
    ['1-hero', hero],
    ['2-actions', actions],
    ['3-setup', setup]
];

const requested = (process.argv.find(arg => arg.startsWith('--lang=')) || '--lang=en').split('=')[1];
const langs = requested === 'all' ? ['en', 'zh'] : [requested];

for (const lang of langs) {
    const copy = COPY[lang];
    if (!copy) {
        console.error(`Idioma desconocido: ${lang}. Hay en, zh y all.`);
        process.exit(1);
    }

    const dir = join(OUT_ROOT, lang);
    mkdirSync(dir, { recursive: true });
    console.log(`\n${lang}:`);

    for (const [name, build] of IMAGES) {
        const out = join(dir, `${name}.png`);
        shoot(build(copy, lang), out);
        console.log(`   ${name}.png  ${(statSync(out).size / 1024).toFixed(0)} KB`);
    }
}

console.log(`\nListo. ${WIDTH}x${HEIGHT} (16:9) en ${OUT_ROOT}`);
console.log('El avatar 480x480 sale de "npm run icons", en store/product-avatar.png');
