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
        this._retrying = false;
        this._listeners = { connect: [], disconnect: [], scenes: [], sceneChange: [] };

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
            this.connected = true;
            this._retrying = false;
            this.log.info(`obs: conectado en el puerto ${port}, ${this.sceneNames.length} escena(s)`);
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
}

module.exports = { Obs };
