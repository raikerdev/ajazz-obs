/**
 * Draws the plugin's PNG icons from scratch — no image dependencies.
 *
 * Shapes are defined as coverage functions over a unit square and rasterised
 * with 4x4 supersampling, which is what gives the edges their antialiasing.
 * Run with: node scripts/gen-icons.mjs
 */
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { PLUGIN_DIR, ROOT_DIR } from './paths.mjs';

// ---------------------------------------------------------------------------
// Minimal PNG writer (RGBA, 8 bit, no interlacing)
// ---------------------------------------------------------------------------

const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        table[n] = c >>> 0;
    }
    return table;
})();

function crc32(buf) {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
    const typeBuf = Buffer.from(type, 'ascii');
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(size, pixels) {
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(size, 0);
    ihdr.writeUInt32BE(size, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // colour type: RGBA
    const rowLen = size * 4;
    const raw = Buffer.alloc((rowLen + 1) * size);
    for (let y = 0; y < size; y++) {
        const rowStart = y * (rowLen + 1);
        raw[rowStart] = 0; // filter: none
        pixels.copy(raw, rowStart + 1, y * rowLen, (y + 1) * rowLen);
    }
    return Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        chunk('IHDR', ihdr),
        chunk('IDAT', deflateSync(raw, { level: 9 })),
        chunk('IEND', Buffer.alloc(0))
    ]);
}

// ---------------------------------------------------------------------------
// Geometry helpers, all in a unit square where (0,0) is the top-left corner
// ---------------------------------------------------------------------------

const dist = (x, y, cx, cy) => Math.hypot(x - cx, y - cy);

/** Distance from a point to a line segment — the basis for every rounded stroke. */
function segmentDist(x, y, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / lenSq));
    return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}

const circle = (x, y, cx, cy, r) => dist(x, y, cx, cy) <= r;
const ring = (x, y, cx, cy, r, halfWidth) => Math.abs(dist(x, y, cx, cy) - r) <= halfWidth;
const capsule = (x, y, x1, y1, x2, y2, halfWidth) => segmentDist(x, y, x1, y1, x2, y2) <= halfWidth;

/** Inside when the point is within `radius` of the rect shrunk by `radius` on every side. */
function roundedRect(x, y, left, top, right, bottom, radius) {
    const cx = Math.min(Math.max(x, left + radius), right - radius);
    const cy = Math.min(Math.max(y, top + radius), bottom - radius);
    return dist(x, y, cx, cy) <= radius;
}

/** `deg` measured clockwise from twelve o'clock, same convention as `plugin/render/keyFace.js`. */
function polar(cx, cy, r, deg) {
    const rad = (deg * Math.PI) / 180;
    return [cx + r * Math.sin(rad), cy - r * Math.cos(rad)];
}

function triSign(px, py, ax, ay, bx, by) {
    return (px - bx) * (ay - by) - (ax - bx) * (py - by);
}

/** Point-in-triangle, for the aperture blades — a coverage function is just this plus a shape. */
function triangle(x, y, [ax, ay], [bx, by], [cx, cy]) {
    const d1 = triSign(x, y, ax, ay, bx, by);
    const d2 = triSign(x, y, bx, by, cx, cy);
    const d3 = triSign(x, y, cx, cy, ax, ay);
    const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
    const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
    return !(hasNeg && hasPos);
}

// ---------------------------------------------------------------------------
// Rasteriser
// ---------------------------------------------------------------------------

const WHITE = [255, 255, 255];
const TEAL = [45, 190, 185];
const DARK = [38, 40, 46];
const RED = [226, 78, 78];

/** The two ends of the brand plate's gradient. */
const INDIGO = [82, 96, 236];
const DEEP = [30, 36, 108];

/**
 * A linear gradient between two colours, as a colour function.
 * `t` runs 0..1 down the diagonal, which reads as light coming from the top-left.
 */
function gradient(from, to) {
    return (x, y) => {
        const t = Math.min(1, Math.max(0, (x + y) / 2));
        return [from[0] + (to[0] - from[0]) * t,
            from[1] + (to[1] - from[1]) * t,
            from[2] + (to[2] - from[2]) * t];
    };
}

/** Standard source-over compositing, with both colours premultiplied on the fly. */
function over(dst, src, srcAlpha) {
    const outAlpha = srcAlpha + dst[3] * (1 - srcAlpha);
    if (outAlpha === 0) return [0, 0, 0, 0];
    return [
        (src[0] * srcAlpha + dst[0] * dst[3] * (1 - srcAlpha)) / outAlpha,
        (src[1] * srcAlpha + dst[1] * dst[3] * (1 - srcAlpha)) / outAlpha,
        (src[2] * srcAlpha + dst[2] * dst[3] * (1 - srcAlpha)) / outAlpha,
        outAlpha
    ];
}

/**
 * `layers` is an ordered list of `[colour, coverageFn]`, painted back to front.
 * A coverage function returns true when the point is inside that layer's shape.
 */
function render(size, layers, samples = 4) {
    const pixels = Buffer.alloc(size * size * 4);
    for (let py = 0; py < size; py++) {
        for (let px = 0; px < size; px++) {
            let r = 0, g = 0, b = 0, a = 0;
            for (let sy = 0; sy < samples; sy++) {
                for (let sx = 0; sx < samples; sx++) {
                    const x = (px + (sx + 0.5) / samples) / size;
                    const y = (py + (sy + 0.5) / samples) / size;
                    let sample = [0, 0, 0, 0];
                    for (const [colour, inside, alpha = 1] of layers) {
                        // A colour may be a function of position, which is how gradients work.
                        if (inside(x, y)) {
                            sample = over(sample, typeof colour === 'function' ? colour(x, y) : colour, alpha);
                        }
                    }
                    r += sample[0] * sample[3];
                    g += sample[1] * sample[3];
                    b += sample[2] * sample[3];
                    a += sample[3];
                }
            }
            const total = samples * samples;
            const offset = (py * size + px) * 4;
            // Un-premultiply back to straight alpha for the PNG.
            pixels[offset] = a ? r / a : 0;
            pixels[offset + 1] = a ? g / a : 0;
            pixels[offset + 2] = a ? b / a : 0;
            pixels[offset + 3] = (a / total) * 255;
        }
    }
    return pixels;
}

// ---------------------------------------------------------------------------
// The icons
// ---------------------------------------------------------------------------

/**
 * Backing plate for the action icons. Without it a white glyph on transparent
 * disappears against the light backgrounds of the app's own action list, even
 * though it reads fine on the black key face of the device.
 */
const PLATE = [DARK, (x, y) => roundedRect(x, y, 0.02, 0.02, 0.98, 0.98, 0.20)];

/**
 * The scene-switch action's icon: a screen with a "go live" play mark on it —
 * what pressing the key actually does, not an abstract glyph.
 *
 * The vocabulary is small on purpose — `circle`, `ring`, `capsule`,
 * `roundedRect` and `triangle` cover most glyphs, and anything you can express
 * as "is this point inside?" works. Look at the result with `npm run icons`; a
 * glyph that reads at 72px usually survives the action list too.
 */
const SCENE_SWITCH = [
    PLATE,
    // Bezel, then the screen itself inset inside it.
    [WHITE, (x, y) => roundedRect(x, y, 0.16, 0.20, 0.84, 0.68, 0.06)],
    [DARK, (x, y) => roundedRect(x, y, 0.205, 0.245, 0.795, 0.635, 0.04)],
    [TEAL, (x, y) => roundedRect(x, y, 0.22, 0.26, 0.78, 0.62, 0.035)],
    // Stand, so it reads as a monitor and not a plain rectangle.
    [WHITE, (x, y) => capsule(x, y, 0.5, 0.68, 0.5, 0.78, 0.028)],
    [WHITE, (x, y) => roundedRect(x, y, 0.38, 0.80, 0.62, 0.85, 0.02)],
    // The play mark: "this is the scene that goes live".
    [WHITE, (x, y) => triangle(x, y, [0.415, 0.345], [0.415, 0.535], [0.605, 0.44])]
];

/**
 * The mute-toggle action's icon: a microphone with a stand, crossed out — the
 * slash is what says "muted" rather than just "this is audio". Red is only
 * used here and in the matching key face (`plugin/render/keyFace.js`'s
 * `MUTED`), so a glance at either tells you the same thing.
 */
const MUTE_TOGGLE = [
    PLATE,
    // Mic body, then a stand: the lower half of a ring plus a stem and a base.
    [WHITE, (x, y) => roundedRect(x, y, 0.40, 0.16, 0.60, 0.52, 0.10)],
    [WHITE, (x, y) => ring(x, y, 0.5, 0.50, 0.16, 0.022) && y >= 0.50],
    [WHITE, (x, y) => capsule(x, y, 0.5, 0.66, 0.5, 0.78, 0.022)],
    [WHITE, (x, y) => capsule(x, y, 0.36, 0.80, 0.64, 0.80, 0.022)],
    [RED, (x, y) => capsule(x, y, 0.20, 0.18, 0.80, 0.82, 0.05)]
];

/** Where the volume-control action's pointer rests: partway round, not centred — this is a dial you turn. */
const VOLUME_POINTER = polar(0.5, 0.5, 0.23, 55);

/**
 * The volume-control action's icon: a knob with a pointer, since this action
 * only ever lives on a `"Knob"` controller — the glyph says "turn me", not
 * "press me", at a glance in the action list.
 */
const VOLUME_CONTROL = [
    PLATE,
    [WHITE, (x, y) => circle(x, y, 0.5, 0.5, 0.32)],
    [DARK, (x, y) => circle(x, y, 0.5, 0.5, 0.26)],
    [WHITE, (x, y) => capsule(x, y, 0.5, 0.5, VOLUME_POINTER[0], VOLUME_POINTER[1], 0.035)],
    [TEAL, (x, y) => circle(x, y, 0.5, 0.5, 0.05)]
];

/**
 * The record-toggle action's icon: a plain red dot in a ring — the same glyph
 * every recording app uses, on purpose. No reason to invent a new one where a
 * universal symbol already says it.
 */
const RECORD_TOGGLE = [
    PLATE,
    [WHITE, (x, y) => ring(x, y, 0.5, 0.5, 0.30, 0.045)],
    [RED, (x, y) => circle(x, y, 0.5, 0.5, 0.20)]
];

/**
 * The stream-toggle action's icon: a broadcast dot with two signal waves
 * radiating upward — the "on air" glyph, distinct from the record dot even
 * though both use the same red, since a plain dot-in-ring would read as
 * "record" twice on the action list.
 */
const STREAM_TOGGLE = [
    PLATE,
    [WHITE, (x, y) => ring(x, y, 0.5, 0.66, 0.34, 0.035) && y <= 0.66],
    [WHITE, (x, y) => ring(x, y, 0.5, 0.66, 0.20, 0.035) && y <= 0.66],
    [RED, (x, y) => circle(x, y, 0.5, 0.66, 0.08)]
];

/**
 * The previous/next-scene actions' icons: a plain chevron, same shape as the
 * one `render/sceneStepFace()` draws on the key itself — one glyph, two
 * directions, mirrored around the centre rather than drawn twice by hand.
 */
const SCENE_NEXT = [
    PLATE,
    [WHITE, (x, y) => capsule(x, y, 0.36, 0.30, 0.62, 0.50, 0.055)],
    [WHITE, (x, y) => capsule(x, y, 0.36, 0.70, 0.62, 0.50, 0.055)]
];
const SCENE_PREVIOUS = [
    PLATE,
    [WHITE, (x, y) => capsule(x, y, 0.64, 0.30, 0.38, 0.50, 0.055)],
    [WHITE, (x, y) => capsule(x, y, 0.64, 0.70, 0.38, 0.50, 0.055)]
];

/**
 * The source-visibility action's icon: the standard "eye" — same shorthand
 * OBS's own Sources panel uses for show/hide. The lens shape is the
 * intersection of two circles offset vertically, rather than a dedicated
 * lens primitive: `circle && circle` is enough.
 */
const SOURCE_VISIBILITY = [
    PLATE,
    [WHITE, (x, y) => circle(x, y, 0.5, 0.24, 0.34) && circle(x, y, 0.5, 0.76, 0.34)],
    [DARK, (x, y) => circle(x, y, 0.5, 0.5, 0.12)],
    [TEAL, (x, y) => circle(x, y, 0.5, 0.5, 0.055)]
];

/**
 * The brand mark: a three-blade aperture/iris, the same visual shorthand OBS's
 * own logo uses for "this is a camera/recording tool" — drawn from scratch in
 * this plugin's own gradient and teal accent rather than reusing OBS's actual
 * mark, so it reads as "works with OBS", not as OBS's own icon.
 *
 * Three overlapping triangular blades swept clockwise around the centre, on
 * the brand's gradient plate. Drawn from the same primitives as everything
 * else, so the one design serves three sizes at once — 48px for the category,
 * 128px for the plugin and 480px for the store avatar — with no separate
 * artwork to keep in step. Solid blades were chosen over a thin outline
 * because anything more detailed disappears at 48px.
 *
 * @param {number} inset margin around the plate; the app's action list needs the
 *                       breathing room, the store avatar wants the frame filled
 */
function mark({ inset = 0.06, radius = 0.22 } = {}) {
    const cx = 0.5, cy = 0.5;
    const layers = [
        [gradient(INDIGO, DEEP), (x, y) => roundedRect(x, y, inset, inset, 1 - inset, 1 - inset, radius)]
    ];

    // Each blade is a quad (as two triangles) swept clockwise from a point near
    // the centre out to the rim — the "twist" is what reads as an iris rather
    // than a plain pinwheel.
    for (let i = 0; i < 3; i++) {
        const base = i * 120;
        const a = polar(cx, cy, 0.09, base - 6);
        const b = polar(cx, cy, 0.10, base + 34);
        const c = polar(cx, cy, 0.37, base + 58);
        const d = polar(cx, cy, 0.37, base + 18);
        layers.push([WHITE, (x, y) => triangle(x, y, a, b, c)]);
        layers.push([WHITE, (x, y) => triangle(x, y, a, c, d)]);
    }
    // The aperture's opening, in the brand's teal instead of OBS's plain black.
    layers.push([TEAL, (x, y) => circle(x, y, cx, cy, 0.11)]);

    return layers;
}

const BADGE = mark();

const outDir = join(PLUGIN_DIR, 'static');
mkdirSync(outDir, { recursive: true });

// Sizes follow the StreamDock manifest docs: 128 for the plugin icon, 48 for the
// category icon, 72 for action icons and key faces, each with a @2x companion.
//
// One entry per icon the manifest declares. `npm run package` refuses to build
// if the manifest names a file that is not here.
const ICONS = [
    ['plugin', 128, BADGE],
    ['category', 48, BADGE],
    ['sceneSwitch', 72, SCENE_SWITCH],
    ['muteToggle', 72, MUTE_TOGGLE],
    ['volumeControl', 72, VOLUME_CONTROL],
    ['recordToggle', 72, RECORD_TOGGLE],
    ['streamToggle', 72, STREAM_TOGGLE],
    ['scenePrevious', 72, SCENE_PREVIOUS],
    ['sceneNext', 72, SCENE_NEXT],
    ['sourceVisibility', 72, SOURCE_VISIBILITY]
];

for (const [name, size, layers] of ICONS) {
    writeFileSync(join(outDir, `${name}.png`), encodePng(size, render(size, layers)));
    writeFileSync(join(outDir, `${name}@2x.png`), encodePng(size * 2, render(size * 2, layers)));
    console.log(`${name}.png (${size}px) + @2x`);
}

console.log(`\nIconos escritos en ${outDir}`);

// ---------------------------------------------------------------------------
// El avatar de la tienda
// ---------------------------------------------------------------------------
// La ficha de AJAZZ pide 480x480. Es la misma marca que el icono del plugin, sin
// el margen: ahi es un avatar y conviene que llene el cuadro.
const STORE_DIR = join(ROOT_DIR, 'store');
const AVATAR_SIZE = 480;

mkdirSync(STORE_DIR, { recursive: true });
writeFileSync(
    join(STORE_DIR, 'product-avatar.png'),
    encodePng(AVATAR_SIZE, render(AVATAR_SIZE, mark({ inset: 0, radius: 0.24 })))
);
console.log(`product-avatar.png (${AVATAR_SIZE}px) en ${STORE_DIR}/`);
