/* Pierra · the landing page around the fridge */
(function () {
    'use strict';

    const SETTINGS = {
        instagram: '',   // e.g. https://www.instagram.com/pierra (the handle isn't confirmed yet)
    };
    const doc = document.documentElement;

    /* ---- sound: always on. The fridge hums, and the glass crackles faintly with frost as it's wiped.
       Browsers keep every page silent until the visitor first touches, clicks or types, so it starts then. ---- */
    const Sound = (() => {
        let ctx = null, master = null;
        function start() {
            if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            ctx = new AC();
            master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
            master.gain.linearRampToValueAtTime(.9, ctx.currentTime + 2.5);
            // the compressor: a low electrical hum with a soft motor rumble under it
            [[59.5, .05, 'sine'], [119, .018, 'sine'], [178.5, .006, 'triangle']].forEach(([f, g, type]) => {
                const o = ctx.createOscillator(), v = ctx.createGain();
                o.type = type; o.frequency.value = f; v.gain.value = g;
                o.connect(v); v.connect(master); o.start();
            });
            const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
            let v = 0;
            for (let i = 0; i < len; i++) { v = (v + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = v * 3.5; }
            const rum = ctx.createBufferSource(); rum.buffer = buf; rum.loop = true;
            const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
            const rg = ctx.createGain(); rg.gain.value = .25;
            rum.connect(lp); lp.connect(rg); rg.connect(master); rum.start();
        }
        ['pointerdown', 'touchstart', 'keydown'].forEach(ev => addEventListener(ev, start, { passive: true }));
        // quiet while the tab is in the background
        document.addEventListener('visibilitychange', () => {
            if (!ctx) return;
            document.hidden ? ctx.suspend() : ctx.resume();
        });
        return {
            frost(k) {
                if (!ctx || ctx.state !== 'running' || Math.random() > .55) return;
                const n = Math.floor(ctx.sampleRate * .06), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
                for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3) * (Math.random() < .3 ? 1 : .2);
                const s = ctx.createBufferSource(); s.buffer = buf;
                const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 5200 + Math.random() * 3800; bp.Q.value = 1.4;
                const g = ctx.createGain(); g.gain.value = .025 + .05 * k;
                s.connect(bp); bp.connect(g); g.connect(master); s.start();
            }
        };
    })();

    /* ---- the fridge ---- */
    const door = document.body;   // gets .wiped once the glass has been wiped, which hides the hint
    const G = window.PierraGlass;
    const fridge = G && G.FridgeGlass(document.getElementById('glass'), 'assets/can.jpg', {
        wipe: k => Sound.frost(k),
        wiped: () => door.classList.add('wiped'),
        fail: () => doc.classList.add('no-gl')
    });
    if (!fridge) doc.classList.add('no-gl');

    /* ---- the waitlist button, painted under the condensation ---- */
    const btn = document.querySelector('.btn-wait');
    function paintBehind() {
        if (!fridge) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2) * .75;
        const c = document.createElement('canvas');
        c.width = Math.max(2, Math.round(innerWidth * dpr)); c.height = Math.max(2, Math.round(innerHeight * dpr));
        const x = c.getContext('2d'); x.scale(dpr, dpr);
        const r = btn.getBoundingClientRect(), rad = r.height / 2;
        // the pill: warm amber to orange, like a label stuck to the inside of the glass
        const g = x.createLinearGradient(r.left, r.top, r.right, r.bottom);
        g.addColorStop(0, '#ffd79a'); g.addColorStop(.45, '#f3a73b'); g.addColorStop(1, '#e2581f');
        x.shadowColor = 'rgba(226,88,31,.6)'; x.shadowBlur = 26; x.shadowOffsetY = 8;
        x.fillStyle = g;
        x.beginPath();
        x.moveTo(r.left + rad, r.top); x.lineTo(r.right - rad, r.top); x.arc(r.right - rad, r.top + rad, rad, -Math.PI / 2, Math.PI / 2);
        x.lineTo(r.left + rad, r.bottom); x.arc(r.left + rad, r.top + rad, rad, Math.PI / 2, Math.PI * 1.5); x.closePath(); x.fill();
        x.shadowColor = 'transparent';
        // the words, letter-spaced by hand so every browser draws them the same
        const cs = getComputedStyle(btn), fs = parseFloat(cs.fontSize), sp = fs * .24;
        x.font = `500 ${fs}px ${cs.fontFamily}`; x.fillStyle = '#0e0c0a'; x.textBaseline = 'middle';
        const word = btn.textContent.trim().toUpperCase();
        const w = [...word].reduce((s, ch) => s + x.measureText(ch).width + sp, -sp);
        let cx = r.left + (r.width - w) / 2;
        for (const ch of word) { x.fillText(ch, cx, r.top + r.height / 2 + 1); cx += x.measureText(ch).width + sp; }
        fridge.setBehind(c);
    }
    let paintT;
    const repaint = () => { clearTimeout(paintT); paintT = setTimeout(paintBehind, 120); };
    addEventListener('resize', repaint);
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(paintBehind);
    // tappable only while the glass over it is clear enough to read it
    if (fridge) setInterval(() => {
        // it wakes up once mostly clear, and only goes back to sleep once the fog has really covered it again
        const k = fridge.clarity(btn.getBoundingClientRect()), on = btn.classList.contains('clear');
        if (!on && k > .5) btn.classList.add('clear');
        else if (on && k < .15) btn.classList.remove('clear');
    }, 150);

    /* ---- the waitlist window (a demo until a mailing service is connected: nothing is sent) ---- */
    const wait = document.getElementById('wait'), openBtn = document.querySelector('.btn-wait');
    const form = wait.querySelector('.wait-form'), input = form.querySelector('input');
    const err = wait.querySelector('.wait-err'), done = wait.querySelector('.wait-done'), formWrap = wait.querySelector('.wait-form-wrap');
    function open() {
        wait.hidden = false;
        setTimeout(() => (done.hidden ? input : done.querySelector('h2')).focus(), 60);
    }
    function close() { wait.hidden = true; openBtn.focus(); }
    openBtn.addEventListener('click', open);
    wait.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
    addEventListener('keydown', e => { if (e.key === 'Escape' && !wait.hidden) close(); });
    form.addEventListener('input', () => { form.classList.remove('bad'); err.textContent = ''; });
    form.addEventListener('submit', e => {
        e.preventDefault();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.value.trim())) {
            form.classList.add('bad'); err.textContent = 'That email doesn’t look quite right.'; input.focus(); return;
        }
        formWrap.hidden = true; done.hidden = false;
        done.querySelector('h2').focus();
        openBtn.textContent = 'You’re on the list';
        paintBehind();
    });

    const ig = document.querySelector('[data-instagram]');
    if (ig && SETTINGS.instagram) ig.href = SETTINGS.instagram;
})();
