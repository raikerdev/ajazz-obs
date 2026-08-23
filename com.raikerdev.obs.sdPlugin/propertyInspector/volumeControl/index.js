/// <reference path="../utils/common.js" />
/// <reference path="../utils/action.js" />

// See propertyInspector/sceneSwitch/index.js for what each of these does — this
// is the same shape, just picking an audio input instead of a scene. The dial
// step size (dB per tick) and the mute-on-press behaviour live in
// plugin/index.js, not here — this screen only picks which input to control.
const $local = true, $back = true, $dom = {
    main: $('.sdpi-wrapper'),
    input: $('#inputSelect'),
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

/** The input this instance has saved, kept locally so an `inputs` push (with no settings) does not lose it. */
let savedInput = '';

function setStatus(text, isError = false) {
    $dom.status.textContent = text;
    $dom.status.classList.toggle('error', isError);
}

function renderInputs(inputs) {
    $dom.input.innerHTML = '';
    for (const name of inputs) {
        const option = document.createElement('option');
        option.value = name;
        option.textContent = name;
        $dom.input.appendChild(option);
    }
    if (savedInput && inputs.includes(savedInput)) $dom.input.value = savedInput;
}

/** @param {{settings?: object, inputs?: string[], connected: boolean}} state */
function applyState({ settings, inputs, connected }) {
    if (settings) savedInput = settings.inputName || '';
    renderInputs(inputs || []);
    $dom.input.disabled = !connected || !(inputs || []).length;

    if (!connected) setStatus(t('Waiting for OBS...'), true);
    else if (!inputs?.length) setStatus(t('No audio sources found.'), true);
    else setStatus(t('Connected to OBS.'));
}

/** Persists the chosen input through the host. `change`, not `input`: a select fires `change` on pick anyway. */
function save() {
    savedInput = $dom.input.value;
    if (!savedInput) return;
    $websocket.saveData({ inputName: savedInput });
}

$dom.input.addEventListener('change', save);

const $propEvent = {
    didReceiveGlobalSettings() { },

    didReceiveSettings({ settings }) {
        if (settings) {
            savedInput = settings.inputName || '';
            if (savedInput) $dom.input.value = savedInput;
        }
    },

    sendToPropertyInspector(payload) {
        if (payload?.type === 'config') applyState(payload);
        else if (payload?.type === 'inputs') applyState({ inputs: payload.inputs, connected: payload.connected });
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
