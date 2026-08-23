/**
 * Conexión a OBS, sin pantalla de configuración.
 *
 * Otros plugins piden IP, puerto y contraseña del websocket de OBS. Este no:
 * `obs-websocket` (el que trae OBS 28+ integrado) escribe su propio puerto y
 * contraseña en un archivo local apenas arranca, y ese archivo es lo que se lee
 * acá en vez de preguntarle nada al usuario. Funciona porque el Stream Dock y
 * OBS corren en la misma PC en el uso normal — este plugin nunca sale a la red
 * a buscarlo.
 *
 * Ruta verificada contra el propio código de obs-websocket (`Config.cpp`, que
 * usa `obs_module_config_path("config.json")`) y no en su documentación
 * pública, así que si una versión futura de OBS la mueve, este es el único
 * lugar que hay que arreglar:
 *
 *   %APPDATA%\obs-studio\plugin_config\obs-websocket\config.json
 *
 * Claves relevantes del JSON: `server_port`, `auth_required`, `server_password`.
 */
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { OBSWebSocket } = require('obs-websocket-js');

const CONFIG_PATH = join(process.env.APPDATA, 'obs-studio', 'plugin_config', 'obs-websocket', 'config.json');
const DEFAULT_PORT = 4455;
const RETRY_MS = 5000;

/** Relee el archivo en cada intento: agarra un puerto o contraseña que cambió sin reiniciar el plugin. */
function readCredentials() {
    if (!existsSync(CONFIG_PATH)) return { port: DEFAULT_PORT, password: '' };
    try {
        const config = JSON.parse(readFileSync(CONFIG_PATH, 'utf-8'));
        return {
            port: config.server_port || DEFAULT_PORT,
            password: config.auth_required ? String(config.server_password || '') : ''
        };
    } catch {
        return { port: DEFAULT_PORT, password: '' };
    }
}

class Obs {
    constructor(log) {
        this.log = log;
        this.client = new OBSWebSocket();
        this.connected = false;
        this.sceneNames = [];
        this.currentScene = null;
        this.inputNames = [];
        this.recording = false;
        this.streaming = false;
        /** inputName -> boolean, only for inputs a key has actually asked about (see `refreshInputState`). */
        this._muteStates = new Map();
        /** inputName -> { mul, db }, same lazy-population rule as `_muteStates`. */
        this._volumeStates = new Map();
        /** Inputs `refreshInputState` has already asked OBS about — successfully or not. Without this, a
         *  key bound to a name OBS doesn't recognise would retry on every repaint, forever. */
        this._attempted = new Set();
        /** `${sceneName}::${sourceName}` -> numeric scene item ID, resolved via `GetSceneItemId` and cached
         *  so `toggleVisibility()` doesn't re-resolve it on every press. */
        this._sceneItemIds = new Map();
        /** Same key -> boolean, same lazy-population rule as `_muteStates`. */
        this._visibilityStates = new Map();
        /** Same key, same dedup rule as `_attempted`. */
        this._visibilityAttempted = new Set();
        this._retrying = false;
        this._listeners = { connect: [], disconnect: [], scenes: [], sceneChange: [], inputs: [], mute: [], volume: [], recording: [], streaming: [], visibility: [] };

        this.client.on('ConnectionClosed', () => this._onDisconnect());

        this.client.on('CurrentProgramSceneChanged', ({ sceneName }) => {
            this.currentScene = sceneName;
            this._emit('sceneChange', sceneName);
        });

        // GetSceneList y este evento devuelven las escenas en el orden opuesto al
        // panel de OBS (documentado en obsproject/obs-websocket#1034) — de ahí el reverse.
        this.client.on('SceneListChanged', ({ scenes }) => {
            this.sceneNames = scenes.map(scene => scene.sceneName).reverse();
            this._emit('scenes', this.sceneNames);
        });

        this.client.on('InputCreated', () => this._refreshInputs());
        this.client.on('InputRemoved', () => this._refreshInputs());
        this.client.on('InputNameChanged', () => this._refreshInputs());

        this.client.on('InputMuteStateChanged', ({ inputName, inputMuted }) => {
            this._muteStates.set(inputName, inputMuted);
            this._emit('mute', inputName);
        });

        this.client.on('InputVolumeChanged', ({ inputName, inputVolumeMul, inputVolumeDb }) => {
            this._volumeStates.set(inputName, { mul: inputVolumeMul, db: inputVolumeDb });
            this._emit('volume', inputName);
        });

        this.client.on('RecordStateChanged', ({ outputActive }) => {
            this.recording = outputActive;
            this._emit('recording', outputActive);
        });

        this.client.on('StreamStateChanged', ({ outputActive }) => {
            this.streaming = outputActive;
            this._emit('streaming', outputActive);
        });

        // No trae `sourceName`, solo `sceneItemId` — hay que buscarlo entre lo
        // que ya se resolvió con `_resolveSceneItemId`. Un ítem que nadie pidió
        // todavía no tiene entrada en `_sceneItemIds`, así que este evento no
        // hace nada por él hasta que sí se pida (mismo trato que el resto del
        // caché perezoso de esta clase).
        this.client.on('SceneItemEnableStateChanged', ({ sceneName, sceneItemId, sceneItemEnabled }) => {
            for (const [key, id] of this._sceneItemIds) {
                if (id === sceneItemId && key.startsWith(`${sceneName}::`)) {
                    this._visibilityStates.set(key, sceneItemEnabled);
                    this._emit('visibility', key);
                    return;
                }
            }
        });
    }

    on(event, callback) {
        this._listeners[event].push(callback);
    }

    _emit(event, data) {
        this._listeners[event].forEach(callback => callback(data));
    }

    start() {
        this._attempt();
    }

    async _attempt() {
        const { port, password } = readCredentials();
        try {
            await this.client.connect(`ws://127.0.0.1:${port}`, password);
            const { scenes, currentProgramSceneName } = await this.client.call('GetSceneList');
            this.sceneNames = scenes.map(scene => scene.sceneName).reverse();
            this.currentScene = currentProgramSceneName;
            await this._refreshInputs();
            const { outputActive: recording } = await this.client.call('GetRecordStatus');
            this.recording = recording;
            const { outputActive: streaming } = await this.client.call('GetStreamStatus');
            this.streaming = streaming;
            this.connected = true;
            this._retrying = false;
            this.log.info(`obs: conectado en el puerto ${port}, ${this.sceneNames.length} escena(s), ${this.inputNames.length} fuente(s)`);
            this._emit('connect');
            this._emit('scenes', this.sceneNames);
        } catch (err) {
            // Una sola línea por racha de reintentos, no una cada 5 segundos con OBS cerrado.
            if (!this._retrying) {
                this.log.info(`obs: esperando a OBS (${err.message}), reintentando cada ${RETRY_MS}ms`);
                this._retrying = true;
            }
            setTimeout(() => this._attempt(), RETRY_MS);
        }
    }

    _onDisconnect() {
        if (!this.connected) return;
        this.connected = false;
        this.log.info('obs: se cortó la conexión, reintentando');
        this._emit('disconnect');
        setTimeout(() => this._attempt(), RETRY_MS);
    }

    /** @param {string} sceneName */
    async setScene(sceneName) {
        if (!this.connected) throw new Error('not connected to OBS');
        await this.client.call('SetCurrentProgramScene', { sceneName });
    }

    /**
     * Moves the current scene forward or backward through `sceneNames` (which
     * is already in the same top-to-bottom order OBS's own scene list shows —
     * see the `.reverse()` note above), wrapping around at either end. No
     * OBS request for "next"/"previous" exists; this is just `setScene()`
     * with the target computed from the list this class already keeps.
     *
     * @param {1 | -1} delta
     */
    async stepScene(delta) {
        if (!this.connected) throw new Error('not connected to OBS');
        if (!this.sceneNames.length) return;
        const index = this.sceneNames.indexOf(this.currentScene);
        const nextIndex = index === -1 ? 0 : (index + delta + this.sceneNames.length) % this.sceneNames.length;
        await this.setScene(this.sceneNames[nextIndex]);
    }

    async _refreshInputs() {
        try {
            const { inputs } = await this.client.call('GetInputList');
            this.inputNames = inputs.map(input => input.inputName);
            // La lista cambió: vale la pena reintentar cualquier fuente que antes había fallado.
            this._attempted.clear();
            this._emit('inputs', this.inputNames);
        } catch (err) {
            this.log.error(`obs: no se pudo leer la lista de fuentes: ${err.message}`);
        }
    }

    /** @returns {boolean|null} `null` when this input's mute state hasn't been asked for yet — see `refreshInputState`. */
    isMuted(inputName) {
        return this._muteStates.has(inputName) ? this._muteStates.get(inputName) : null;
    }

    /** @returns {{mul: number, db: number}|null} same lazy rule as `isMuted`. */
    volumeState(inputName) {
        return this._volumeStates.get(inputName) || null;
    }

    /**
     * Populates the mute/volume cache for one input. Nothing calls `GetInputMute`
     * or `GetInputVolume` for every input on connect — only a key that actually
     * references that input triggers this, the first time it appears.
     *
     * Only ever runs once per input per connection (`_attempted` guards it) —
     * without that, a key bound to a name OBS doesn't recognise would fire this
     * again every time it repaints, since a failed lookup never becomes "known".
     */
    async refreshInputState(inputName) {
        if (!this.connected || !inputName || this._attempted.has(inputName)) return;
        this._attempted.add(inputName);
        try {
            const [{ inputMuted }, { inputVolumeMul, inputVolumeDb }] = await Promise.all([
                this.client.call('GetInputMute', { inputName }),
                this.client.call('GetInputVolume', { inputName })
            ]);
            this._muteStates.set(inputName, inputMuted);
            this._volumeStates.set(inputName, { mul: inputVolumeMul, db: inputVolumeDb });
        } catch (err) {
            this.log.error(`obs: no se pudo leer el estado de "${inputName}": ${err.message}`);
        }
    }

    /** @param {string} inputName */
    async toggleMute(inputName) {
        if (!this.connected) throw new Error('not connected to OBS');
        await this.client.call('ToggleInputMute', { inputName });
        // No hace falta actualizar `_muteStates` acá: OBS siempre emite
        // `InputMuteStateChanged` en respuesta, y ese es el único lugar que escribe el caché.
    }

    /** @param {string} inputName @param {number} deltaDb */
    async adjustVolume(inputName, deltaDb) {
        if (!this.connected) throw new Error('not connected to OBS');
        const current = this._volumeStates.get(inputName)?.db
            ?? (await this.client.call('GetInputVolume', { inputName })).inputVolumeDb;
        const next = Math.min(26, Math.max(-100, current + deltaDb));
        await this.client.call('SetInputVolume', { inputName, inputVolumeDb: next });
    }

    async toggleRecording() {
        if (!this.connected) throw new Error('not connected to OBS');
        await this.client.call('ToggleRecord');
        // No hace falta actualizar `this.recording` acá: `RecordStateChanged` llega solo.
    }

    async toggleStreaming() {
        if (!this.connected) throw new Error('not connected to OBS');
        await this.client.call('ToggleStream');
        // Mismo trato que toggleRecording(): `StreamStateChanged` llega solo.
    }

    /** @param {string} sceneName @returns {Promise<string[]>} nombres de fuente, uno por ítem de la escena. */
    async sceneItems(sceneName) {
        if (!this.connected || !sceneName) return [];
        try {
            const { sceneItems } = await this.client.call('GetSceneItemList', { sceneName });
            return sceneItems.map(item => item.sourceName);
        } catch (err) {
            this.log.error(`obs: no se pudieron leer las fuentes de "${sceneName}": ${err.message}`);
            return [];
        }
    }

    /**
     * El mismo nombre de fuente puede aparecer en varias escenas con un
     * `sceneItemId` distinto en cada una — por eso la clave de caché es el par
     * completo, no solo `sourceName`. Se resuelve una vez con `GetSceneItemId`
     * y de ahí en más se sirve del caché.
     */
    async _resolveSceneItemId(sceneName, sourceName) {
        const key = `${sceneName}::${sourceName}`;
        if (this._sceneItemIds.has(key)) return this._sceneItemIds.get(key);
        const { sceneItemId } = await this.client.call('GetSceneItemId', { sceneName, sourceName });
        this._sceneItemIds.set(key, sceneItemId);
        return sceneItemId;
    }

    /** @returns {boolean|null} `null` cuando todavía no se le preguntó a OBS — ver `refreshVisibility`. */
    isVisible(sceneName, sourceName) {
        const key = `${sceneName}::${sourceName}`;
        return this._visibilityStates.has(key) ? this._visibilityStates.get(key) : null;
    }

    /**
     * Igual que `refreshInputState`: puebla el caché de un solo par
     * escena+fuente, una sola vez (`_visibilityAttempted` guarda contra el
     * mismo loop que ese comentario describe si esto se llamara desde un
     * repintado en vez de solo desde `willAppear`/`didReceiveSettings`/`connect`).
     */
    async refreshVisibility(sceneName, sourceName) {
        if (!this.connected || !sceneName || !sourceName) return;
        const key = `${sceneName}::${sourceName}`;
        if (this._visibilityAttempted.has(key)) return;
        this._visibilityAttempted.add(key);
        try {
            const sceneItemId = await this._resolveSceneItemId(sceneName, sourceName);
            const { sceneItemEnabled } = await this.client.call('GetSceneItemEnabled', { sceneName, sceneItemId });
            this._visibilityStates.set(key, sceneItemEnabled);
        } catch (err) {
            this.log.error(`obs: no se pudo leer la visibilidad de "${sourceName}" en "${sceneName}": ${err.message}`);
        }
    }

    /** @param {string} sceneName @param {string} sourceName */
    async toggleVisibility(sceneName, sourceName) {
        if (!this.connected) throw new Error('not connected to OBS');
        const sceneItemId = await this._resolveSceneItemId(sceneName, sourceName);
        const { sceneItemEnabled } = await this.client.call('GetSceneItemEnabled', { sceneName, sceneItemId });
        await this.client.call('SetSceneItemEnabled', { sceneName, sceneItemId, sceneItemEnabled: !sceneItemEnabled });
        // No hace falta actualizar `_visibilityStates` acá: `SceneItemEnableStateChanged`
        // llega solo, mismo patrón que `toggleMute`/`toggleRecording`.
    }
}

module.exports = { Obs };
