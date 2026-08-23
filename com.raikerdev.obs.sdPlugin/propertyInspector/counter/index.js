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
    label: $('#labelInput'),
    step: $('#stepInput'),
    status: $('#status')
};

const DEFAULT_STEP = 1;

/**
 * Translates a string built at runtime, which the SDK's walker never sees
 * because it only runs once over the static markup.
 *
 * Falls back to the English source rather than to `undefined`: a missing key
 * should read a bit foreign, not broken. `$lang` arrives asynchronously, so
 * early calls legitimately fall back too.
 *
 * Careful: `t` must not be shadowed. A `.filter(t => …)` anywhere in this file
 * would hide this function inside that callback. Name loop variables `item`.
 *
 * @param {string} text English source, with `{placeholders}`
 * @param {Record<string, string|number>} [vars]
 */
function t(text, vars) {
    let out = $lang?.[text] || text;
    for (const [key, value] of Object.entries(vars || {})) {
        out = out.split(`{${key}}`).join(value);
    }
    return out;
}

/**
 * The AJAZZ host has been observed calling `connectMiraBoxSDSocket` instead of
 * the Elgato name that `utils/action.js` declares. Defining both costs nothing
 * and covers the two spellings seen in the wild.
 *
 * Wrapping the entry point — rather than reacting to the plugin's first reply —
 * is also what lets the form lay itself out the moment the host connects:
 * `action.js` sets `$action` synchronously before opening the socket. Do it any
 * later and the fields stay hidden whenever the plugin is slow to answer.
 */
const hostConnect = connectElgatoStreamDeckSocket;
window.connectMiraBoxSDSocket = window.connectElgatoStreamDeckSocket = function (...args) {
    return hostConnect.apply(this, args);
};

function setStatus(text, isError = false) {
    $dom.status.textContent = text;
    $dom.status.classList.toggle('error', isError);
}

/** Mirrors the saved settings onto the controls. */
function restore(settings) {
    $dom.label.value = settings?.label || '';
    // `??` and not `||`: 0 is not a valid step here, but in your plugin it may
    // well be a valid value, and `||` would silently replace it.
    $dom.step.value = settings?.step ?? DEFAULT_STEP;
}

/** Persists the current state of the controls through the host. */
function save() {
    const step = Math.min(25, Math.max(1, Number($dom.step.value) || DEFAULT_STEP));
    $websocket.saveData({ label: $dom.label.value.trim(), step });
    setStatus(t('Counting by {step}.', { step }));
}

// `change` and not `input`: typing "15" would otherwise save "1" on the way.
$dom.label.addEventListener('change', save);
$dom.step.addEventListener('change', save);

const $propEvent = {
    didReceiveGlobalSettings() { },

    didReceiveSettings({ settings }) {
        if (settings) restore(settings);
    },

    sendToPropertyInspector(payload) {
        if (payload?.type !== 'config') return;
        restore(payload.settings);
        setStatus(t('Counting by {step}.', { step: payload.settings?.step ?? DEFAULT_STEP }));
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
