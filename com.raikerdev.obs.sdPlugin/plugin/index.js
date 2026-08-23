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

/** dB change per dial tick for `volumeControl`. One dB is a small, deliberate step — a fast spin still moves several ticks at once. */
const VOLUME_STEP_DB = 2;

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

/**
 * Paints one previous/next-scene button. No settings to read — `next` is a
 * property of which action this is (`scenePrevious` vs `sceneNext`), passed
 * in by the caller rather than stored per-instance.
 */
function paintSceneStep(context, next) {
    plugin.setImage(context, render.toDataUri(render.sceneStepFace({
        text: obs.currentScene || '',
        next,
        connected: obs.connected
    })));
}

/** Repaints every visible previous/next-scene button. */
function repaintSceneStep() {
    for (const context of Object.keys(plugin.scenePrevious?.data || {})) paintSceneStep(context, false);
    for (const context of Object.keys(plugin.sceneNext?.data || {})) paintSceneStep(context, true);
}

/**
 * Paints one mute button from the cache alone — no fetching here. Whether the
 * cache actually has an answer for this input is `ensureAudioKnown`'s job, kept
 * separate so a repaint sweep (`repaintMutes`) can never itself trigger more
 * fetching and loop.
 */
function paintMute(context, settings) {
    const inputName = String(settings?.inputName || '').trim();
    if (!inputName) {
        plugin.setImage(context, render.toDataUri(render.unconfiguredFace(t('Not set'))));
        return;
    }
    const muted = obs.isMuted(inputName);
    const known = muted !== null;
    plugin.setImage(context, render.toDataUri(render.muteKeyFace({
        text: inputName,
        muted: muted === true,
        connected: obs.connected && known
    })));
}

/** Repaints every visible mute button. */
function repaintMutes() {
    for (const context of Object.keys(plugin.muteToggle?.data || {})) {
        paintMute(context, plugin.muteToggle.data[context]);
    }
}

/** Paints one volume dial from the cache alone. Same rule as `paintMute`. */
function paintVolume(context, settings) {
    const inputName = String(settings?.inputName || '').trim();
    if (!inputName) {
        plugin.setImage(context, render.toDataUri(render.unconfiguredFace(t('Not set'))));
        return;
    }
    const muted = obs.isMuted(inputName);
    const volume = obs.volumeState(inputName);
    const known = muted !== null && volume !== null;
    plugin.setImage(context, render.toDataUri(render.volumeDialFace({
        label: inputName,
        db: volume ? volume.db : 0,
        muted: muted === true,
        connected: obs.connected && known,
        mutedText: t('Muted')
    })));
}

/** Repaints every visible volume dial. */
function repaintVolumes() {
    for (const context of Object.keys(plugin.volumeControl?.data || {})) {
        paintVolume(context, plugin.volumeControl.data[context]);
    }
}

/**
 * Paints one record button. Unlike `paintScene`/`paintMute`, there is nothing
 * per-instance to read from `settings` — recording is a single global OBS
 * state, not something tied to a scene or a source, so every `recordToggle`
 * key shows the same thing.
 */
function paintRecording(context) {
    plugin.setImage(context, render.toDataUri(render.recordKeyFace({
        text: obs.recording ? t('Recording') : t('Record'),
        active: obs.recording,
        connected: obs.connected
    })));
}

/** Repaints every visible record button. */
function repaintRecording() {
    for (const context of Object.keys(plugin.recordToggle?.data || {})) {
        paintRecording(context);
    }
}

/** Paints one stream button. Same shape as `paintRecording` — streaming is global OBS state too. */
function paintStreaming(context) {
    plugin.setImage(context, render.toDataUri(render.streamKeyFace({
        text: obs.streaming ? t('Live') : t('Stream'),
        active: obs.streaming,
        connected: obs.connected
    })));
}

/** Repaints every visible stream button. */
function repaintStreaming() {
    for (const context of Object.keys(plugin.streamToggle?.data || {})) {
        paintStreaming(context);
    }
}

/**
 * Paints one source-visibility button from the cache alone — same pure-paint
 * rule as `paintMute`. Reuses `sceneKeyFace` outright: "hidden vs shown"
 * reads exactly like "not live vs live" (grey card vs green card+border), so
 * there is no reason for a second, identical face function — `active` here
 * just means `visible`.
 */
function paintSourceVisibility(context, settings) {
    const sceneName = String(settings?.sceneName || '').trim();
    const sourceName = String(settings?.sourceName || '').trim();
    if (!sceneName || !sourceName) {
        plugin.setImage(context, render.toDataUri(render.unconfiguredFace(t('Not set'))));
        return;
    }
    const visible = obs.isVisible(sceneName, sourceName);
    const known = visible !== null;
    plugin.setImage(context, render.toDataUri(render.sceneKeyFace({
        text: sourceName,
        active: visible === true,
        connected: obs.connected && known
    })));
}

/** Repaints every visible source-visibility button. */
function repaintSourceVisibility() {
    for (const context of Object.keys(plugin.sourceVisibility?.data || {})) {
        paintSourceVisibility(context, plugin.sourceVisibility.data[context]);
    }
}

/**
 * Kicks a lazy fetch for every visible mute/volume key whose input state is
 * not cached yet, then repaints once each fetch resolves.
 *
 * This is the **only** place that calls `obs.refreshInputState` — called from
 * `willAppear`/`didReceiveSettings` (a key appeared, or its input changed) and
 * from `connect` (a key appeared before OBS was reachable). Never from a paint
 * function or a repaint sweep: `refreshInputState` already dedupes per input
 * (`Obs`'s own `_attempted` set), but chaining another fetch off of every
 * repaint would still recurse forever the moment one lookup keeps failing —
 * e.g. a key bound to an input name that does not exist in this OBS.
 */
function ensureAudioKnown() {
    const inputNames = new Set();
    for (const settings of Object.values(plugin.muteToggle?.data || {})) {
        const name = String(settings?.inputName || '').trim();
        if (name) inputNames.add(name);
    }
    for (const settings of Object.values(plugin.volumeControl?.data || {})) {
        const name = String(settings?.inputName || '').trim();
        if (name) inputNames.add(name);
    }
    for (const inputName of inputNames) {
        if (obs.isMuted(inputName) !== null && obs.volumeState(inputName) !== null) continue;
        obs.refreshInputState(inputName).then(() => { repaintMutes(); repaintVolumes(); });
    }
}

/** Same shape as `ensureAudioKnown`, for `sourceVisibility`'s scene+source pairs instead of input names. */
function ensureVisibilityKnown() {
    for (const settings of Object.values(plugin.sourceVisibility?.data || {})) {
        const sceneName = String(settings?.sceneName || '').trim();
        const sourceName = String(settings?.sourceName || '').trim();
        if (!sceneName || !sourceName || obs.isVisible(sceneName, sourceName) !== null) continue;
        obs.refreshVisibility(sceneName, sourceName).then(() => repaintSourceVisibility());
    }
}

/**
 * Pushes fresh state to whichever property inspector is currently open, if
 * any — gated to the matching action, since `scenes` and `inputs` pushes would
 * otherwise land on whichever screen happens to be open regardless of which
 * one asked.
 */
function pushScenesToPi() {
    if (!Actions.currentContext || !(Actions.currentAction || '').endsWith('.sceneSwitch')) return;
    plugin.sendToPropertyInspector({ type: 'scenes', scenes: obs.sceneNames, connected: obs.connected });
}

function pushInputsToPi() {
    if (!Actions.currentContext) return;
    const action = Actions.currentAction || '';
    if (!action.endsWith('.muteToggle') && !action.endsWith('.volumeControl')) return;
    plugin.sendToPropertyInspector({ type: 'inputs', inputs: obs.inputNames, connected: obs.connected });
}

obs.on('connect', () => {
    repaintScenes(); repaintSceneStep(); repaintMutes(); repaintVolumes();
    repaintRecording(); repaintStreaming(); repaintSourceVisibility();
    pushScenesToPi(); pushInputsToPi();
    ensureAudioKnown(); ensureVisibilityKnown();
});
obs.on('disconnect', () => {
    repaintScenes(); repaintSceneStep(); repaintMutes(); repaintVolumes();
    repaintRecording(); repaintStreaming(); repaintSourceVisibility();
    pushScenesToPi(); pushInputsToPi();
});
obs.on('scenes', () => { repaintScenes(); repaintSceneStep(); pushScenesToPi(); });
obs.on('sceneChange', () => { repaintScenes(); repaintSceneStep(); });
obs.on('inputs', () => pushInputsToPi());
obs.on('mute', () => { repaintMutes(); repaintVolumes(); });
obs.on('volume', () => repaintVolumes());
obs.on('recording', () => repaintRecording());
obs.on('streaming', () => repaintStreaming());
obs.on('visibility', () => repaintSourceVisibility());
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

// ---------------------------------------------------------------------------
// Silenciar / reactivar una fuente
// ---------------------------------------------------------------------------

plugin.muteToggle = new Actions({
    default: { inputName: '' },

    _willAppear({ context, payload }) {
        paintMute(context, payload?.settings);
        ensureAudioKnown();
    },

    _didReceiveSettings({ context, payload }) {
        paintMute(context, payload?.settings);
        ensureAudioKnown();
    },

    sendToPlugin({ context, payload }) {
        if (payload?.type !== 'getConfig') return;
        plugin.sendToPropertyInspector({
            type: 'config',
            settings: this.data[context] || { ...this.default },
            inputs: obs.inputNames,
            connected: obs.connected
        });
    },

    async keyUp({ context, payload }) {
        const settings = payload?.settings || this.data[context];
        const inputName = String(settings?.inputName || '').trim();
        if (!inputName || !obs.connected) {
            plugin.showAlert(context);
            return;
        }
        try {
            await obs.toggleMute(inputName);
            plugin.showOk(context);
        } catch (err) {
            log.error(`muteToggle: no se pudo cambiar el mute de "${inputName}": ${err.message}`);
            plugin.showAlert(context);
        }
    }
});

// ---------------------------------------------------------------------------
// Control de volumen por dial. Girar ajusta, apretar silencia — mismo patrón
// que un mezclador físico, y coherente con lo que Wave Link hace con su knob.
// ---------------------------------------------------------------------------

plugin.volumeControl = new Actions({
    default: { inputName: '' },

    _willAppear({ context, payload }) {
        paintVolume(context, payload?.settings);
        ensureAudioKnown();
    },

    _didReceiveSettings({ context, payload }) {
        paintVolume(context, payload?.settings);
        ensureAudioKnown();
    },

    sendToPlugin({ context, payload }) {
        if (payload?.type !== 'getConfig') return;
        plugin.sendToPropertyInspector({
            type: 'config',
            settings: this.data[context] || { ...this.default },
            inputs: obs.inputNames,
            connected: obs.connected
        });
    },

    /**
     * `ticks` is signed and can be more than one per event on a fast spin (see
     * the glosario's "Tick / detente" entry in dev_doc.md) — multiplying rather
     * than stepping once is what keeps a quick spin from feeling laggy.
     */
    async dialRotate({ context, payload }) {
        const settings = payload?.settings || this.data[context];
        const inputName = String(settings?.inputName || '').trim();
        const ticks = Number(payload?.ticks || 0);
        if (!inputName || !obs.connected || !ticks) return;
        try {
            await obs.adjustVolume(inputName, ticks * VOLUME_STEP_DB);
        } catch (err) {
            log.error(`volumeControl: no se pudo ajustar el volumen de "${inputName}": ${err.message}`);
        }
    },

    async dialDown({ context, payload }) {
        const settings = payload?.settings || this.data[context];
        const inputName = String(settings?.inputName || '').trim();
        if (!inputName || !obs.connected) return;
        try {
            await obs.toggleMute(inputName);
        } catch (err) {
            log.error(`volumeControl: no se pudo cambiar el mute de "${inputName}": ${err.message}`);
        }
    }
});

// ---------------------------------------------------------------------------
// Empezar / parar grabación. Sin settings propios: la grabación es un estado
// global de OBS, no algo por escena o por fuente — no hace falta pantalla de
// configuración.
// ---------------------------------------------------------------------------

plugin.recordToggle = new Actions({
    default: {},

    _willAppear({ context }) {
        paintRecording(context);
    },

    async keyUp({ context }) {
        if (!obs.connected) {
            plugin.showAlert(context);
            return;
        }
        try {
            await obs.toggleRecording();
            plugin.showOk(context);
        } catch (err) {
            log.error(`recordToggle: no se pudo cambiar el estado de grabación: ${err.message}`);
            plugin.showAlert(context);
        }
    }
});

// ---------------------------------------------------------------------------
// Empezar / parar transmisión. Mismo patrón que recordToggle: estado global,
// sin settings ni pantalla de configuración.
// ---------------------------------------------------------------------------

plugin.streamToggle = new Actions({
    default: {},

    _willAppear({ context }) {
        paintStreaming(context);
    },

    async keyUp({ context }) {
        if (!obs.connected) {
            plugin.showAlert(context);
            return;
        }
        try {
            await obs.toggleStreaming();
            plugin.showOk(context);
        } catch (err) {
            log.error(`streamToggle: no se pudo cambiar el estado de transmisión: ${err.message}`);
            plugin.showAlert(context);
        }
    }
});

// ---------------------------------------------------------------------------
// Escena anterior / siguiente. Sin settings tampoco: no apuntan a una escena
// fija, mueven la que está al aire un lugar hacia atrás o adelante en la
// lista — `obs.stepScene()` hace la cuenta.
// ---------------------------------------------------------------------------

plugin.scenePrevious = new Actions({
    default: {},

    _willAppear({ context }) {
        paintSceneStep(context, false);
    },

    async keyUp({ context }) {
        if (!obs.connected) {
            plugin.showAlert(context);
            return;
        }
        try {
            await obs.stepScene(-1);
            plugin.showOk(context);
        } catch (err) {
            log.error(`scenePrevious: no se pudo cambiar de escena: ${err.message}`);
            plugin.showAlert(context);
        }
    }
});

plugin.sceneNext = new Actions({
    default: {},

    _willAppear({ context }) {
        paintSceneStep(context, true);
    },

    async keyUp({ context }) {
        if (!obs.connected) {
            plugin.showAlert(context);
            return;
        }
        try {
            await obs.stepScene(1);
            plugin.showOk(context);
        } catch (err) {
            log.error(`sceneNext: no se pudo cambiar de escena: ${err.message}`);
            plugin.showAlert(context);
        }
    }
});

// ---------------------------------------------------------------------------
// Mostrar / ocultar una fuente dentro de una escena.
// ---------------------------------------------------------------------------

plugin.sourceVisibility = new Actions({
    default: { sceneName: '', sourceName: '' },

    _willAppear({ context, payload }) {
        paintSourceVisibility(context, payload?.settings);
        ensureVisibilityKnown();
    },

    _didReceiveSettings({ context, payload }) {
        paintSourceVisibility(context, payload?.settings);
        ensureVisibilityKnown();
    },

    /**
     * Dos tipos de pedido, a diferencia de las demás pantallas: `getConfig` de
     * siempre, y `getItems` — la pantalla lo manda cada vez que el usuario
     * elige una escena distinta, porque la lista de fuentes depende de cuál.
     */
    sendToPlugin({ context, payload }) {
        if (payload?.type === 'getConfig') {
            plugin.sendToPropertyInspector({
                type: 'config',
                settings: this.data[context] || { ...this.default },
                scenes: obs.sceneNames,
                connected: obs.connected
            });
            return;
        }
        if (payload?.type === 'getItems') {
            const sceneName = String(payload?.sceneName || '').trim();
            obs.sceneItems(sceneName).then(items => {
                plugin.sendToPropertyInspector({ type: 'items', sceneName, items });
            });
        }
    },

    async keyUp({ context, payload }) {
        const settings = payload?.settings || this.data[context];
        const sceneName = String(settings?.sceneName || '').trim();
        const sourceName = String(settings?.sourceName || '').trim();
        if (!sceneName || !sourceName || !obs.connected) {
            plugin.showAlert(context);
            return;
        }
        try {
            await obs.toggleVisibility(sceneName, sourceName);
            plugin.showOk(context);
        } catch (err) {
            log.error(`sourceVisibility: no se pudo cambiar la visibilidad de "${sourceName}" en "${sceneName}": ${err.message}`);
            plugin.showAlert(context);
        }
    }
});
