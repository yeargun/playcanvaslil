// Live gallery: runs the selected example on the upstream engine and on playcanvaslil side by side.

const EXAMPLES = [
    {
        id: 'spinning-cube',
        title: 'Spinning cube',
        blurb: 'A lit, tone-mapped cube with a key and a rim light.',
        hint: 'Drag or swipe to fling it · arrow keys spin · space resets'
    },
    {
        id: 'shadows-clustered',
        title: 'Clustered shadows',
        blurb: 'Five omni lights and a spot light cast shadows through the clustered shadow atlas, under a shadowed directional sun.',
        hint: 'Drag to orbit · wheel or pinch to zoom · space pauses the lights'
    },
    {
        id: 'instanced-field',
        title: 'Instanced field',
        blurb: '5,184 columns in one instanced draw call, their matrices rewritten every frame into a dynamic vertex buffer.',
        hint: 'Click or tap the field for a ripple · drag to orbit · wheel or pinch to zoom · space calms it'
    },
    {
        id: 'gltf-anim',
        title: 'glTF character',
        blurb: 'A skinned glTF character driven by an anim state graph that blends from idle into a flip and back.',
        hint: 'Click, tap or press space to flip · drag to orbit · wheel or pinch to zoom'
    },
    {
        id: 'particles',
        title: 'Particles',
        blurb: 'Two GPU particle systems with curve-driven velocity, scale, colour and alpha.',
        hint: 'Drag to steer the fountain · space pauses'
    },
    {
        id: 'ui-buttons',
        title: 'UI buttons',
        blurb: 'A screen-space UI with tinting buttons and live text over a 3D scene, scaled for portrait and landscape.',
        hint: 'Click or tap the buttons · keys 1, 2, 3 pick a finish · space pauses the spin'
    },
    {
        id: 'ray-picking',
        title: 'Ray picking',
        blurb: 'An orbit camera casts a ray through the pointer against each shape\'s world bounds.',
        hint: 'Hover to highlight · click or tap to select · drag to orbit · arrow keys orbit · Esc clears'
    },
    {
        id: 'render-target-post',
        title: 'Render target post',
        blurb: 'The scene renders into a multisampled render target; a full-screen shader adds lens warp, chromatic aberration, scanlines and a vignette.',
        hint: 'Move or drag to aim the lens · space bypasses the effect'
    }
];

const ENGINES = {
    upstream: { url: new URL('./engines/playcanvas.mjs', import.meta.url).href, marks: ['/engines/playcanvas.mjs'] },
    lil: { url: new URL('./engines/playcanvaslil.mjs', import.meta.url).href, marks: ['/engines/playcanvaslil.mjs', '/upstream/engine/src/'] }
};
const WINDOW = 120;

const byId = id => document.getElementById(id);
const panes = Object.fromEntries([...document.querySelectorAll('.pane')].map(pane => [pane.dataset.engine, {
    root: pane,
    stage: pane.querySelector('.stage'),
    status: pane.querySelector('[data-status]'),
    fps: pane.querySelector('[data-fps]'),
    ms: pane.querySelector('[data-ms]'),
    /** @type {{ app: any, destroy: () => void } | null} */
    running: null,
    stopMeter: () => {},
    errors: []
}]));

// exposed for the headless checks: per-engine state and errors
window.__gallery = { ready: {}, errors: { upstream: [], lil: [] } };

let generation = 0;
let mode = readMode();

function readMode() {
    const value = new URLSearchParams(location.search).get('engines');
    return value === 'upstream' || value === 'lil' ? value : 'both';
}

function currentExample() {
    const id = location.hash.slice(1);
    return EXAMPLES.find(example => example.id === id) ?? EXAMPLES[0];
}

function median(samples, count) {
    if (count === 0) return NaN;
    const sorted = samples.slice(0, count).sort();
    const middle = count >> 1;
    return count % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) * 0.5;
}

/** Times each frame from 'frameupdate' to 'frameend' and the gaps between frames. */
function attachMeter(pane, app) {
    const work = new Float64Array(WINDOW);
    const gaps = new Float64Array(WINDOW);
    let frames = 0;
    let gapCount = 0;
    let started = 0;
    let previous = 0;
    const onStart = () => {
        const now = performance.now();
        if (previous) gaps[gapCount++ % WINDOW] = now - previous;
        previous = now;
        started = now;
    };
    const onEnd = () => {
        work[frames++ % WINDOW] = performance.now() - started;
    };
    app.on('frameupdate', onStart);
    app.on('frameend', onEnd);
    const show = () => {
        const gap = median(gaps, Math.min(gapCount, WINDOW));
        const ms = median(work, Math.min(frames, WINDOW));
        pane.fps.textContent = Number.isFinite(gap) && gap > 0 ? (1000 / gap).toFixed(0) : '–';
        pane.ms.textContent = Number.isFinite(ms) ? ms.toFixed(2) : '–';
    };
    const timer = setInterval(show, 250);
    return () => {
        clearInterval(timer);
        app.off('frameupdate', onStart);
        app.off('frameend', onEnd);
    };
}

function firstFrame(stack) {
    const lines = String(stack ?? '').split('\n').map(line => line.trim());
    return lines.find(line => line.startsWith('at ') || /@.+:\d+/.test(line)) ?? '';
}

function showError(pane, engine, error, phase) {
    const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    const frame = firstFrame(error?.stack);
    window.__gallery.errors[engine].push({ phase, message, frame });
    if (pane.errors.length === 0) {
        pane.status.hidden = false;
        pane.status.className = 'status error';
        pane.status.textContent = '';
        const title = document.createElement('strong');
        title.textContent = phase === 'start' ? 'Failed to start' : 'Runtime error';
        const text = document.createElement('span');
        text.textContent = message;
        pane.status.append(title, text);
        if (frame) {
            const where = document.createElement('code');
            where.textContent = frame;
            pane.status.append(where);
        }
    }
    pane.errors.push(message);
}

function stop(pane) {
    pane.stopMeter();
    pane.stopMeter = () => {};
    if (pane.running) {
        try {
            pane.running.destroy();
        } catch (error) {
            console.warn('destroy failed', error);
        }
        pane.running = null;
    }
    pane.stage.querySelector('canvas')?.remove();
    pane.errors = [];
    pane.fps.textContent = '–';
    pane.ms.textContent = '–';
}

async function launch(engine, example, token) {
    const pane = panes[engine];
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label', `${example.title} on ${engine === 'lil' ? 'playcanvaslil' : 'upstream playcanvas'}`);
    pane.stage.prepend(canvas);
    pane.status.hidden = false;
    pane.status.className = 'status';
    pane.status.textContent = 'Loading engine';
    window.__gallery.ready[engine] = false;
    try {
        const [pc, app] = await Promise.all([
            import(ENGINES[engine].url),
            import(new URL(`./examples/${example.id}/app.js`, import.meta.url).href)
        ]);
        if (token !== generation) return;
        pane.status.textContent = 'Starting';
        const running = await app.start(pc, canvas);
        if (token !== generation) {
            running.destroy();
            return;
        }
        pane.running = running;
        pane.stopMeter = attachMeter(pane, running.app);
        if (pane.errors.length === 0) pane.status.hidden = true;
        window.__gallery.ready[engine] = true;
    } catch (error) {
        if (token === generation) showError(pane, engine, error, 'start');
        console.error(`[${engine}]`, error);
    }
}

function run() {
    const example = currentExample();
    const token = ++generation;
    byId('example-title').textContent = example.title;
    byId('example-blurb').textContent = example.blurb;
    byId('example-hint').textContent = example.hint;
    const source = byId('example-source');
    source.href = `./examples/${example.id}/app.js`;
    source.textContent = `examples/${example.id}/app.js`;
    for (const link of document.querySelectorAll('#picker a')) {
        if (link.dataset.id === example.id) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    }
    for (const button of document.querySelectorAll('#mode button')) {
        button.setAttribute('aria-checked', String(button.dataset.mode === mode));
    }
    document.querySelector('.duel').dataset.mode = mode;
    window.__gallery.errors = { upstream: [], lil: [] };
    for (const [engine, pane] of Object.entries(panes)) {
        stop(pane);
        const active = mode === 'both' || mode === engine;
        pane.root.hidden = !active;
        if (active) launch(engine, example, token);
    }
}

// errors thrown later, inside an engine's frame loop, are attributed by their stack
function attribute(error) {
    const stack = String(error?.stack ?? '');
    if (ENGINES.lil.marks.some(mark => stack.includes(mark))) return 'lil';
    if (ENGINES.upstream.marks.some(mark => stack.includes(mark))) return 'upstream';
    return null;
}
const onAsyncError = (error) => {
    const engine = attribute(error);
    if (engine && panes[engine].running) showError(panes[engine], engine, error, 'frame');
};
window.addEventListener('error', event => onAsyncError(event.error));
window.addEventListener('unhandledrejection', event => onAsyncError(event.reason));

const picker = byId('picker');
for (const example of EXAMPLES) {
    const link = document.createElement('a');
    link.href = `#${example.id}`;
    link.dataset.id = example.id;
    link.textContent = example.title;
    picker.append(link);
}
for (const button of document.querySelectorAll('#mode button')) {
    button.addEventListener('click', () => {
        mode = button.dataset.mode;
        const url = new URL(location.href);
        if (mode === 'both') url.searchParams.delete('engines');
        else url.searchParams.set('engines', mode);
        history.replaceState(null, '', url);
        run();
    });
}
window.addEventListener('hashchange', run);
run();
