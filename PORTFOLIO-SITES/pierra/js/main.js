/* Pierra · the page around the glass */
(function () {
    'use strict';

    const SETTINGS = {
        instagram: '',   // e.g. https://www.instagram.com/pierra (the handle isn't confirmed yet)
    };

    const doc = document.documentElement;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ---- top bar ---- */
    const top = document.querySelector('.top');
    const onScroll = () => top.classList.toggle('scrolled', scrollY > innerHeight * .6);
    addEventListener('scroll', onScroll, { passive: true }); onScroll();

    /* ---- slow reveals ---- */
    const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { threshold: .15, rootMargin: '0px 0px -60px 0px' }) : null;
    document.querySelectorAll('.rv').forEach(el => (io ? io.observe(el) : el.classList.add('in')));

    /* ---- bar lights: soft out-of-focus bulbs drifting in the dark ---- */
    const bokeh = document.querySelector('.bokeh');
    if (bokeh && !calm) {
        const cols = ['rgba(243,167,59,', 'rgba(226,88,31,', 'rgba(255,224,170,', 'rgba(184,50,26,'];
        const n = innerWidth < 700 ? 14 : 24;
        for (let i = 0; i < n; i++) {
            const s = 20 + Math.random() * 110, c = cols[i % cols.length];
            const el = document.createElement('i');
            el.style.cssText = `width:${s}px;height:${s}px;left:${Math.random() * 100}%;top:${Math.random() * 100}%;` +
                `background:radial-gradient(circle, ${c}.9), ${c}0) 70%);--b:${4 + Math.random() * 14}px;--o:${(.25 + Math.random() * .5).toFixed(2)};` +
                `--d:${12 + Math.random() * 14}s;--dl:${-Math.random() * 20}s;--x:${(Math.random() * 80 - 40).toFixed(0)}px`;
            bokeh.appendChild(el);
        }
    }

    /* ---- the prints drift at their own pace ---- */
    const prints = [...document.querySelectorAll('[data-par]')];
    if (prints.length && !calm) {
        let ticking = false;
        const par = () => {
            ticking = false;
            const mid = innerHeight / 2;
            prints.forEach(p => {
                const r = p.getBoundingClientRect();
                const k = parseFloat(p.dataset.par);
                p.firstElementChild.style.transform = `scale(1.08) translate3d(0, ${((r.top + r.height / 2 - mid) * k).toFixed(1)}px, 0)`;
            });
        };
        addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(par); } }, { passive: true });
        par();
    }

    /* ---- sound: a fridge hum, and a faint frosty crackle as the glass is wiped (off until asked for) ---- */
    const Sound = (() => {
        let ctx = null, master = null, hum = null, on = false, near = false;
        function init() {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return false;
            ctx = new AC();
            master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
            // the compressor: a low electrical hum with a soft motor rumble under it
            hum = ctx.createGain(); hum.gain.value = 0; hum.connect(master);
            [[59.5, .05, 'sine'], [119, .018, 'sine'], [178.5, .006, 'triangle']].forEach(([f, g, type]) => {
                const o = ctx.createOscillator(), v = ctx.createGain();
                o.type = type; o.frequency.value = f; v.gain.value = g;
                o.connect(v); v.connect(hum); o.start();
            });
            const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
            let lastv = 0;
            for (let i = 0; i < len; i++) { lastv = (lastv + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = lastv * 3.5; }
            const rum = ctx.createBufferSource(); rum.buffer = buf; rum.loop = true;
            const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
            const rg = ctx.createGain(); rg.gain.value = .25;
            rum.connect(lp); lp.connect(rg); rg.connect(hum); rum.start();
            return true;
        }
        function noiseBurst(gain, f) {
            const len = Math.floor(ctx.sampleRate * .06), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
            for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3) * (Math.random() < .3 ? 1 : .2);
            const s = ctx.createBufferSource(); s.buffer = buf;
            const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 1.4;
            const g = ctx.createGain(); g.gain.value = gain;
            s.connect(bp); bp.connect(g); g.connect(master); s.start();
        }
        const fade = (node, v, s) => { const t = ctx.currentTime; node.gain.cancelScheduledValues(t); node.gain.setValueAtTime(node.gain.value, t); node.gain.linearRampToValueAtTime(v, t + s); };
        return {
            toggle() {
                if (!ctx && !init()) return false;
                if (ctx.state === 'suspended') ctx.resume();
                on = !on;
                fade(master, on ? .9 : 0, on ? .8 : .4);
                fade(hum, on && near ? 1 : 0, 1.2);
                return on;
            },
            near(v) { near = v; if (ctx) fade(hum, on && near ? 1 : 0, 1.5); },
            frost(k) {
                if (!ctx || !on || Math.random() > .55) return;
                noiseBurst(.025 + .05 * k, 5200 + Math.random() * 3800);
            }
        };
    })();
    const sbtn = document.querySelector('.sound');
    sbtn.addEventListener('click', () => {
        const v = Sound.toggle();
        sbtn.setAttribute('aria-pressed', v ? 'true' : 'false');
        sbtn.setAttribute('aria-label', v ? 'Turn sound off' : 'Turn sound on');
    });

    /* ---- the glass ---- */
    const G = window.PierraGlass;
    const door = document.querySelector('.door');
    const fridge = G && G.FridgeGlass(document.getElementById('glass'), 'assets/can.jpg', {
        wipe: k => Sound.frost(k),
        wiped: () => door.classList.add('wiped'),
        visible: v => Sound.near(v),
        fail: () => doc.classList.add('no-gl')
    });
    const cold = G && G.ColdCan(document.getElementById('drops'), 'assets/cans.jpg', { fail: () => doc.classList.add('no-gl') });
    if (!fridge || !cold) doc.classList.add('no-gl');

    /* ---- waitlist (a demo until a mailing service is connected: nothing is sent) ---- */
    const form = document.querySelector('.wait'), msg = document.querySelector('.wait-msg');
    form.addEventListener('input', () => { form.classList.remove('bad'); msg.textContent = ''; });
    form.addEventListener('submit', e => {
        e.preventDefault();
        const input = form.querySelector('input');
        const ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.value.trim());
        if (!ok) { form.classList.add('bad'); msg.textContent = 'That email doesn’t look quite right.'; input.focus(); return; }
        form.classList.add('sent');
        msg.innerHTML = '<b>You’re on the list.</b>We’ll save you a cold one.';
    });

    /* ---- small things ---- */
    const ig = document.querySelector('[data-instagram]');
    if (ig && SETTINGS.instagram) ig.href = SETTINGS.instagram;
    document.querySelectorAll('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });
})();
