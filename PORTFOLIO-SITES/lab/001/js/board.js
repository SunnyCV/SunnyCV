/* Drop 001 · Live MTA Subway Updater: the split-flap engine, the intro and sample trains (live MTA data comes next) */
(function () {
    'use strict';

    const board = document.getElementById('board');
    const body = document.body;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

    const CHARS = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-:./',&";
    const LINES = {
        '1': '#EE352E', '2': '#EE352E', '3': '#EE352E', '4': '#00933C', '5': '#00933C', '6': '#00933C', '7': '#B933AD',
        'A': '#0039A6', 'C': '#0039A6', 'E': '#0039A6', 'B': '#FF6319', 'D': '#FF6319', 'F': '#FF6319', 'M': '#FF6319',
        'N': '#FCCC0A', 'Q': '#FCCC0A', 'R': '#FCCC0A', 'W': '#FCCC0A', 'G': '#6CBE45', 'J': '#996633', 'Z': '#996633', 'L': '#A7A9AC', 'S': '#808183'
    };
    const BULLETS = [' '].concat(Object.keys(LINES));
    const darkInk = l => ['N', 'Q', 'R', 'W'].includes(l);

    /* ── layouts: the wide board, and a taller two-line board for phones ── */
    const WIDE = {
        cols: 48, trains: 8, minT: 6, maxT: 12, twoLine: false,
        head: [{ r: 0, text: 'LIVE MTA SUBWAY UPDATER', align: 'c' }],
        station: { r: 2, c: 0, len: 22 }, clock: { r: 2, c: 40, len: 8 },
        headRow: 3, first: 4,
        fields: { bullet: 0, dest: [2, 18], type: [21, 7], due: [29, 6], status: [36, 12] },
        labels: [['LINE', 0], ['DESTINATION', 2], ['TYPE', 21], ['DUE', 29], ['STATUS', 36]]
    };
    const TALL = {
        cols: 18, trains: 5, minT: 5, maxT: 8, twoLine: true,
        head: [{ r: 0, text: 'LIVE MTA SUBWAY', align: 'c' }, { r: 1, text: 'UPDATER', align: 'c' }],
        station: { r: 3, c: 0, len: 18 }, clock: null,
        headRow: null, first: 5,
        fields: { bullet: 0, dest: [2, 16], due: [2, 6], type: [9, 3], status: [13, 5] }
    };
    let L = null, grid = [], rowsN = 0;

    /* ── a single flap ── */
    function makeTile(kind) {
        const el = document.createElement('div');
        el.className = 't' + (kind === 'bullet' ? ' bullet' : '');
        el.innerHTML = '<span class="u"><b></b></span><span class="l"><b></b></span><span class="fu"><b></b></span><span class="fl"><b></b></span>';
        // wear: every flap sits a little differently, some are scuffed, a few have chipped corners
        el.style.setProperty('--dy', (Math.random() * 1.4 - .7).toFixed(2) + 'px');
        el.style.setProperty('--rot', (Math.random() * 1 - .5).toFixed(2) + 'deg');
        el.style.setProperty('--b', (.84 + Math.random() * .2).toFixed(2));
        if (Math.random() < .13) { el.classList.add('scuff'); el.style.setProperty('--sx', (Math.random() * 100) + '%'); el.style.setProperty('--sy', (Math.random() * 100) + '%'); }
        if (Math.random() < .03) el.classList.add('chip');
        const [u, l, fu, fl] = el.querySelectorAll('b');
        return { el, kind, u, l, fu, fl, flaps: [el.children[2], el.children[3]], cur: ' ', queue: 0, timer: null };
    }
    function paint(b, ch, kind) {
        b.textContent = ch === ' ' ? '' : ch;
        if (kind === 'bullet') { b.style.setProperty('--line', LINES[ch] || 'transparent'); b.style.color = darkInk(ch) ? '#111' : '#fff'; }
    }
    function setNow(t, ch) { t.cur = ch; [t.u, t.l, t.fu, t.fl].forEach(b => paint(b, ch, t.kind)); }

    // flip one step to the next character
    const FD = 52;
    function step(t, next) {
        paint(t.u, next, t.kind); paint(t.fu, t.cur, t.kind); paint(t.fl, next, t.kind); paint(t.l, t.cur, t.kind);
        const fd = calm ? 1 : FD;
        t.flaps[0].animate([{ transform: 'rotateX(0deg)' }, { transform: 'rotateX(-90deg)', filter: 'brightness(.55)' }], { duration: fd, easing: 'ease-in', fill: 'forwards' });
        t.flaps[1].animate([{ transform: 'rotateX(90deg)', filter: 'brightness(1.5)' }, { transform: 'rotateX(0deg)' }], { duration: fd, delay: fd, easing: 'ease-out', fill: 'forwards' });
        t.cur = next;
        setTimeout(() => paint(t.l, next, t.kind), fd * 2);
        Sound.clack();
    }
    // flip through a few characters on the way to the target, like a real board
    function flipTo(t, target, delay = 0) {
        clearTimeout(t.timer);
        if (t.cur === target) return;
        const set = t.kind === 'bullet' ? BULLETS : CHARS;
        let ti = set.indexOf(target); if (ti < 0) ti = 0;
        const n = calm ? 1 : 3 + Math.floor(Math.random() * 7);
        const seq = [];
        for (let k = n - 1; k >= 0; k--) seq.push(set[(ti - k + set.length * 4) % set.length]);
        let i = 0;
        const go = () => { step(t, seq[i++]); if (i < seq.length) t.timer = setTimeout(go, FD * 2 + 8); };
        t.timer = setTimeout(go, delay);
    }

    /* ── build the board for the current screen ── */
    function build() {
        L = innerWidth < 760 ? TALL : WIDE;
        L.trains = fitTrains();
        rowsN = L.first + L.trains * (L.twoLine ? 2 : 1);
        board.innerHTML = ''; grid = [];
        board.style.setProperty('--cols', L.cols);
        for (let r = 0; r < rowsN; r++) {
            if (r === L.headRow) {
                const h = document.createElement('div'); h.className = 'headrow';
                h.innerHTML = L.labels.map(([t, c]) => `<span style="grid-row:1;grid-column:${c + 1} / span 8">${t}</span>`).join('');
                board.append(h); grid.push(null); continue;
            }
            const row = [];
            for (let c = 0; c < L.cols; c++) {
                const isBullet = r >= L.first && c === L.fields.bullet && (!L.twoLine || (r - L.first) % 2 === 0);
                const t = makeTile(isBullet ? 'bullet' : 'char');
                board.append(t.el); row.push(t);
            }
            grid.push(row);
        }
        size();
    }
    // fill the screen: the tile size comes from the width, and taller screens get more train rows
    const ROW_H = 1.52, COL_W = 1.08, PAD_W = 1.9, PAD_H = 2.2;
    const availW = () => innerWidth - 20, availH = () => innerHeight - 46;
    function fitTrains() {
        const lay = innerWidth < 760 ? TALL : WIDE, per = lay.twoLine ? 2 : 1;
        const tile = availW() / (lay.cols * COL_W + PAD_W);
        const rows = Math.floor((availH() / tile - PAD_H) / ROW_H) - lay.first;
        return Math.max(lay.minT, Math.min(lay.maxT, Math.floor(rows / per)));
    }
    function size() {
        const byW = availW() / (L.cols * COL_W + PAD_W);
        const byH = availH() / (rowsN * ROW_H + PAD_H);
        document.documentElement.style.setProperty('--tile', Math.max(9, Math.min(byW, byH, 46)).toFixed(2) + 'px');
    }

    // write text into a row segment
    function write(r, c, len, text, { align = 'l', delay = 0, spread = 380, now = false, tone } = {}) {
        const row = grid[r]; if (!row) return;
        text = (text || '').toUpperCase();
        if (text.length > len) text = text.slice(0, len);
        const pad = align === 'c' ? Math.floor((len - text.length) / 2) : align === 'r' ? len - text.length : 0;
        for (let k = 0; k < len; k++) {
            const t = row[c + k]; if (!t) continue;
            const ch = k >= pad && k < pad + text.length ? text[k - pad] : ' ';
            t.el.classList.remove('tone-good', 'tone-delay', 'tone-work');
            if (tone && ch !== ' ') t.el.classList.add('tone-' + tone);
            else if (tone && k >= pad - 0 && k < pad + text.length) t.el.classList.add('tone-' + tone);
            if (now) setNow(t, ch); else flipTo(t, ch, delay + Math.random() * spread);
        }
    }
    function writeBullet(r, line, opts = {}) {
        const t = grid[r] && grid[r][L.fields.bullet]; if (!t) return;
        if (opts.now) setNow(t, line); else flipTo(t, line, (opts.delay || 0) + Math.random() * 200);
    }

    /* ── sample trains for Times Sq–42 St (the live MTA feed replaces this next) ── */
    const STATION = 'NEW YORK, NY';
    const ROUTES = [
        ['1', 'VAN CORTLANDT PK', 'L'], ['1', 'SOUTH FERRY', 'L'], ['2', 'WAKEFIELD-241 ST', 'X'], ['2', 'FLATBUSH AV', 'X'],
        ['3', 'HARLEM-148 ST', 'X'], ['3', 'NEW LOTS AV', 'X'], ['7', 'FLUSHING-MAIN ST', 'L'], ['7', '34 ST-HUDSON YDS', 'L'],
        ['N', 'ASTORIA-DITMARS', 'X'], ['Q', 'CONEY ISLAND', 'X'], ['R', 'FOREST HILLS', 'L'], ['W', 'WHITEHALL ST', 'L'], ['S', 'GRAND CENTRAL', 'S']
    ];
    const pickStatus = () => { const r = Math.random(); return r < .74 ? 'good' : r < .88 ? 'work' : 'delay'; };
    const STATUS = { good: ['GOOD SERVICE', 'GOOD'], delay: ['DELAYS', 'DELAY'], work: ['PLANNED WORK', 'WORK'] };
    const TYPE = { L: ['LOCAL', 'LCL'], X: ['EXPRESS', 'EXP'], S: ['SHUTTLE', 'SHT'] };
    let trains = [];
    function newTrain(after = 0) {
        const [line, dest, type] = ROUTES[Math.floor(Math.random() * ROUTES.length)];
        return { line, dest, type, due: after + 1 + Math.floor(Math.random() * 5), status: pickStatus() };
    }
    function seed() {
        trains = [];
        let m = 0;
        for (let i = 0; i < 16; i++) { const t = newTrain(m); m = t.due; trains.push(t); }
    }
    const dueText = d => d <= 0 ? 'NOW' : d + ' MIN';
    // trains with problems go to the top: delays, then planned work, then good service, each by arrival time
    const RANK = { delay: 0, work: 1, good: 2 };
    const order = () => trains.slice().sort((a, b) => RANK[a.status] - RANK[b.status] || a.due - b.due);
    let shown = [];

    function drawTrain(i, opts = {}) {
        const tr = shown[i]; if (!tr) return;
        const f = L.fields, short = L.twoLine;
        const r = L.first + i * (short ? 2 : 1), r2 = short ? r + 1 : r;
        writeBullet(r, tr.line, opts);
        write(r, f.dest[0], f.dest[1], tr.dest, opts);
        write(r2, f.type[0], f.type[1], TYPE[tr.type][short ? 1 : 0], opts);
        write(r2, f.due[0], f.due[1], dueText(tr.due), { ...opts, align: short ? 'l' : 'r' });
        write(r2, f.status[0], f.status[1], STATUS[tr.status][short ? 1 : 0], { ...opts, tone: tr.status });
    }
    function drawHeader(opts = {}) {
        L.head.forEach(h => write(h.r, 0, L.cols, h.text, { ...opts, align: h.align }));
    }
    function drawStation(opts = {}) {
        write(L.station.r, L.station.c, L.station.len, STATION, opts);
        if (L.clock) write(L.clock.r, L.clock.c, L.clock.len, clockText(), { ...opts, align: 'r' });
    }
    const clockText = () => { const d = new Date(); let h = d.getHours(); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + String(d.getMinutes()).padStart(2, '0') + ' ' + ap; };

    /* ── the intro: darkness, the title flips in, then the room warms and the trains shuffle in ── */
    let live = false;
    async function power() {
        Sound.init();
        document.getElementById('mute').hidden = false;
        body.className = 's1';
        await wait(900);
        drawHeader({ spread: 900 });
        await wait(calm ? 200 : 2300);
        body.className = 's1 s2';
        Sound.room();
        await wait(500);
        drawStation({ spread: 500 });
        shown = order();
        for (let i = 0; i < L.trains; i++) drawTrain(i, { delay: 300 + i * 220, spread: 520 });
        live = true;
        setTimeout(tickLoop, 7000);
    }
    const wait = ms => new Promise(r => setTimeout(r, ms));

    // the board keeps living: trains count down, departures roll off, new ones shuffle in
    function tickLoop() {
        if (!live) return;
        trains.forEach(t => t.due--);
        trains = trains.filter(t => t.due >= 0);
        while (trains.length < 16) { const m = Math.max(0, ...trains.map(t => t.due)); trains.push(newTrain(m)); }
        if (Math.random() < .3) { const t = trains[Math.floor(Math.random() * trains.length)]; t.status = pickStatus(); }
        shown = order();
        for (let i = 0; i < L.trains; i++) drawTrain(i, { delay: i * 110, spread: 260 });
        if (L.clock) write(L.clock.r, L.clock.c, L.clock.len, clockText(), { align: 'r', spread: 200 });
        setTimeout(tickLoop, 9000);   // a sped-up minute, so the board is always moving on camera
    }

    /* ── sound: the clatter of flaps and a quiet station room ── */
    const Sound = (() => {
        let ctx = null, out = null, buf = null, last = 0, muted = false, roomG = null;
        return {
            init() {
                if (ctx) return;
                const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
                ctx = new AC(); out = ctx.createGain(); out.gain.value = .8; out.connect(ctx.destination);
                const n = Math.floor(ctx.sampleRate * .012); buf = ctx.createBuffer(1, n, ctx.sampleRate);
                const d = buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
            },
            clack() {
                if (!ctx || muted) return;
                const now = ctx.currentTime; if (now - last < .004) return; last = now;
                const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = .8 + Math.random() * .5;
                const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800 + Math.random() * 2200; f.Q.value = 1.2;
                const g = ctx.createGain(); g.gain.value = .07 + Math.random() * .08;
                s.connect(f); f.connect(g); g.connect(out); s.start(now);
            },
            room() {
                if (!ctx || roomG) return;
                const len = ctx.sampleRate * 3, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
                let v = 0; for (let i = 0; i < len; i++) { v = (v + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = v * 3; }
                const s = ctx.createBufferSource(); s.buffer = b; s.loop = true;
                const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
                roomG = ctx.createGain(); roomG.gain.value = 0; roomG.gain.linearRampToValueAtTime(muted ? 0 : .18, ctx.currentTime + 4);
                s.connect(lp); lp.connect(roomG); roomG.connect(out); s.start();
            },
            toggle() { muted = !muted; if (roomG) roomG.gain.value = muted ? 0 : .18; return muted; }
        };
    })();
    document.getElementById('mute').addEventListener('click', e => { const m = Sound.toggle(); e.target.textContent = m ? 'SOUND OFF' : 'SOUND ON'; });

    /* ── grime: scratches and scuffs painted onto the steel housing ── */
    (function scratches() {
        const c = document.createElement('canvas'); c.width = 700; c.height = 360;
        const x = c.getContext('2d');
        for (let i = 0; i < 140; i++) {
            const a = Math.random() * Math.PI, l = 8 + Math.random() * 60, px = Math.random() * 700, py = Math.random() * 360;
            x.strokeStyle = `rgba(255,255,255,${(.02 + Math.random() * .06).toFixed(3)})`; x.lineWidth = Math.random() < .8 ? .6 : 1.2;
            x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l * .3); x.stroke();
        }
        for (let i = 0; i < 40; i++) {
            const g = x.createRadialGradient(0, 0, 0, 0, 0, 30); g.addColorStop(0, 'rgba(0,0,0,.25)'); g.addColorStop(1, 'rgba(0,0,0,0)');
            x.save(); x.translate(Math.random() * 700, Math.random() * 360); x.scale(1, .5 + Math.random()); x.fillStyle = g; x.fillRect(-30, -30, 60, 60); x.restore();
        }
        document.getElementById('housing').style.setProperty('--scratches', `url(${c.toDataURL()})`);
    })();

    /* ── start ── */
    seed(); build();
    document.getElementById('power').addEventListener('click', power);
    addEventListener('keydown', e => { if (body.classList.contains('s0') && (e.key === 'Enter' || e.key === ' ')) power(); });
    let rT;
    addEventListener('resize', () => {
        clearTimeout(rT);
        rT = setTimeout(() => {
            const want = innerWidth < 760 ? TALL : WIDE;
            if (want !== L || fitTrains() !== L.trains) { build(); if (body.classList.contains('s2')) { drawHeader({ now: true }); drawStation({ now: true }); shown = order(); for (let i = 0; i < L.trains; i++) drawTrain(i, { now: true }); } }
            else size();
        }, 150);
    });
})();
