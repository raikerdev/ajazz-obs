/// <reference path="../utils/common.js" />
/// <reference path="../utils/action.js" />

// $local: run the SDK's automatic text translation over the static markup. The
//         source text is English and each language file maps it in its
//         Localization block. Beware: the SDK's walker writes `undefined` for
//         any string it cannot find, so every text node needs a key.
// $back:  we decide when the form becomes visible. It is visible from the start,
//         so we never depend on `didReceiveSettings` arriving to show anything.
// $dom:   static elements, looked up once.
const $local = true, $back = true, $dom = {
    main: $('.sdpi-wrapper'),
    scene: $('#sceneSelect'),
    status: $('#status')
};

/**
 * Translates a string built at runtime, which the SDK's walker never sees
 * because it only runs once over the static markup.
 *
 * Careful: `t` must not be shadowed. A `.filter(t => …)` anywhere in this file
 * would hide this function inside that callback. Name loop variables `item`.
 *
 * @param {string} text English source
 */
function t(text) {
    return $lang?.[text] || text;
}

/**
 * The AJAZZ host has been observed calling `connectMiraBoxSDSocket` instead of
 * the Elgato name that `utils/action.js` declares. Defining both costs nothing
 * and covers the two spellings seen in the wild.
 */
const hostConnect = connectElgatoStreamDeckSocket;
window.connectMiraBoxSDSocket = window.connectElgatoStreamDeckSocket = function (...args) {
    return hostConnect.apply(this, args);
};

/** The scene this instance has saved, kept locally so a `scenes` push (with no settings) does not lose it. */
let savedScene = '';

function setStatus(text, isError = false) {
    $dom.status.textContent = text;
    $dom.status.classList.toggle('error', isError);
}

function renderScenes(scenes) {
    $dom.scene.innerHTML = '';
    for (const name of scenes) {
        const option = document.createElement('option');
        option.value = name;
        option.textContent = name;
        $dom.scene.appendChild(option);
    }
    if (savedScene && scenes.includes(savedScene)) $dom.scene.value = savedScene;
}

/** @param {{settings?: object, scenes?: string[], connected: boolean}} state */
function applyState({ settings, scenes, connected }) {
    if (settings) savedScene = settings.sceneName || '';
    renderScenes(scenes || []);
    $dom.scene.disabled = !connected || !(scenes || []).length;

    if (!connected) setStatus(t('Waiting for OBS...'), true);
    else if (!scenes?.length) setStatus(t('No scenes found.'), true);
    else setStatus(t('Connected to OBS.'));
}

/** Persists the chosen scene through the host. `change`, not `input`: a select fires `change` on pick anyway. */
function save() {
    savedScene = $dom.scene.value;
    if (!savedScene) return;
    $websocket.saveData({ sceneName: savedScene });
}

$dom.scene.addEventListener('change', save);

const $propEvent = {
    didReceiveGlobalSettings() { },

    didReceiveSettings({ settings }) {
        if (settings) {
            savedScene = settings.sceneName || '';
            if (savedScene) $dom.scene.value = savedScene;
        }
    },

    sendToPropertyInspector(payload) {
        if (payload?.type === 'config') applyState(payload);
        else if (payload?.type === 'scenes') applyState({ scenes: payload.scenes, connected: payload.connected });
    }
};

// utils/action.js opens the socket when the host calls the entry function, which
// happens after this script runs, so wait for it before asking the plugin for
// anything. One round trip beats depending on host events that may not arrive.
(function requestConfig(attempt = 0) {
    if ($websocket?.readyState === WebSocket.OPEN) {
        $websocket.sendToPlugin({ type: 'getConfig' });
        return;
    }
    if (attempt > 100) {
        setStatus(t('Could not reach the plugin.'), true);
        return;
    }
    setTimeout(() => requestConfig(attempt + 1), 50);
})();
