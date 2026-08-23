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
 * `plugin`**. `com.raikerdev.obs.sceneSwitch` in the manifest reaches
 * `plugin.sceneSwitch` here. Get that wrong and nothing happens, silently.
 */
const { Plugins, Actions, log } = require('./utils/plugin');
const devMode = require('./dev/devMode');
const { t, language, translated } = require('./i18n');
const { Obs } = require('./obs');

/**
 * The artwork module. Normally the bundled one; with a `dev.json` present it is
 * swapped for the copy on disk and reloaded on every save (see dev/devMode.js).
 */
let render = require('./render/keyFace');

const plugin = new Plugins('obs-control');

// ---------------------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------------------

const dev = devMode.start(reloaded => {
    render = reloaded;
    repaintScenes();
}, log);
if (dev.renderer) render = dev.renderer;

// Worth a line: a report about text on a key reads very differently depending on
// whether the host asked for a language we have a table for.
log.info(`language: host reports "${language}", key text ${translated ? `in ${language}` : 'falls back to English'}`);

// ---------------------------------------------------------------------------
// OBS: selector de escenas
// ---------------------------------------------------------------------------

const obs = new Obs(log);

/**
 * Paints one scene button from its settings and the live state of OBS.
 *
 * If the user has set a native title on the key, that shows instead of the
 * scene name — so the card is left blank in the middle and the host's own
 * title overlay is the only text drawn there. Without a title, the scene
 * name is drawn by the card itself, wrapped across up to three lines.
 *
 * The plugin never *sets* the title, only reads it (see
 * `titleParametersDidChange` below) — this just decides whether to draw
 * around it or not.
 */
function paintScene(context, settings) {
    const sceneName = String(settings?.sceneName || '').trim();
    if (!sceneName) {
        plugin.setImage(context, render.toDataUri(render.unconfiguredFace(t('Not set'))));
        return;
    }
    const title = String(settings?.cachedTitle || '').trim();
    plugin.setImage(context, render.toDataUri(render.sceneKeyFace({
        text: title ? '' : sceneName,
        active: obs.connected && obs.currentScene === sceneName,
        connected: obs.connected
    })));
}

/** Repaints every visible scene button. Used whenever OBS's own state changes. */
function repaintScenes() {
    for (const context of Object.keys(plugin.sceneSwitch?.data || {})) {
        paintScene(context, plugin.sceneSwitch.data[context]);
    }
}

/** Pushes fresh state to whichever property inspector is currently open, if any. */
function pushScenesToPi() {
    if (!Actions.currentContext) return;
    plugin.sendToPropertyInspector({ type: 'scenes', scenes: obs.sceneNames, connected: obs.connected });
}

obs.on('connect', () => { repaintScenes(); pushScenesToPi(); });
obs.on('disconnect', () => { repaintScenes(); pushScenesToPi(); });
obs.on('scenes', () => { repaintScenes(); pushScenesToPi(); });
obs.on('sceneChange', () => repaintScenes());
obs.start();

// ---------------------------------------------------------------------------
// La accion. El nombre de la propiedad tiene que ser el ultimo segmento del UUID.
// ---------------------------------------------------------------------------

plugin.sceneSwitch = new Actions({
    /** Mirrors `Settings` in the manifest; `willAppear` merges it over what is saved. */
    default: { sceneName: '', cachedTitle: '' },

    _willAppear({ context, payload }) {
        paintScene(context, payload?.settings);
    },

    _didReceiveSettings({ context, payload }) {
        paintScene(context, payload?.settings);
    },

    /**
     * The host never tells the plugin the current title except through this
     * event, and only when the user actually edits it — not on `willAppear`,
     * and there is no request to ask for it on demand either (checked the
     * SDK's own list of events the plugin can send: no such thing exists).
     *
     * So the title is cached into this instance's own settings the moment it
     * changes, which is what makes it survive a plugin restart — `willAppear`
     * then reads it from there. The real gap this cannot close: a title set
     * before this code ever ran will not be picked up until the user edits
     * it at least once (even retyping the same text works, since that still
     * fires this event).
     */
    titleParametersDidChange({ context, payload }) {
        const title = String(payload?.title || '').trim();
        const settings = this.data[context] || { ...this.default };
        if ((settings.cachedTitle || '') === title) return;
        const next = { ...settings, cachedTitle: title };
        this.data[context] = next;
        plugin.setSettings(context, next);
        paintScene(context, next);
    },

    /**
     * The property inspector asks for what it needs in one round trip rather
     * than waiting on `didReceiveSettings`, which may never arrive. Reply with
     * the saved settings plus the live scene list, so the dropdown can fill
     * itself without a second request.
     */
    sendToPlugin({ context, payload }) {
        if (payload?.type !== 'getConfig') return;
        plugin.sendToPropertyInspector({
            type: 'config',
            settings: this.data[context] || { ...this.default },
            scenes: obs.sceneNames,
            connected: obs.connected
        });
    },

    async keyUp({ context, payload }) {
        const settings = payload?.settings || this.data[context];
        const sceneName = String(settings?.sceneName || '').trim();
        if (!sceneName || !obs.connected) {
            plugin.showAlert(context);
            return;
        }
        try {
            await obs.setScene(sceneName);
            plugin.showOk(context);
        } catch (err) {
            log.error(`sceneSwitch: no se pudo cambiar a "${sceneName}": ${err.message}`);
            plugin.showAlert(context);
        }
    }
});
