/**
 * Entry point of the plugin process.
 *
 * The host launches this with its embedded Node and talks to it over a
 * WebSocket. `utils/plugin.js` — the official SDK framework, do not edit it —
 * opens that socket and dispatches like this:
 *
 *     this[data.action.split('.').pop()]?.[data.event]?.(data)
 *
 * So **the last segment of an action's UUID has to match the property name on
 * `plugin`**. `com.example.demo.counter` in the manifest reaches
 * `plugin.counter` here. Get that wrong and nothing happens, silently.
 */
const { Plugins, Actions, log } = require('./utils/plugin');
const devMode = require('./dev/devMode');
const { t, language, translated } = require('./i18n');

/**
 * The artwork module. Normally the bundled one; with a `dev.json` present it is
 * swapped for the copy on disk and reloaded on every save (see dev/devMode.js).
 */
let render = require('./render/keyFace');

const plugin = new Plugins('demo');

// ---------------------------------------------------------------------------
// Estado del ejemplo
// ---------------------------------------------------------------------------

/** How high the counter goes. The face draws the value as a fraction of this. */
const MAX = 100;

/** Bounds for the configured step, so a nonsense value cannot make the key useless. */
const MIN_STEP = 1;
const MAX_STEP = 25;

/** The count of each visible key, by context. Deliberately not persisted. */
const counts = new Map();

/**
 * Which surface each visible action lives on, keyed by context.
 *
 * The strip above a dial is 2:1 while a key is square, so they need different
 * artwork. **Only `willAppear` reports the controller**, hence the bookkeeping:
 * by the time a `keyUp` arrives there is no way left to ask.
 */
const surfaceOf = new Map();

/** Context of the property inspector that is currently open, if any. */
let piContext = null;

// ---------------------------------------------------------------------------
// Dibujo
// ---------------------------------------------------------------------------

function surface(context) {
    return surfaceOf.get(context) === 'Knob' ? 'dial' : 'key';
}

function stepOf(settings) {
    const step = Number(settings?.step);
    return Number.isFinite(step) ? Math.min(MAX_STEP, Math.max(MIN_STEP, step)) : MIN_STEP;
}

/** Paints one key from its settings and its current count. */
function paint(context, settings) {
    const label = String(settings?.label || '').trim();

    // Nothing configured yet: say so rather than drawing an empty key. `t()`
    // resolves the text here, so the renderer stays free of the i18n module.
    if (!label) {
        plugin.setImage(context, render.toDataUri(render.unconfiguredFace(t('Not set'), surface(context))));
        return;
    }

    const value = counts.get(context) || 0;
    plugin.setImage(context, render.toDataUri(
        render.counterFace({ label, value, max: MAX }, surface(context))
    ));
}

/** Repaints every visible key. Used when the renderer is hot-reloaded. */
function repaintAll() {
    for (const context of Object.keys(plugin.counter?.data || {})) {
        paint(context, plugin.counter.data[context]);
    }
}

// ---------------------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------------------

const dev = devMode.start(reloaded => {
    render = reloaded;
    repaintAll();
}, log);
if (dev.renderer) render = dev.renderer;

// Worth a line: a report about text on a key reads very differently depending on
// whether the host asked for a language we have a table for.
log.info(`language: host reports "${language}", key text ${translated ? `in ${language}` : 'falls back to English'}`);

// ---------------------------------------------------------------------------
// La accion. El nombre de la propiedad tiene que ser el ultimo segmento del UUID.
// ---------------------------------------------------------------------------

plugin.counter = new Actions({
    /** Mirrors `Settings` in the manifest; `willAppear` merges it over what is saved. */
    default: { label: '', step: 1 },

    _willAppear({ context, payload }) {
        // The only event that says whether this is a key or a dial.
        surfaceOf.set(context, payload?.controller);
        if (!counts.has(context)) counts.set(context, 0);
        paint(context, payload?.settings);
    },

    _willDisappear({ context }) {
        surfaceOf.delete(context);
        counts.delete(context);
    },

    _didReceiveSettings({ context, payload }) {
        paint(context, payload?.settings);
    },

    _propertyInspectorDidAppear({ context }) {
        piContext = context;
    },

    /**
     * The property inspector asks for what it needs in one round trip rather
     * than waiting on `didReceiveSettings`, which may never arrive. Reply with
     * everything it has to render: here just the saved settings, in a real
     * plugin also whatever list it has to fill a dropdown with.
     */
    sendToPlugin({ context, payload }) {
        if (payload?.type !== 'getConfig') return;
        piContext = context;
        plugin.sendToPropertyInspector({
            type: 'config',
            settings: this.data[context] || { ...this.default }
        });
    },

    keyUp({ context, payload }) {
        const settings = payload?.settings || this.data[context];
        bump(context, settings, stepOf(settings));
    },

    /**
     * One detent of the dial. `payload.ticks` is signed and can be more than one
     * on a fast spin, so multiply rather than assuming a single step.
     */
    dialRotate({ context, payload }) {
        const settings = payload?.settings || this.data[context];
        bump(context, settings, stepOf(settings) * (payload?.ticks || 0));
    },

    /** Pressing the dial resets it. */
    dialDown({ context, payload }) {
        counts.set(context, 0);
        paint(context, payload?.settings || this.data[context]);
    }
});

function bump(context, settings, delta) {
    const next = Math.min(MAX, Math.max(0, (counts.get(context) || 0) + delta));
    counts.set(context, next);
    paint(context, settings);
}
