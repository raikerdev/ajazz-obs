/**
 * Draws what a key shows, as an SVG.
 *
 * The host accepts an image as a data URI through `setImage`, which is how the
 * official SDK examples paint their keys too. Drawing SVG rather than shipping
 * PNGs is what lets a key show live state — a number, a level, a name.
 *
 * Two shapes are needed, because the surfaces are not the same. A key is square,
 * while the strip above a dial is roughly twice as wide as it is tall — sending
 * a square image there gets stretched sideways. Everything is laid out at double
 * the physical size so it stays sharp.
 *
 * **This module holds no translatable text.** Callers pass strings already
 * resolved through `i18n.js`. That keeps the renderer free of the i18n module,
 * which is what lets `dev/devMode.js` hot-reload it on its own.
 */

/** Canvas and geometry for each surface. `key` is square, `dial` is 2:1. */
const LAYOUTS = {
    key: { w: 144, h: 144, radius: 28 },
    dial: { w: 200, h: 100, radius: 12 }
};

const PLATE = '#000000';
const CARD = '#222222';
const CARD_INSET = 1;
const CARD_RADIUS = 10;

const TEXT = '#FFFFFF';
const DIM = '#8A8F98';
const TRACK = '#3D4048';
const ACCENT = '#2DBEB9';
const LEVEL = '#35C759';
const MUTED = '#E24E4E';
const TICK = '#55585F';

/** Sweep of the gauge, in degrees clockwise from twelve o'clock. */
const GAUGE_FROM = -115;
const GAUGE_TO = 115;
const GAUGE_TICKS = 13;

// ---------------------------------------------------------------------------
// Primitivas. Esto es lo que conviene conservar al hacer tus propias caras.
// ---------------------------------------------------------------------------

/** Escapes the five characters that would otherwise break the SVG markup. */
function xml(text) {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

/** Cuts a string to `max` characters, with an ellipsis when it had to cut. */
function clip(text, max) {
    const clean = String(text || '');
    return clean.length <= max ? clean : `${clean.slice(0, max - 1)}…`;
}

/**
 * Rough text width. Good enough to decide where to truncate; there are no font
 * metrics here.
 *
 * Beware with CJK: this assumes ~0.52 em per character and a Chinese glyph is
 * closer to 1 em, so a long Chinese string will overflow what this predicts.
 */
function approxWidth(text, size, bold = false) {
    return String(text).length * size * (bold ? 0.58 : 0.52);
}

/**
 * Greedy word-wrap into at most `maxLines` lines, each kept under `maxChars`.
 * The last line gets an ellipsis (via `clip`) if there was more text than fit
 * — never a dropped word: whatever does not fit on the second-to-last line
 * gets folded into the last one along with what follows, then clipped there.
 */
function wrapLines(text, maxLines, maxChars) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    const lines = [];
    let current = '';

    for (let i = 0; i < words.length; i++) {
        const word = words[i];
        const candidate = current ? `${current} ${word}` : word;
        if (candidate.length <= maxChars || !current) {
            current = candidate;
        } else if (lines.length === maxLines - 1) {
            lines.push(clip(`${current} ${words.slice(i).join(' ')}`, maxChars));
            return lines;
        } else {
            lines.push(current);
            current = word;
        }
    }
    if (current) lines.push(clip(current, maxChars));
    return lines;
}

/** A point on a circle, `deg` measured clockwise from twelve o'clock. */
function polar(cx, cy, r, deg) {
    const rad = (deg * Math.PI) / 180;
    return [cx + r * Math.sin(rad), cy - r * Math.cos(rad)];
}

function arcPath(cx, cy, r, from, to) {
    const [x0, y0] = polar(cx, cy, r, from);
    const [x1, y1] = polar(cx, cy, r, to);
    const large = Math.abs(to - from) > 180 ? 1 : 0;
    return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

/**
 * A rotary gauge: tick marks, the track, the filled part and the needle.
 * `fraction` is meant to be 0..1, and is clamped to that range here — a
 * caller passing something outside it (a raw ratio that can exceed 1, say)
 * would otherwise push `angle` past a full turn, which breaks `arcPath`'s
 * large-arc-flag: SVG only sees the two endpoint *points* (periodic in the
 * angle), so an angle of, say, 4470° lands the needle somewhere plausible
 * but still tells the arc to sweep "the long way around" when it shouldn't,
 * drawing a visibly wrong shape instead of just a maxed-out gauge.
 *
 * Pass `filled: false` to draw it dead.
 */
function gauge(cx, cy, fraction, filled = true) {
    const clamped = Math.max(0, Math.min(1, fraction));
    const angle = GAUGE_FROM + (GAUGE_TO - GAUGE_FROM) * clamped;
    const arcR = 27;
    const bodyR = 19;

    let ticks = '';
    for (let i = 0; i < GAUGE_TICKS; i++) {
        const t = GAUGE_FROM + ((GAUGE_TO - GAUGE_FROM) * i) / (GAUGE_TICKS - 1);
        const [x0, y0] = polar(cx, cy, arcR + 4, t);
        const [x1, y1] = polar(cx, cy, arcR + 8, t);
        ticks += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}"
        stroke="${TICK}" stroke-width="1.6" stroke-linecap="round" />`;
    }

    const [px, py] = polar(cx, cy, bodyR, angle);
    const [bx, by] = polar(cx, cy, 6, angle);

    return `${ticks}
  <path d="${arcPath(cx, cy, arcR, GAUGE_FROM, GAUGE_TO)}" fill="none" stroke="${TRACK}"
        stroke-width="3.5" stroke-linecap="round" />
  ${filled && clamped > 0
        ? `<path d="${arcPath(cx, cy, arcR, GAUGE_FROM, angle)}" fill="none" stroke="${LEVEL}"
        stroke-width="3.5" stroke-linecap="round" />`
        : ''}
  <line x1="${bx.toFixed(1)}" y1="${by.toFixed(1)}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}"
        stroke="${TEXT}" stroke-width="2.6" stroke-linecap="round" />`;
}

/** A horizontal progress bar. `fraction` is 0..1. */
function bar(x, width, y, height, fraction, accent = ACCENT) {
    // A minimum sliver keeps the bar readable as a control rather than as an
    // empty box when the value is very low but not zero.
    const fill = fraction <= 0 ? 0 : Math.max(3, Math.round(width * fraction));
    return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${height / 2}" fill="${TRACK}" />
  <rect x="${x}" y="${y}" width="${fill}" height="${height}" rx="${height / 2}" fill="${accent}" />`;
}

/**
 * An embedded PNG, as base64.
 *
 * Both `href` and `xlink:href` are emitted: SVG 2 renderers read the first, and
 * anything still on SVG 1.1 only understands the second. Emitting just `href`
 * renders nothing at all on the device — this cost an afternoon to find.
 */
function iconTag(iconPng, x, y, size) {
    if (!iconPng) return '';
    const src = `data:image/png;base64,${iconPng}`;
    return `<image x="${x}" y="${y}" width="${size}" height="${size}"
       preserveAspectRatio="xMidYMid meet" href="${src}" xlink:href="${src}" />`;
}

/** Opens the document with the plate every face sits on. */
function open({ w, h, radius }) {
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
     width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" rx="${radius}" fill="${PLATE}" />`;
}

/**
 * Wraps an SVG as a data URI. The payload has to be percent-encoded: names carry
 * accents, and a raw `#` would truncate the URI at the fragment.
 */
function toDataUri(svg) {
    return `data:image/svg+xml;charset=utf8,${encodeURIComponent(svg)}`;
}

// ---------------------------------------------------------------------------
// Las caras. Escribí las tuyas acá, usando las primitivas de arriba.
// ---------------------------------------------------------------------------

/**
 * Face shown when the action has nothing set up yet.
 *
 * Every plugin needs one of these. A key that draws nothing looks broken; a key
 * that says what it is missing is a support ticket you never receive. The
 * message arrives already translated — this module holds no text.
 */
function unconfiguredFace(message) {
    const L = LAYOUTS.key;
    const cx = L.w / 2;
    const markY = 60;
    const textY = 118;
    const r = 26;
    const stroke = 7;

    return `${open(L)}
  <circle cx="${cx}" cy="${markY}" r="${r}" fill="none" stroke="${DIM}" stroke-width="${stroke}" />
  <rect x="${cx - stroke / 2}" y="${markY - r - stroke}" width="${stroke}" height="${r * 0.7}"
        rx="${stroke / 2}" fill="${DIM}" />
  <text x="${cx}" y="${textY}" fill="${DIM}" font-family="sans-serif" font-size="18"
        text-anchor="middle">${xml(message)}</text>
</svg>`;
}

/** Font size and line height for the wrapped text in `statusKeyFace` and its callers. */
const KEY_TEXT_SIZE = 20;
const KEY_LINE_HEIGHT = 22;
const KEY_MAX_LINES = 3;

/**
 * Shared card for square keys that are "on/off with a label": a rounded card
 * (optionally highlighted with a border when the on-state is active), a status
 * dot in the corner, and up to three lines of wrapped text in the middle.
 * `sceneKeyFace` and `muteKeyFace` are just two colour choices over this.
 *
 * `text` can be empty — that is what happens when the user has set a native
 * title on the key (`plugin/index.js` decides — see the comment there), and
 * this leaves the middle of the card blank so the host's own title overlay is
 * the only text showing, instead of drawing over it.
 */
function statusKeyFace({ text, cardColor, borderColor, dotColor, textColor }) {
    const L = LAYOUTS.key;
    const card = `<rect x="${CARD_INSET}" y="${CARD_INSET}" width="${L.w - CARD_INSET * 2}"
        height="${L.h - CARD_INSET * 2}" rx="${CARD_RADIUS}" fill="${cardColor}"
        ${borderColor ? `stroke="${borderColor}" stroke-width="2"` : ''} />`;
    const dot = `<circle cx="${L.w - 18}" cy="18" r="5" fill="${dotColor}" />`;

    if (!text) {
        return `${open(L)}
  ${card}
  ${dot}
</svg>`;
    }

    const maxChars = Math.floor((L.w - 20) / (KEY_TEXT_SIZE * 0.58));
    const lines = wrapLines(text, KEY_MAX_LINES, maxChars);
    const startY = L.h / 2 - ((lines.length - 1) * KEY_LINE_HEIGHT) / 2 + KEY_TEXT_SIZE * 0.35;
    const textLines = lines.map((line, i) => `<text x="${L.w / 2}" y="${(startY + i * KEY_LINE_HEIGHT).toFixed(1)}"
        fill="${textColor}" font-family="sans-serif" font-size="${KEY_TEXT_SIZE}"
        font-weight="bold" text-anchor="middle">${xml(line)}</text>`).join('\n  ');

    return `${open(L)}
  ${card}
  ${dot}
  ${textLines}
</svg>`;
}

/**
 * Scene-switch button. A status dot in the corner (green when this is the
 * scene OBS has live right now, dim when OBS is not reachable) plus, in the
 * middle, whatever `text` says — wrapped across up to three lines rather
 * than truncated to one, since scene names run long.
 */
function sceneKeyFace({ text, active, connected }) {
    return statusKeyFace({
        text,
        cardColor: active && connected ? '#1F3A2C' : CARD,
        borderColor: active && connected ? LEVEL : null,
        dotColor: !connected ? DIM : (active ? LEVEL : TRACK),
        textColor: connected ? TEXT : DIM
    });
}

/**
 * Mute-toggle button. Same layout as `sceneKeyFace`, mirrored in red: the card
 * highlights when the source is muted, instead of when a scene is live.
 */
function muteKeyFace({ text, muted, connected }) {
    return statusKeyFace({
        text,
        cardColor: muted && connected ? '#3A1F1F' : CARD,
        borderColor: muted && connected ? MUTED : null,
        dotColor: !connected ? DIM : (muted ? MUTED : LEVEL),
        textColor: connected ? TEXT : DIM
    });
}

/**
 * Record-toggle button. Same layout again, red like `muteKeyFace` — red is the
 * universal "recording" colour, same as OBS's own record button, rather than
 * this plugin's usual green-for-active. `text` is the caller's choice of label
 * (e.g. "Record" vs "Recording"), already translated.
 */
function recordKeyFace({ text, active, connected }) {
    return statusKeyFace({
        text,
        cardColor: active && connected ? '#3A1F1F' : CARD,
        borderColor: active && connected ? MUTED : null,
        dotColor: !connected ? DIM : (active ? MUTED : TRACK),
        textColor: connected ? TEXT : DIM
    });
}

/**
 * Stream-toggle button. Streaming and recording are both "broadcasting"
 * states, and read the same way at a glance — same red-for-active language,
 * same layout — so this is deliberately `recordKeyFace` under another name
 * rather than a second copy of the same five lines. `text` is what tells the
 * two apart on the device ("Record"/"Recording" vs "Stream"/"Live").
 */
const streamKeyFace = recordKeyFace;

/**
 * Previous/next-scene button. No target scene, no "active" state — it just
 * steps OBS's current scene forward or backward through the scene list,
 * wrapping around. `next` picks which way the chevron points; `text` (the
 * scene OBS actually has live right now) is drawn small underneath as a
 * "where am I" hint, not as this button's own identity — pressing it changes
 * what that text says.
 */
function sceneStepFace({ text, next, connected }) {
    const L = LAYOUTS.key;
    const cx = L.w / 2;
    const chevronY = 58;
    const tipX = next ? cx + 14 : cx - 14;
    const backX = next ? cx - 14 : cx + 14;
    const chevronColor = connected ? TEXT : DIM;
    const dotColor = connected ? LEVEL : DIM;

    const card = `<rect x="${CARD_INSET}" y="${CARD_INSET}" width="${L.w - CARD_INSET * 2}"
        height="${L.h - CARD_INSET * 2}" rx="${CARD_RADIUS}" fill="${CARD}" />`;
    const chevron = `<path d="M ${backX} ${chevronY - 22} L ${tipX} ${chevronY} L ${backX} ${chevronY + 22}"
        fill="none" stroke="${chevronColor}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" />`;
    const dot = `<circle cx="${L.w - 18}" cy="18" r="5" fill="${dotColor}" />`;
    const label = text
        ? `<text x="${cx}" y="112" fill="${DIM}" font-family="sans-serif" font-size="14"
        text-anchor="middle">${xml(clip(text, Math.floor((L.w - 20) / (14 * 0.58))))}</text>`
        : '';

    return `${open(L)}
  ${card}
  ${chevron}
  ${dot}
  ${label}
</svg>`;
}

/** Floor of the gauge's needle sweep, in dB — 0dB fills it, this empties it. This plugin's own
 *  display convention, not a readout of anything OBS's own fader widget uses internally. */
const VOLUME_GAUGE_FLOOR_DB = -60;

/**
 * Volume-control dial strip. The rotary `gauge` on the left shows the level
 * mapped from `db` (0dB = full sweep, `VOLUME_GAUGE_FLOOR_DB` = empty); the
 * source name and a dB readout sit to its right. Dim when OBS is unreachable,
 * red when muted — same colour language as `muteKeyFace`, since turning the
 * dial while muted is a likely next move for the user, not just pressing it.
 *
 * The value line shows `db` itself, not a percentage: a percentage derived
 * linearly from the volume multiplier spends almost its entire 0-100% range
 * on the top ~20dB and rounds everything below roughly -40dB down to a dead
 * "0%" — exactly the dB number is both simpler to compute and matches what
 * OBS's own mixer shows next to the same fader, which is what anyone
 * fine-tuning by ear is going to have open anyway.
 *
 * `mutedText` is the already-translated word for "Muted": this module holds no
 * text of its own (see the header comment), so the caller resolves it via
 * `i18n.js` first.
 */
function volumeDialFace({ label, db, muted, connected, mutedText }) {
    const L = LAYOUTS.dial;
    const cx = 54, cy = 50;
    const valueColor = !connected ? DIM : (muted ? MUTED : LEVEL);
    const fraction = (db - VOLUME_GAUGE_FLOOR_DB) / -VOLUME_GAUGE_FLOOR_DB;

    const nameLine = label
        ? `<text x="98" y="42" fill="${connected ? TEXT : DIM}" font-family="sans-serif" font-size="16"
        font-weight="bold" text-anchor="start">${xml(clip(label, 14))}</text>`
        : '';
    const valueText = !connected ? '—' : (muted ? mutedText : `${db > 0 ? '+' : ''}${db.toFixed(1)} dB`);
    const valueLine = `<text x="98" y="68" fill="${valueColor}" font-family="sans-serif" font-size="20"
        font-weight="bold" text-anchor="start">${xml(valueText)}</text>`;

    return `${open(L)}
  ${gauge(cx, cy, connected ? fraction : 0, connected && !muted)}
  ${nameLine}
  ${valueLine}
</svg>`;
}

/**
 * Test pattern for working out the real proportions of a surface.
 *
 * The host stretches whatever it is given to fill the panel, and **nothing on
 * disk says how many pixels that panel actually is**. So: draw a true circle
 * inside a true square, look at the device, and read the distortion off a photo.
 *
 *   panelRatio = (ancho/alto medidos en la foto del círculo) × (ancho/alto del lienzo)
 *
 * If the circle comes out round, the canvas already matches the panel. Turn it
 * on with `npm run dev:calibrate`.
 */
function calibrationFace(surface = 'key') {
    const L = surface === 'dial' ? LAYOUTS.dial : LAYOUTS.key;
    const cx = L.w / 2;
    const cy = L.h / 2;
    const r = Math.min(L.w, L.h) * 0.36;

    return `${open(L)}
  <rect x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}"
        fill="none" stroke="${TRACK}" stroke-width="3" />
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${ACCENT}" stroke-width="4" />
  <line x1="${cx - r}" y1="${cy}" x2="${cx + r}" y2="${cy}" stroke="#E24E4E" stroke-width="2" />
  <line x1="${cx}" y1="${cy - r}" x2="${cx}" y2="${cy + r}" stroke="#E24E4E" stroke-width="2" />
  <text x="${cx}" y="${L.h - 6}" fill="${DIM}" font-family="sans-serif" font-size="13"
        text-anchor="middle">${L.w}x${L.h}</text>
</svg>`;
}

module.exports = {
    sceneKeyFace,
    muteKeyFace,
    volumeDialFace,
    recordKeyFace,
    streamKeyFace,
    sceneStepFace,
    unconfiguredFace,
    calibrationFace,
    toDataUri,
    // Primitivas, por si las querés desde otro modulo de dibujo.
    LAYOUTS,
    xml,
    clip,
    approxWidth,
    wrapLines,
    gauge,
    bar,
    iconTag,
    open
};
