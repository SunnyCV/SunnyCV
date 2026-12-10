/* LuvOS 95: power on, boot, desktop, and the LuvNet Navigator browser */
(function () {
    'use strict';

    const $ = s => document.querySelector(s);
    const SITES = window.LUV_SITES || [];
    const touch = matchMedia('(hover: none)').matches;
    const small = () => innerWidth < 700;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const PORTFOLIO = '../portfolio/';
    const EMAIL = 'barrioscharles97@gmail.com';

    /* ───────────────────────── sound (all original, synthesized live) ───────────────────────── */
    const Sound = (() => {
        let ctx = null, out = null, muted = false;
        function init() {
            if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            ctx = new AC();
            out = ctx.createGain(); out.gain.value = .55;
            // a little room: a short feedback echo
            const dly = ctx.createDelay(); dly.delayTime.value = .19;
            const fb = ctx.createGain(); fb.gain.value = .28;
            const wet = ctx.createGain(); wet.gain.value = .3;
            out.connect(ctx.destination); out.connect(dly); dly.connect(fb); fb.connect(dly); dly.connect(wet); wet.connect(ctx.destination);
        }
        function tone(f, t0, dur, { type = 'sine', vol = .2, attack = .01, glide } = {}) {
            if (!ctx || muted) return;
            const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + t0;
            o.type = type; o.frequency.setValueAtTime(f, t);
            if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
            g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
            o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .05);
        }
        function noise(t0, dur, vol, freq) {
            if (!ctx || muted) return;
            const n = Math.floor(ctx.sampleRate * dur), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
            for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
            const s = ctx.createBufferSource(); s.buffer = b;
            const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = .8;
            const g = ctx.createGain(); g.gain.value = vol;
            s.connect(f); f.connect(g); g.connect(out); s.start(ctx.currentTime + t0);
        }
        const N = m => 440 * Math.pow(2, (m - 69) / 12);
        return {
            init,
            get muted() { return muted; },
            toggle() { muted = !muted; return muted; },
            beep() { tone(988, 0, .16, { type: 'square', vol: .08 }); },
            seek() { for (let i = 0; i < 5; i++) noise(i * .07 + Math.random() * .03, .04, .5, 2600 + Math.random() * 1600); },
            // the LuvOS startup chime: a warm, rising major-ninth bloom
            chime() {
                [[60, 0], [64, .12], [67, .24], [71, .36], [74, .5], [79, .66]].forEach(([m, t]) => {
                    tone(N(m), t, 2.6 - t, { type: 'triangle', vol: .13, attack: .03 });
                    tone(N(m + 12), t + .01, 1.6 - t * .5, { type: 'sine', vol: .05, attack: .02 });
                });
                tone(N(48), 0, 2.8, { type: 'sine', vol: .14, attack: .2 });
            },
            click() { tone(1800, 0, .03, { type: 'square', vol: .03 }); },
            open() { tone(N(72), 0, .12, { type: 'triangle', vol: .08 }); tone(N(79), .06, .16, { type: 'triangle', vol: .08 }); },
            error() { tone(N(76), 0, .5, { type: 'sine', vol: .16 }); tone(N(69), .13, .7, { type: 'sine', vol: .14 }); },
            close() { tone(N(79), 0, .1, { type: 'triangle', vol: .06 }); tone(N(72), .05, .14, { type: 'triangle', vol: .06 }); },
            shutdown() { [[79, 0], [74, .2], [71, .4], [67, .6], [60, .85]].forEach(([m, t]) => tone(N(m), t, 1.4, { type: 'triangle', vol: .12, attack: .03 })); }
        };
    })();

    /* ───────────────────────── boot sequence ───────────────────────── */
    const show = id => { document.querySelectorAll('.screen').forEach(s => { s.hidden = s.id !== id; }); };
    const wait = ms => new Promise(r => setTimeout(r, calm ? Math.min(ms, 150) : ms));
    let booting = false;

    async function boot() {
        if (booting) return; booting = true;
        Sound.init();
        show('bios');
        const out = $('#biosText');
        out.innerHTML = '';
        Sound.beep();
        const lines = [
            ['LuvBIOS Version 4.51PG, An Energy Star Ally', 120],
            ['Main Processor : Creativity @ 100 MHz', 160],
            ['Memory Test    : <span class="ok">640K OK</span>', 380],
            ['', 60],
            ['Detecting IDE Primary Master   ... <span class="ok">Ideas.sys</span>', 260],
            ['Detecting IDE Primary Slave    ... <span class="ok">Coffee (Full)</span>', 260],
            ['Detecting IDE Secondary Master ... <span class="ok">Good Vibes</span>', 260],
            ['', 60],
            ['Loading portfolio drivers ...... <span class="ok">7 websites found</span>', 420],
            ['Starting LuvOS 95 ...', 520]
        ];
        for (const [l, ms] of lines) {
            out.innerHTML = out.innerHTML.replace(' class="cur"', '') + '<span class="cur">' + l + '</span>\n';
            if (l.includes('Detecting') || l.includes('Loading')) Sound.seek();
            await wait(ms);
        }
        await wait(300);
        show('splash');
        const bar = $('.splash-bar i');
        bar.style.width = '0%';
        for (let i = 1; i <= 12; i++) { bar.style.width = (i / 12 * 100) + '%'; if (i % 3 === 0) Sound.seek(); await wait(170 + Math.random() * 160); }
        await wait(350);
        desktop();
        booting = false;
    }

    function desktop() {
        show('desktop');
        Sound.init();
        Sound.chime();
        if (!$('#icons').children.length) buildDesktop();
        placeTip();
    }

    $('.power-btn').addEventListener('click', boot);
    $('[data-skip]').addEventListener('click', () => { Sound.init(); desktop(); });
    addEventListener('keydown', e => { if (!$('#power').hidden && (e.key === 'Enter' || e.key === ' ')) boot(); });
    $('.off-again').addEventListener('click', boot);

    /* ───────────────────────── pixel-art icons (original, drawn on a 16×16 grid) ───────────────────────── */
    const svg = (body) => `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
    const ICON = {
        computer: svg('<path fill="#d4d0c8" d="M2 2h12v9H2z"/><path fill="#808080" d="M2 10h12v1H2zM13 2h1v9h-1z"/><path fill="#fff" d="M2 2h12v1H2zM2 2h1v8H2z"/><path fill="#0a246a" d="M4 4h8v5H4z"/><path fill="#3a6ea5" d="M5 5h3v1H5z"/><path fill="#ff3b6b" d="M9 6h1v1H9zM10 5h1v1h-1zM8 5h1v1H8z"/><path fill="#d4d0c8" d="M5 12h6v1H5zM3 13h10v2H3z"/><path fill="#808080" d="M3 14h10v1H3z"/><path fill="#000" d="M3 15h10v1H3z"/>'),
        browser: svg('<circle cx="8" cy="8" r="7" fill="#1d74c4"/><path fill="#5fd17a" d="M4 4h3v2h2v2H7v3H5V8H3V6h1zM10 9h3v2h-1v2h-2z"/><path fill="#fff" opacity=".35" d="M4 3h4v1H4zM3 4h1v2H3z"/><path fill="#ff3b6b" d="M9 2h2v1h1v1h1V3h1V2h-1V1h-2v1H9z"/><path fill="#ff3b6b" d="M10 2h4v2h-1v1h-1v1h-1V5h-1V4H9V2z"/>'),
        folder: svg('<path fill="#c79a1c" d="M1 3h5l1 1h8v10H1z"/><path fill="#ffd75e" d="M1 5h14v9H1z"/><path fill="#fff3b0" d="M1 5h14v1H1z"/><path fill="#9c7410" d="M1 13h14v1H1z"/>'),
        folderLock: svg('<path fill="#c79a1c" d="M1 3h5l1 1h8v10H1z"/><path fill="#ffd75e" d="M1 5h14v9H1z"/><path fill="#fff3b0" d="M1 5h14v1H1z"/><path fill="#9c7410" d="M1 13h14v1H1z"/><path fill="#333" d="M9 8h5v5H9z"/><path fill="#333" d="M10 6h3v1h1v1h-1V7h-3v1H9V7h1z"/><path fill="#ffd75e" d="M11 10h1v2h-1z"/>'),
        note: svg('<path fill="#fff" d="M3 1h8l2 2v12H3z"/><path fill="#808080" d="M12 3h1v12h-1zM3 14h10v1H3z"/><path fill="#1d74c4" d="M5 4h6v1H5zM5 6h6v1H5zM5 8h6v1H5zM5 10h4v1H5z"/><path fill="#c0c0c0" d="M11 1h1v2h2v1h-3z"/>'),
        bin: svg('<path fill="#a9a9a9" d="M4 4h8v11H4z"/><path fill="#e0e0e0" d="M5 5h1v9H5zM8 5h1v9H8zM11 5h1v9h-1z" opacity=".7"/><path fill="#707070" d="M3 3h10v2H3z"/><path fill="#707070" d="M6 2h4v1H6z"/><path fill="#5fd17a" d="M7 7h2v1h1v2H9v1H7v-1H6V8h1z"/>'),
        game: svg('<path fill="#c0c0c0" d="M1 1h14v14H1z"/><path fill="#fff" d="M1 1h14v1H1zM1 1h1v14H1z"/><path fill="#808080" d="M2 14h13v1H2zM14 2h1v13h-1z"/><path fill="#000" d="M7 4h2v1h1v1h1v4h-1v1H9v1H7v-1H6v-1H5V6h1V5h1z"/><path fill="#fff" d="M7 6h1v1H7z"/><path fill="#ff3b6b" d="M4 3h1v1H4zM11 3h1v1h-1zM3 8h1v1H3zM12 8h1v1h-1zM4 12h1v1H4zM11 12h1v1h-1z"/>'),
        psd: svg('<path fill="#fff" d="M3 1h8l2 2v12H3z"/><path fill="#808080" d="M12 3h1v12h-1zM3 14h10v1H3z"/><path fill="#001e36" d="M4 6h8v6H4z"/><path fill="#31a8ff" d="M5 7h2v1H5zM5 8h1v3H5zM7 8h1v1H7zM6 9h1v1H6zM9 7h2v1H9zM9 8h1v1H9zM9 9h2v1H9zM10 10h1v1h-1zM9 11h1v-1h1v1z"/>'),
        warn: svg('<path fill="#ffd400" d="M7 1h2v1h1v2h1v2h1v2h1v2h1v2h1v3H1v-3h1v-2h1V8h1V6h1V4h1V2h1z"/><path fill="#000" d="M7 5h2v5H7zM7 11h2v2H7z"/>'),
        info: svg('<circle cx="8" cy="8" r="7" fill="#1d74c4"/><path fill="#fff" d="M7 3h2v2H7zM6 6h3v6h1v1H6v-1h1V7H6z"/>')
    };

    /* the desktop's contents: only LuvNet actually opens; everything else has something to say */
    const ITEMS = [
        { id: 'computer', name: 'My Luv Computer', icon: 'computer', say: ['info', 'System Properties', 'LuvOS 95<br>Processor: Creativity @ 100 MHz<br>Memory: 640K of pure luv<br>Status: running on coffee and good vibes.'] },
        { id: 'browser', name: 'LuvNet Navigator', icon: 'browser', go: true },
        { id: 'secret', name: 'Top Secret Designs', icon: 'folderLock', say: ['warn', 'Access Denied', 'These designs are so good they\'re classified.<br>Clearance level required: <b>Hire Charles</b>.'] },
        { id: 'homework', name: 'Homework', icon: 'folder', say: ['info', 'Homework', 'This folder is empty.<br>(Please don\'t tell Hunter College.)'] },
        { id: 'todo', name: 'todo.txt', icon: 'note', say: ['info', 'todo.txt - Notepad', '1. Design everything<br>2. Make it move<br>3. Make it work on phones<br>4. Sleep (optional)'] },
        { id: 'psd', name: 'logo_FINAL_final_v7.psd', icon: 'psd', say: ['warn', 'Cannot Open File', 'This file isn\'t final.<br>It\'s never final.'] },
        { id: 'game', name: 'Pixel Sweep.exe', icon: 'game', say: ['warn', 'Pixel Sweep', 'Error 404: free time not found.<br>Try again after the next deadline.'] },
        { id: 'bin', name: 'Recycle Bin', icon: 'bin', say: ['info', 'Recycle Bin', 'Full of bad ideas.<br>Emptying it would take years.'] }
    ];

    function layoutSpot(i) {
        // a column down the left edge (wrapping into more columns when the screen is short)
        const h = innerHeight - 40, step = small() ? 92 : 96, rows = Math.max(3, Math.floor((h - 12) / step));
        return { x: 10 + Math.floor(i / rows) * (small() ? 86 : 94), y: 10 + (i % rows) * step };
    }

    let tipFor = null;
    function buildDesktop() {
        const wrap = $('#icons');
        ITEMS.forEach((it, i) => {
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'icon' + (it.go ? ' go' : ''); b.dataset.id = it.id;
            b.innerHTML = ICON[it.icon] + '<span>' + it.name + '</span>';
            const p = layoutSpot(i); b.style.left = p.x + 'px'; b.style.top = p.y + 'px';
            wrap.appendChild(b);
            if (it.go) tipFor = b;
            wireIcon(b, it);
        });
        $('#tip').innerHTML = touch ? '<b>Psst!</b> Tap <u>LuvNet</u> to see my websites' : '<b>Psst!</b> Double-click <u>LuvNet</u> to see my websites';
        // clicking empty desktop clears the selection
        $('#desktop').addEventListener('pointerdown', e => {
            if (!e.target.closest('.icon, .win, .taskbar, .start-menu')) document.querySelectorAll('.icon.sel').forEach(x => x.classList.remove('sel'));
            if (!e.target.closest('.start-menu, #startBtn')) toggleStart(false);
        });
    }
    function placeTip() {
        if (!tipFor) return;
        const r = tipFor.getBoundingClientRect();
        const t = $('#tip'); t.style.left = (r.right + 12) + 'px'; t.style.top = (r.top + 6) + 'px';
    }
    addEventListener('resize', () => {
        document.querySelectorAll('.icon').forEach((b, i) => { if (!b.dataset.moved) { const p = layoutSpot(i); b.style.left = p.x + 'px'; b.style.top = p.y + 'px'; } });
        placeTip(); fitWindows();
    });

    // icons: select, drag anywhere, double-click (or tap on touch) to open
    function wireIcon(b, it) {
        let sx, sy, ox, oy, moved = false, lastTap = 0;
        b.addEventListener('pointerdown', e => {
            e.preventDefault();
            document.querySelectorAll('.icon.sel').forEach(x => x !== b && x.classList.remove('sel'));
            b.classList.add('sel'); Sound.click();
            sx = e.clientX; sy = e.clientY; ox = b.offsetLeft; oy = b.offsetTop; moved = false;
            b.setPointerCapture(e.pointerId);
        });
        b.addEventListener('pointermove', e => {
            if (!b.hasPointerCapture(e.pointerId)) return;
            const dx = e.clientX - sx, dy = e.clientY - sy;
            if (!moved && Math.hypot(dx, dy) < 6) return;
            moved = true; b.classList.add('dragging'); b.dataset.moved = '1';
            b.style.left = Math.max(0, Math.min(innerWidth - b.offsetWidth, ox + dx)) + 'px';
            b.style.top = Math.max(0, Math.min(innerHeight - 40 - b.offsetHeight, oy + dy)) + 'px';
            if (b === tipFor) placeTip();
        });
        b.addEventListener('pointerup', e => {
            b.classList.remove('dragging');
            if (moved) return;
            const now = Date.now();
            if (now - lastTap < 420 || (touch && it.go)) { activate(it); lastTap = 0; } else lastTap = now;
        });
        b.addEventListener('keydown', e => { if (e.key === 'Enter') activate(it); });
    }
    function activate(it) {
        if (it.go) { openBrowser(); return; }
        const [ico, title, text] = it.say;
        dialog(ico, title, text);
    }

    /* ───────────────────────── windows ───────────────────────── */
    let z = 10;
    const wins = new Map();
    function makeWindow({ id, title, icon, cls = '', w, h, x, y, body, maximized }) {
        if (wins.has(id)) { focus(wins.get(id)); return wins.get(id); }
        const el = document.createElement('div');
        el.className = 'win opening ' + cls; el.dataset.id = id; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', title);
        el.innerHTML = `<div class="titlebar">${ICON[icon] ? ICON[icon].replace('<svg', '<svg class="t-ico"') : ''}<span class="t-txt">${title}</span>` +
            (cls.includes('browser') ? '<button class="tb-btn" data-min aria-label="Minimize">_</button><button class="tb-btn" data-max aria-label="Maximize">□</button>' : '') +
            '<button class="tb-btn" data-close aria-label="Close">×</button></div><div class="win-body"></div>';
        el.querySelector('.win-body').append(body);
        $('#windows').append(el);
        const W = Math.min(w, innerWidth - 8), H = Math.min(h, innerHeight - 48);
        el.style.width = W + 'px'; el.style.height = H ? H + 'px' : '';
        el.style.left = (x ?? (innerWidth - W) / 2) + 'px'; el.style.top = (y ?? Math.max(8, (innerHeight - 40 - (H || 180)) / 2)) + 'px';
        el.addEventListener('animationend', () => el.classList.remove('opening'), { once: true });
        el.addEventListener('pointerdown', () => focus(el));
        el.querySelector('[data-close]').addEventListener('click', () => closeWin(el));
        const mx = el.querySelector('[data-max]'); if (mx) mx.addEventListener('click', () => toggleMax(el));
        const mn = el.querySelector('[data-min]'); if (mn) mn.addEventListener('click', () => minimize(el));
        el.querySelector('.titlebar').addEventListener('dblclick', e => { if (mx && !e.target.closest('button')) toggleMax(el); });
        dragByTitle(el);
        wins.set(id, el);
        addTask(el, title, icon);
        if (maximized) toggleMax(el, true);
        focus(el); Sound.open();
        return el;
    }
    function focus(el) {
        el.style.zIndex = ++z; el.hidden = false;
        document.querySelectorAll('.win').forEach(w => w.classList.toggle('active', w === el));
        document.querySelectorAll('.task').forEach(t => t.classList.toggle('on', t.dataset.id === el.dataset.id));
    }
    function closeWin(el) {
        Sound.close(); el.remove(); wins.delete(el.dataset.id);
        const t = document.querySelector(`.task[data-id="${el.dataset.id}"]`); if (t) t.remove();
    }
    function minimize(el) { el.hidden = true; el.classList.remove('active'); const t = document.querySelector(`.task[data-id="${el.dataset.id}"]`); if (t) t.classList.remove('on'); }
    function toggleMax(el, force) {
        const max = force ?? !el.classList.contains('max');
        if (max && !el.classList.contains('max')) el.dataset.prev = JSON.stringify([el.style.left, el.style.top, el.style.width, el.style.height]);
        el.classList.toggle('max', max);
        if (max) Object.assign(el.style, { left: '0px', top: '0px', width: innerWidth + 'px', height: (innerHeight - 40) + 'px' });
        else if (el.dataset.prev) { const [l, t, w, h] = JSON.parse(el.dataset.prev); Object.assign(el.style, { left: l, top: t, width: w, height: h }); }
    }
    function fitWindows() {
        document.querySelectorAll('.win').forEach(el => {
            if (el.classList.contains('max') || small() && el.classList.contains('browser')) { toggleMax(el, true); return; }
            el.style.width = Math.min(el.offsetWidth, innerWidth - 8) + 'px';
            el.style.left = Math.max(0, Math.min(el.offsetLeft, innerWidth - el.offsetWidth)) + 'px';
            el.style.top = Math.max(0, Math.min(el.offsetTop, innerHeight - 80)) + 'px';
        });
    }
    function dragByTitle(el) {
        const bar = el.querySelector('.titlebar');
        let sx, sy, ox, oy, on = false;
        bar.addEventListener('pointerdown', e => {
            if (e.target.closest('button') || el.classList.contains('max')) return;
            on = true; sx = e.clientX; sy = e.clientY; ox = el.offsetLeft; oy = el.offsetTop; bar.setPointerCapture(e.pointerId);
            const f = el.querySelector('iframe'); if (f) f.style.pointerEvents = 'none';   // keep the drag smooth over a page
        });
        bar.addEventListener('pointermove', e => {
            if (!on) return;
            el.style.left = Math.max(-el.offsetWidth + 80, Math.min(innerWidth - 80, ox + e.clientX - sx)) + 'px';
            el.style.top = Math.max(0, Math.min(innerHeight - 80, oy + e.clientY - sy)) + 'px';
        });
        const end = () => { on = false; const f = el.querySelector('iframe'); if (f) f.style.pointerEvents = ''; };
        bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end);
    }
    function addTask(el, title, icon) {
        const t = document.createElement('button');
        t.className = 'task'; t.type = 'button'; t.dataset.id = el.dataset.id;
        t.innerHTML = (ICON[icon] || '') + '<span>' + title.replace(/<[^>]+>/g, '') + '</span>';
        t.addEventListener('click', () => { if (el.hidden || !el.classList.contains('active')) focus(el); else minimize(el); });
        $('#tasks').append(t);
    }

    let dlgN = 0;
    function dialog(ico, title, html, buttons) {
        Sound.error();
        const body = document.createElement('div');
        body.innerHTML = `<div class="d-ico">${ICON[ico] ? ICON[ico].replace('<svg', '<svg style="width:34px;height:34px"') : ''}</div><p>${html}</p>`;
        const wrap = document.createElement('div');
        wrap.append(body);
        const btns = document.createElement('div'); btns.className = 'd-btns';
        (buttons || [['OK', null]]).forEach(([label, fn]) => {
            const b = document.createElement('button'); b.className = 'btn95'; b.type = 'button'; b.textContent = label;
            b.addEventListener('click', () => { if (fn) fn(); closeWin(w); });
            btns.append(b);
        });
        body.style.cssText = 'display:flex;gap:16px;padding:16px 16px 10px;align-items:flex-start';
        wrap.append(btns);
        const off = (dlgN++ % 5) * 22;
        const w = makeWindow({ id: 'dlg' + dlgN, title, icon: ico, cls: 'dlg', w: 380, h: 0, x: Math.max(4, (innerWidth - 380) / 2 + off - 44), y: Math.max(8, innerHeight * .28 + off - 44), body: wrap });
        setTimeout(() => btns.querySelector('button').focus(), 30);
        return w;
    }

    /* ───────────────────────── LuvNet Navigator ───────────────────────── */
    const LUVNET = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14" fill="#1d74c4"/><path d="M5 12c4 2 7 1 9-2s5-4 8-2 5 3 6 1" stroke="#5fd17a" stroke-width="3" fill="none"/><path d="M4 20c5-2 9 1 12 3s7 1 12-3" stroke="#5fd17a" stroke-width="3" fill="none" opacity=".8"/><path fill="#ff3b6b" d="M16 26.5l-1.2-1C10.6 21.7 8 19.4 8 16.5 8 14.1 9.9 12.3 12.2 12.3c1.3 0 2.6.6 3.8 1.6 1.2-1 2.5-1.6 3.8-1.6 2.3 0 4.2 1.8 4.2 4.2 0 2.9-2.6 5.2-6.8 9z"/></svg>';
    let B = null;   // the open browser's parts

    function openBrowser() {
        $('#tip').classList.add('gone');
        if (B && wins.has('browser')) { focus(wins.get('browser')); return; }
        const body = document.createElement('div');
        body.className = 'b-body';
        body.style.cssText = 'display:flex;flex-direction:column;height:100%';
        body.innerHTML = `
            <div class="menubar"><span>File</span><span>Edit</span><span>View</span><span>Go</span><span>Bookmarks</span><span>Help</span></div>
            <div class="toolbar">
                <button class="tool" data-nav="back" disabled><i>◀</i><b>Back</b></button>
                <button class="tool" data-nav="fwd" disabled><i>▶</i><b>Forward</b></button>
                <button class="tool" data-nav="reload"><i>↻</i><b>Reload</b></button>
                <button class="tool" data-nav="home"><i>⌂</i><b>Home</b></button>
                <span class="tool-sep"></span>
                <div class="addr"><label>Address:</label><div class="addr-box"><span class="lock">🔒</span><span class="addr-txt">luvnet://home</span></div></div>
                <button class="tool" data-nav="pop" title="Open in a full tab"><i>⧉</i><b>Pop out</b></button>
                <div class="globe">${LUVNET}</div>
            </div>
            <div style="position:relative;flex:1;min-height:0">
                <div class="viewport"></div>
                <div class="statusbar"><span class="status-txt">Done</span><span class="prog"><i></i></span><span>Internet zone</span></div>
            </div>`;
        const W = small() ? innerWidth : Math.min(1180, innerWidth * .9), H = small() ? innerHeight - 40 : Math.min(860, (innerHeight - 40) * .92);
        const el = makeWindow({ id: 'browser', title: 'LuvNet Navigator', icon: 'browser', cls: 'browser', w: W, h: H, x: (innerWidth - W) / 2, y: small() ? 0 : Math.max(6, (innerHeight - 40 - H) / 2), body, maximized: small() });
        const titleIco = el.querySelector('.t-ico'); if (titleIco) titleIco.outerHTML = LUVNET.replace('<svg', '<svg class="t-ico"');
        B = { el, view: body.querySelector('.viewport'), addr: body.querySelector('.addr-txt'), status: body.querySelector('.status-txt'), prog: body.querySelector('.prog i'),
              back: body.querySelector('[data-nav="back"]'), fwd: body.querySelector('[data-nav="fwd"]'), hist: [], idx: -1 };
        body.querySelector('.toolbar').addEventListener('click', e => {
            const n = e.target.closest('[data-nav]'); if (!n || n.disabled) return;
            Sound.click();
            const a = n.dataset.nav;
            if (a === 'back') go(B.idx - 1); else if (a === 'fwd') go(B.idx + 1);
            else if (a === 'home') nav('home');
            else if (a === 'reload') render(B.hist[B.idx]);
            else if (a === 'pop') { const cur = B.hist[B.idx]; const s = SITES.find(x => x.id === cur); window.open(s ? s.url : location.href, '_blank', 'noopener'); }
        });
        nav('home');
    }
    function nav(where) {
        B.hist = B.hist.slice(0, B.idx + 1); B.hist.push(where); B.idx = B.hist.length - 1;
        render(where);
    }
    function go(i) { if (i < 0 || i >= B.hist.length) return; B.idx = i; render(B.hist[i]); }
    function render(where) {
        B.back.disabled = B.idx <= 0; B.fwd.disabled = B.idx >= B.hist.length - 1;
        B.view.innerHTML = '';
        if (where === 'home') { B.addr.textContent = 'luvnet://home'; B.el.querySelector('.t-txt').textContent = 'LuvNet Navigator'; homePage(); loadBar(true); return; }
        const s = SITES.find(x => x.id === where); if (!s) return;
        B.addr.textContent = 'https://madewith-luv.com/' + (s.host === 'madewith-luv.com' ? '' : s.host + '/');
        B.el.querySelector('.t-txt').textContent = s.name + ' - LuvNet Navigator';
        const f = document.createElement('iframe');
        f.className = 'page-frame'; f.src = s.url; f.title = s.name;
        f.setAttribute('allow', 'autoplay; fullscreen; accelerometer; gyroscope');
        loadBar(false);
        f.addEventListener('load', () => loadBar(true), { once: true });
        B.view.append(f);
    }
    let barT = null;
    function loadBar(done) {
        clearInterval(barT);
        B.el.classList.toggle('loading', !done);
        if (done) { B.prog.style.width = '100%'; B.status.textContent = 'Done'; setTimeout(() => { B.prog.style.width = '0'; }, 500); return; }
        let p = 0; B.status.textContent = 'Connecting to madewith-luv.com...'; B.prog.style.width = '0';
        barT = setInterval(() => { p = Math.min(92, p + Math.random() * 12); B.prog.style.width = p + '%'; if (p > 30) B.status.textContent = 'Loading page...'; }, 180);
        setTimeout(() => { if (B && B.el.classList.contains('loading')) loadBar(true); }, 9000);
    }

    // the browser's start page: a modern speed dial of every site
    function homePage() {
        const h = document.createElement('div');
        h.className = 'home';
        h.innerHTML = `<div class="home-in">
            <div class="home-logo">${LUVNET}<b>Luv<span>Net</span></b></div>
            <p class="home-sub">Websites designed &amp; built by Charles Barrios. ${touch ? 'Tap' : 'Hover over'} a site to preview it, ${touch ? 'tap again' : 'click'} to open.</p>
            <label class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
                <input type="search" placeholder="Search my work: try “booking” or “3D”" aria-label="Search the websites"></label>
            <div class="dial"></div>
            <p class="no-match" hidden>No sites match that yet. Maybe yours could be next.</p>
            <p class="home-foot">Like what you see? <a href="mailto:${EMAIL}">Let's build yours</a> · <a href="${PORTFOLIO}" target="_blank" rel="noopener">Full portfolio</a></p>
        </div>`;
        const dial = h.querySelector('.dial');
        SITES.forEach(s => {
            const t = document.createElement('button');
            t.type = 'button'; t.className = 'tile'; t.dataset.id = s.id;
            t.dataset.find = (s.name + ' ' + s.blurb + ' ' + s.chips.join(' ') + ' ' + s.tag).toLowerCase();
            t.innerHTML = `<div class="shot"><img src="${s.preview}" alt="Preview of ${s.name}" loading="lazy">
                    <span class="badge${s.tag === 'In progress' ? ' wip' : ''}">${s.tag}</span><span class="play">${touch ? 'Tap again to open' : 'Click to open'}</span></div>
                <div class="t-body"><div class="t-head"><span class="fav" style="background:${s.color};color:${s.color === '#e8e8e8' ? '#111' : '#fff'}">${s.name[0]}</span>
                    <span class="t-name">${s.name}</span><span class="t-host">${s.host}</span></div>
                    <p class="t-blurb">${s.blurb}</p><div class="chips">${s.chips.map(c => '<span>' + c + '</span>').join('')}</div></div>`;
            const img = t.querySelector('img');
            // how far the preview scrolls, and how long it takes, depends on each strip's height
            const measure = () => {
                const shot = t.querySelector('.shot'); if (!img.naturalHeight || !shot.offsetWidth) return;
                const ih = img.naturalHeight * shot.offsetWidth / img.naturalWidth, travel = Math.max(0, ih - shot.offsetHeight);
                t.style.setProperty('--travel', -travel + 'px'); t.style.setProperty('--dur', Math.max(4, Math.min(12, travel / 120)) + 's');
            };
            img.addEventListener('load', measure); addEventListener('resize', measure);
            t.addEventListener('mouseenter', () => { measure(); Sound.click(); });
            t.addEventListener('click', () => {
                if (touch && !t.classList.contains('peek')) {
                    dial.querySelectorAll('.peek').forEach(x => x.classList.remove('peek'));
                    measure(); t.classList.add('peek'); return;
                }
                Sound.open(); nav(s.id);
            });
            dial.append(t);
        });
        const q = h.querySelector('input'), none = h.querySelector('.no-match');
        q.addEventListener('input', () => {
            const v = q.value.trim().toLowerCase(); let n = 0;
            dial.querySelectorAll('.tile').forEach(t => { const ok = !v || v.split(/\s+/).every(w => t.dataset.find.includes(w)); t.hidden = !ok; n += ok; });
            none.hidden = n > 0;
        });
        q.addEventListener('keydown', e => { if (e.key === 'Enter') { const first = dial.querySelector('.tile:not([hidden])'); if (first) first.click(); } });
        B.view.append(h);
    }

    /* ───────────────────────── start menu, tray ───────────────────────── */
    function toggleStart(open) {
        const m = $('#startMenu'), b = $('#startBtn');
        const on = open ?? m.hidden;
        m.hidden = !on; b.setAttribute('aria-expanded', on);
        if (on) Sound.click();
    }
    $('#startBtn').addEventListener('click', e => { e.stopPropagation(); toggleStart(); });
    $('#startMenu').addEventListener('click', e => {
        const a = e.target.closest('[data-act]'); if (!a) return;
        toggleStart(false);
        const act = a.dataset.act;
        if (act === 'browser') openBrowser();
        else if (act === 'about') dialog('info', 'About Charles', 'Hi, I\'m <b>Charles Barrios</b>, a NYC web designer, UI/UX designer and brand builder.<br><br>I design and hand-code websites that look exactly how they\'re supposed to feel.', [['Full portfolio', () => window.open(PORTFOLIO, '_blank', 'noopener')], ['OK', null]]);
        else if (act === 'hire') dialog('info', 'Hire Me', 'Have a project in mind? I\'d love to hear about it.<br><b>' + EMAIL + '</b>', [['Send email', () => { location.href = 'mailto:' + EMAIL; }], ['Later', null]]);
        else if (act === 'games') dialog('warn', 'Games', 'Pixel Sweep is coming in <b>LuvOS 98</b>.<br>Until then, try browsing some websites.');
        else if (act === 'shutdown') dialog('warn', 'Shut Down LuvOS', 'Are you sure you want to shut down?<br>(The websites will miss you.)', [['Shut down', shutdown], ['Cancel', null]]);
    });
    function shutdown() {
        Sound.shutdown();
        document.querySelectorAll('.win').forEach(w => closeWin(w));
        B = null;
        setTimeout(() => show('off'), 1100);
    }
    $('#volBtn').addEventListener('click', () => {
        const m = Sound.toggle();
        $('#volBtn').classList.toggle('muted', m);
        $('#volBtn').title = m ? 'Sound off' : 'Sound on';
        $('#volBtn').setAttribute('aria-label', m ? 'Unmute sounds' : 'Mute sounds');
    });
    addEventListener('keydown', e => { if (e.key === 'Escape') toggleStart(false); });

    function tick() {
        const d = new Date();
        $('#clock').textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    }
    tick(); setInterval(tick, 15000);
})();
