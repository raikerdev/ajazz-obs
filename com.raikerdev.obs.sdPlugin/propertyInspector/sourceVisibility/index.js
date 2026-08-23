/// <reference path="../utils/common.js" />
/// <reference path="../utils/action.js" />

// Two cascading selects, unlike the single-dropdown screens: which sources
// exist depends on which scene is picked, so the source list is fetched fresh
// from the plugin every time the scene selection changes (`getItems`), not
// bundled into the initial `getConfig` reply like `scenes` is.
const $local = true, $back = true, $dom = {
    main: $('.sdpi-wrapper'),
    scene: $('#sceneSelect'),
    source: $('#sourceSelect'),
    status: $('#status')
};

/** @param {string} text English source */
function t(text) {
    return $lang?.[text] || text;
}

const hostConnect = connectElgatoStreamDeckSocket;
window.connectMiraBoxSDSocket = window.connectElgatoStreamDeckSocket = function (...args) {
    return hostConnect.apply(this, args);
};

/** What this instance has saved, kept locally so a push with no settings does not lose it. */
let savedScene = '';
let savedSource = '';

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

function renderSources(sources) {
    $dom.source.innerHTML = '';
    for (const name of sources) {
        const option = document.createElement('option');
        option.value = name;
        option.textContent = name;
        $dom.source.appendChild(option);
    }
    if (savedSource && sources.includes(savedSource)) $dom.source.value = savedSource;
}

function requestSources(sceneName) {
    if (!sceneName) {
        renderSources([]);
        return;
    }
    $websocket.sendToPlugin({ type: 'getItems', sceneName });
}

/** @param {{settings?: object, scenes?: string[], connected: boolean}} state */
function applyState({ settings, scenes, connected }) {
    if (settings) {
        savedScene = settings.sceneName || '';
        savedSource = settings.sourceName || '';
    }
    renderScenes(scenes || []);
    $dom.scene.disabled = !connected || !(scenes || []).length;

    if (!connected) {
        setStatus(t('Waiting for OBS...'), true);
        return;
    }
    if (!scenes?.length) {
        setStatus(t('No scenes found.'), true);
        return;
    }
    setStatus(t('Connected to OBS.'));
    if ($dom.scene.value) requestSources($dom.scene.value);
}

/** @param {{sceneName: string, items: string[]}} reply */
function applyItems({ sceneName, items }) {
    // The user may have already picked a different scene by the time this
    // reply lands — a stale reply for an old selection should not overwrite it.
    if (sceneName !== $dom.scene.value) return;
    renderSources(items || []);
    $dom.source.disabled = !(items || []).length;
    if (!items?.length) setStatus(t('This scene has no sources.'), true);
    else setStatus(t('Connected to OBS.'));
}

/** Persists the chosen source. `change`, not `input`. */
function saveSource() {
    savedSource = $dom.source.value;
    if (!$dom.scene.value || !savedSource) return;
    $websocket.saveData({ sceneName: $dom.scene.value, sourceName: savedSource });
}

/** The source list depends on the scene, so switching scenes forgets the old source and re-fetches. */
function onSceneChange() {
    savedSource = '';
    requestSources($dom.scene.value);
}

$dom.scene.addEventListener('change', onSceneChange);
$dom.source.addEventListener('change', saveSource);

const $propEvent = {
    didReceiveGlobalSettings() { },

    didReceiveSettings({ settings }) {
        if (settings) {
            savedScene = settings.sceneName || '';
            savedSource = settings.sourceName || '';
            if (savedScene) {
                $dom.scene.value = savedScene;
                requestSources(savedScene);
            }
        }
    },

    sendToPropertyInspector(payload) {
        if (payload?.type === 'config') applyState(payload);
        else if (payload?.type === 'items') applyItems(payload);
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
