/* Pierra · live glass
   FridgeGlass: a fogged fridge door; wipe it with a finger or the mouse and the can shows through, then the frost creeps back.
   ColdCan:     the can out of the fridge; a cold haze melts away and condensation beads form, a few drops roll down. */
(function () {
    'use strict';

    const VERT = 'attribute vec2 p; varying vec2 vUv; void main(){ vUv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }';

    const COMMON = `
precision highp float;
varying vec2 vUv;
uniform vec2 uRes;
uniform float uTime, uImgA, uIn;
uniform vec2 uFocus;   // which part of the photo stays in view when it's cropped
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 1.7; a *= .5; } return v; }
// the image fills the canvas like background-size: cover
vec2 cover(vec2 uv){ float ca = uRes.x / uRes.y; vec2 s = ca > uImgA ? vec2(1., uImgA / ca) : vec2(ca / uImgA, 1.); return (uv - .5) * s + clamp(uFocus, s * .5, 1. - s * .5); }
// one bead of water per grid cell (some cells stay dry): xy = surface slope, z = coverage
vec3 bead(vec2 p, float scale, float density, float grow){
    vec2 g = p * scale, id = floor(g), f = fract(g) - .5;
    float r = h21(id);
    if (r > density) return vec3(0.);
    vec2 c = (vec2(h21(id + 3.1), h21(id + 7.7)) - .5) * .55;
    float born = h21(id + 9.4);
    float size = (.14 + .24 * h21(id + 1.3)) * smoothstep(born * .8, born * .8 + .2, grow);
    if (size < .01) return vec3(0.);
    vec2 d = (f - c) / size; d.y *= 1.08;
    float l = length(d);
    float m = smoothstep(1., .78, l);
    return vec3(d * m, m);
}
`;

    const FRIDGE_FRAG = COMMON + `
uniform sampler2D uImg, uSmall, uMask;
void main(){
    vec2 uv = vUv, iuv = cover(uv);
    vec2 asp = vec2(uRes.x / uRes.y, 1.);
    vec2 p = uv * asp;

    // how clear the glass is here: the wipe, with a soft streaky edge
    float mask = texture2D(uMask, uv).r;
    float edge = noise(p * 22.) * .22 + fbm(p * 5. + 3.) * .3;
    float clear = smoothstep(.36, .7, mask + edge - .26);

    // the frost: the can seen through fogged glass
    float fr = fbm(p * 8. + uTime * .015);
    vec2 jit = (vec2(noise(p * 70.), noise(p * 70. + 9.)) - .5) * .018;
    vec3 blur = texture2D(uSmall, iuv + jit).rgb;
    blur += texture2D(uSmall, iuv - jit * 1.4 + vec2(.012, 0.)).rgb;
    blur += texture2D(uSmall, iuv + vec2(-.014, .01)).rgb;
    blur += texture2D(uSmall, iuv + vec2(.005, -.016)).rgb;
    blur *= .25;
    vec3 fog = mix(blur * 1.12, vec3(.8, .82, .79), .34 + .2 * fr);
    fog += (fr - .5) * .09;
    vec3 m1 = bead(p, 90., .6, 1.), m2 = bead(p + .37, 38., .28, 1.);
    fog += m1.z * .05 + m2.z * .07 - m2.z * smoothstep(0., .8, -m2.y) * .08;

    // the clear glass, with a few drops left behind by the wipe
    vec3 bd = bead(p + .11, 20., .26, 1.);
    vec3 clr = texture2D(uImg, iuv + bd.xy * .014).rgb;
    float spec = bd.z * pow(max(0., dot(normalize(vec3(bd.xy, .8)), normalize(vec3(-.4, .7, .9)))), 6.);
    clr += spec * .55 - bd.z * .04;
    clr *= 1.04;

    float ring = clear * (1. - clear) * 4.;            // a thin line of water where the wipe ends
    vec3 col = mix(fog, clr, clear) + ring * .05;
    col *= .9 + .16 * smoothstep(.2, 1., uv.y);        // the fridge light sits at the top
    vec2 q = uv - .5;
    col *= 1. - dot(q, q) * .55;
    col = mix(vec3(.14, .13, .12), col, uIn);
    gl_FragColor = vec4(col, 1.);
}`;

    const COLD_FRAG = COMMON + `
uniform sampler2D uImg;
uniform float uForm;
void main(){
    vec2 uv = vUv, iuv = cover(uv);
    vec2 asp = vec2(uRes.x / uRes.y, 1.);
    vec2 p = uv * asp;
    // three sizes of condensation bead, appearing one by one as the can sweats
    vec3 a = bead(p, 80., .4, uForm);
    vec3 b = bead(p + .23, 38., .22, uForm);
    vec3 c = bead(p + .71, 17., .1, uForm);
    // a few drops get heavy and roll down, leaving a wet trail
    float t = uTime;
    vec2 g = p * vec2(7., 1.6);
    vec2 id = floor(g), f = fract(g);
    float r = h21(id + 4.2);
    vec3 s = vec3(0.);
    float trail = 0.;
    if (r < .3 && uForm > .55) {
        float y = 1. - fract(t * (.035 + .05 * h21(id + 1.9)) + r * 9.);
        float x = .5 + .16 * sin(y * 11. + r * 30.);
        vec2 d = (f - vec2(x, y)) * vec2(7., 1.6) / .5;
        float l = length(d);
        float m = smoothstep(1., .75, l) * smoothstep(0., .12, y) * smoothstep(1., .85, y);
        s = vec3(d * m, m);
        float lane = smoothstep(.035, .0, abs(f.x - .5 - .16 * sin(f.y * 11. + r * 30.)));
        trail = lane * step(y, f.y) * smoothstep(y + .22, y, f.y) * smoothstep(0., .12, y) * .5;
    }
    vec2 n = a.xy * .5 + b.xy + c.xy * 1.2 + s.xy * 1.3;
    float cov = clamp(a.z + b.z + c.z + s.z, 0., 1.);
    vec3 col = texture2D(uImg, iuv + n * .012).rgb;
    // a cold haze that melts off as the beads form
    float haze = 1. - smoothstep(0., .6, uForm);
    vec3 hz = texture2D(uImg, iuv + (vec2(noise(p * 40.), noise(p * 40. + 5.)) - .5) * .02).rgb;
    col = mix(col, mix(hz, vec3(.78, .8, .77), .45) + (fbm(p * 7.) - .5) * .08, haze * .85);
    // light on the water
    float spec = pow(max(0., dot(normalize(vec3(n, .8)), normalize(vec3(-.45, .65, .9)))), 7.) * cov;
    col += spec * .6 + trail * .03;
    col -= cov * smoothstep(0., 1., -n.y) * .035;
    vec2 q = uv - .5;
    col *= 1. - dot(q, q) * .6;
    col = mix(vec3(.05, .045, .04), col, uIn);
    gl_FragColor = vec4(col, 1.);
}`;

    function makeGL(canvas) {
        let gl = null;
        try { gl = canvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false }); } catch (e) {}
        return gl;
    }
    function program(gl, frag) {
        const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
        const pr = gl.createProgram();
        gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT));
        gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, frag));
        gl.linkProgram(pr);
        if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
        gl.useProgram(pr);
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(pr, 'p');
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        const U = {};
        return { pr, u: name => (name in U ? U[name] : (U[name] = gl.getUniformLocation(pr, name))) };
    }
    function texture(gl, unit, source) {
        const t = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        if (source) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        return t;
    }
    function loadImage(src) {
        return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
    }
    // a soft, blurred copy of the image, made by shrinking it in steps (works in every browser)
    function shrink(img, w) {
        let src = img, sw = img.naturalWidth, sh = img.naturalHeight;
        while (sw / 2 >= w) {
            const c = document.createElement('canvas');
            c.width = Math.round(sw / 2); c.height = Math.round(sh / 2);
            const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
            x.drawImage(src, 0, 0, c.width, c.height);
            src = c; sw = c.width; sh = c.height;
        }
        return src;
    }
    // render no bigger than the screen needs; phones get a lighter load
    function sizeCanvas(canvas, budget) {
        const r = canvas.getBoundingClientRect();
        let dpr = Math.min(window.devicePixelRatio || 1, 2);
        const px = r.width * r.height * dpr * dpr;
        if (px > budget) dpr *= Math.sqrt(budget / px);
        const w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        return r;
    }
    // draw only while on screen
    function whenVisible(el, on, off) {
        if (!('IntersectionObserver' in window)) { on(); return; }
        new IntersectionObserver(es => es.forEach(e => (e.isIntersecting ? on() : off())), { rootMargin: '120px 0px' }).observe(el);
    }

    /* ---------------- the fridge door ---------------- */
    function FridgeGlass(canvas, src, hooks) {
        const gl = makeGL(canvas);
        if (!gl) return null;
        let P;
        try { P = program(gl, FRIDGE_FRAG); } catch (e) { console.warn(e); return null; }
        const MW = 220;
        const mask = document.createElement('canvas');
        let MH = Math.round(MW * 1.25);
        mask.width = MW; mask.height = MH;
        const mx = mask.getContext('2d');
        mx.fillStyle = '#000'; mx.fillRect(0, 0, MW, MH);
        let img = null, tMask = null, raf = 0, last = 0, t = 0, shown = 0, running = false, ready = false;
        let lastPt = null, wiped = 0;

        loadImage(src).then(i => {
            img = i;
            texture(gl, 0, i);
            texture(gl, 1, shrink(i, 80));
            tMask = texture(gl, 2, mask);
            gl.uniform1i(P.u('uImg'), 0); gl.uniform1i(P.u('uSmall'), 1); gl.uniform1i(P.u('uMask'), 2);
            gl.uniform1f(P.u('uImgA'), i.naturalWidth / i.naturalHeight);
            ready = true;
            if (running) loop(performance.now());
        }).catch(() => hooks.fail && hooks.fail());

        // the mask is white wherever the glass has been wiped
        function stroke(a, b, rad) {
            const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (rad * .35)));
            for (let i = 0; i <= steps; i++) {
                const x = a[0] + (b[0] - a[0]) * i / steps, y = a[1] + (b[1] - a[1]) * i / steps;
                const g = mx.createRadialGradient(x, y, 0, x, y, rad);
                g.addColorStop(0, 'rgba(255,255,255,.55)');
                g.addColorStop(.55, 'rgba(255,255,255,.35)');
                g.addColorStop(1, 'rgba(255,255,255,0)');
                mx.fillStyle = g;
                mx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
            }
        }
        function toMask(e) {
            const r = canvas.getBoundingClientRect();
            return [(e.clientX - r.left) / r.width * MW, (e.clientY - r.top) / r.height * MH];
        }
        function wipe(pt) {
            const rad = MW * .085;
            const from = lastPt || pt;
            const dist = Math.hypot(pt[0] - from[0], pt[1] - from[1]);
            stroke(from, pt, rad);
            lastPt = pt;
            wiped += dist;
            if (wiped > MW * 1.2 && hooks.wiped) { hooks.wiped(); hooks.wiped = null; }
            if (hooks.wipe) hooks.wipe(Math.min(1, dist / (MW * .12)));
        }
        const isMouse = e => e.pointerType === 'mouse';
        canvas.addEventListener('pointerdown', e => { lastPt = toMask(e); wipe(lastPt); });
        canvas.addEventListener('pointermove', e => {
            if (!isMouse(e) && e.buttons === 0 && e.pressure === 0) return;
            wipe(toMask(e));
        });
        canvas.addEventListener('pointerleave', () => { lastPt = null; });
        canvas.addEventListener('pointerup', () => { lastPt = null; });
        canvas.addEventListener('pointercancel', () => { lastPt = null; });

        // a ghost hand wipes a slow S across the glass the first time it's seen, so visitors know they can
        let ghost = null;
        function ghostWipe() {
            if (ghost !== null) return;
            ghost = 0;
            const pts = [[.18, .42], [.5, .36], [.82, .44], [.6, .52], [.3, .56], [.55, .62], [.8, .6]];
            const total = 2.6;
            const step = () => {
                if (ghost > total) { lastPt = null; return; }
                const k = ghost / total * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(k)), f = k - i;
                const s = f * f * (3 - 2 * f);
                const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * s, y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * s;
                const pt = [x * MW, y * MH];
                stroke(lastPt || pt, pt, MW * .075); lastPt = pt;
                ghost += 1 / 60;
                requestAnimationFrame(step);
            };
            setTimeout(step, 700);
        }

        let fadeAcc = 0;
        function loop(now) {
            if (!running || !ready) { raf = 0; return; }
            const dt = Math.min(.05, (now - (last || now)) / 1000); last = now;
            t += dt; shown = Math.min(1, shown + dt / 1.4);
            // the frost slowly grows back
            fadeAcc += dt;
            if (fadeAcc > 1 / 30) { mx.fillStyle = 'rgba(0,0,0,.022)'; mx.fillRect(0, 0, MW, MH); fadeAcc = 0; }
            sizeCanvas(canvas, 1.3e6);
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tMask);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask);
            gl.uniform2f(P.u('uRes'), canvas.width, canvas.height);
            gl.uniform1f(P.u('uTime'), t);
            gl.uniform1f(P.u('uIn'), shown);
            gl.uniform2f(P.u('uFocus'), .5, .5);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            raf = requestAnimationFrame(loop);
        }
        whenVisible(canvas, () => {
            if (running) return;
            running = true; last = 0;
            if (hooks.visible) hooks.visible(true);
            ghostWipe();
            if (ready && !raf) raf = requestAnimationFrame(loop);
        }, () => { running = false; if (hooks.visible) hooks.visible(false); });
        return { ok: true };
    }

    /* ---------------- the cold can ---------------- */
    function ColdCan(canvas, src, hooks) {
        const gl = makeGL(canvas);
        if (!gl) return null;
        let P;
        try { P = program(gl, COLD_FRAG); } catch (e) { console.warn(e); return null; }
        let ready = false, running = false, raf = 0, last = 0, t = 0, form = 0, shown = 0;
        loadImage(src).then(i => {
            texture(gl, 0, i);
            gl.uniform1i(P.u('uImg'), 0);
            gl.uniform1f(P.u('uImgA'), i.naturalWidth / i.naturalHeight);
            ready = true;
            if (running) raf = requestAnimationFrame(loop);
        }).catch(() => hooks.fail && hooks.fail());
        function loop(now) {
            if (!running || !ready) { raf = 0; return; }
            const dt = Math.min(.05, (now - (last || now)) / 1000); last = now;
            t += dt; shown = Math.min(1, shown + dt / 1.2);
            form = Math.min(1, form + dt / 6);              // the beads take about six seconds to form
            sizeCanvas(canvas, 1.5e6);
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.uniform2f(P.u('uRes'), canvas.width, canvas.height);
            gl.uniform1f(P.u('uTime'), t);
            gl.uniform1f(P.u('uForm'), form);
            gl.uniform1f(P.u('uIn'), shown);
            // on tall screens keep the standing can (right side of the photo) in view
            gl.uniform2f(P.u('uFocus'), canvas.width < canvas.height ? .8 : .5, .5);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            raf = requestAnimationFrame(loop);
        }
        whenVisible(canvas, () => { if (running) return; running = true; last = 0; if (ready && !raf) raf = requestAnimationFrame(loop); }, () => { running = false; });
        return { ok: true };
    }

    window.PierraGlass = { FridgeGlass, ColdCan };
})();
