/* Pierra · live glass
   A fogged fridge door: wipe it with a finger or the mouse and the can shows through, then the frost creeps back. */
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
uniform sampler2D uImg, uSmall, uMask, uBtn;   // uBtn: things painted behind the glass, in screen space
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
    // behind the frost, the hidden button is only a soft warm smudge
    vec2 bs = vec2(.03 * uRes.y / uRes.x, .03);     // a wide, soft blur, the same width on any screen
    vec4 bb = vec4(0.);
    for (int k = 0; k < 8; k++) {
        float an = float(k) * 2.39996 + noise(p * 40.) * 6.;
        float rr = sqrt((float(k) + .5) / 8.);
        bb += texture2D(uBtn, uv + vec2(cos(an), sin(an)) * rr * bs);
    }
    bb *= .125;
    blur = mix(blur, bb.rgb / max(bb.a, .001), bb.a * .5);
    vec3 fog = mix(blur * 1.12, vec3(.8, .82, .79), .34 + .2 * fr);
    fog += (fr - .5) * .09;
    vec3 m1 = bead(p, 90., .6, 1.), m2 = bead(p + .37, 38., .28, 1.);
    fog += m1.z * .05 + m2.z * .07 - m2.z * smoothstep(0., .8, -m2.y) * .08;

    // the clear glass, with a few drops left behind by the wipe
    vec3 bd = bead(p + .11, 20., .26, 1.);
    vec3 clr = texture2D(uImg, iuv + bd.xy * .014).rgb;
    vec4 bt = texture2D(uBtn, uv + bd.xy * .006);
    clr = mix(clr, bt.rgb / max(bt.a, .001), bt.a);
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
        const mx = mask.getContext('2d', { willReadFrequently: true });
        mx.fillStyle = '#000'; mx.fillRect(0, 0, MW, MH);
        // keep the wipe map the same shape as the screen (it's redrawn, stretched, when the screen turns)
        function fitMask() {
            const r = canvas.getBoundingClientRect();
            if (!r.width || !r.height) return;
            const h = Math.max(40, Math.min(900, Math.round(MW * r.height / r.width)));
            if (h === MH) return;
            const old = document.createElement('canvas'); old.width = MW; old.height = MH;
            old.getContext('2d').drawImage(mask, 0, 0);
            MH = h; mask.height = MH;
            mx.fillStyle = '#000'; mx.fillRect(0, 0, MW, MH);
            mx.drawImage(old, 0, 0, MW, MH);
        }
        fitMask();
        const brush = () => Math.min(MW, MH) * .1;
        let img = null, tMask = null, raf = 0, last = 0, t = 0, shown = 0, running = false, ready = false;
        let lastPt = null, wiped = 0;

        // what's painted behind the glass (the waitlist button), drawn by the page in screen space
        let behind = document.createElement('canvas'); behind.width = behind.height = 2;
        const tBehind = texture(gl, 3, behind);
        gl.uniform1i(P.u('uBtn'), 3);
        function setBehind(c) {
            behind = c;
            gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tBehind);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        }
        // how wiped a screen rectangle is, 0 (fogged) to 1 (clear)
        function clarity(rect) {
            const r = canvas.getBoundingClientRect();
            const x = Math.max(0, Math.floor((rect.left - r.left) / r.width * MW)), y = Math.max(0, Math.floor((rect.top - r.top) / r.height * MH));
            const w = Math.max(1, Math.min(MW - x, Math.ceil(rect.width / r.width * MW))), h = Math.max(1, Math.min(MH - y, Math.ceil(rect.height / r.height * MH)));
            const d = mx.getImageData(x, y, w, h).data;
            let clearPx = 0;
            for (let i = 0; i < d.length; i += 4) if (d[i] > 120) clearPx++;
            return clearPx / (d.length / 4);
        }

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
            const rad = brush();
            const from = lastPt || pt;
            const dist = Math.hypot(pt[0] - from[0], pt[1] - from[1]);
            stroke(from, pt, rad);
            lastPt = pt;
            wiped += dist;
            if (wiped > Math.min(MW, MH) * 1.2 && hooks.wiped) { hooks.wiped(); hooks.wiped = null; }
            if (hooks.wipe) hooks.wipe(Math.min(1, dist / (brush() * 1.4)));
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
            const pts = [[.3, .44], [.5, .38], [.7, .45], [.55, .52], [.35, .55], [.5, .6], [.68, .58]];
            const total = 2.6;
            const step = () => {
                if (ghost > total) { lastPt = null; return; }
                const k = ghost / total * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(k)), f = k - i;
                const s = f * f * (3 - 2 * f);
                const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * s, y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * s;
                const pt = [x * MW, y * MH];
                stroke(lastPt || pt, pt, brush() * .9); lastPt = pt;
                ghost += 1 / 60;
                requestAnimationFrame(step);
            };
            setTimeout(step, 1900);
        }

        let fadeAcc = 0;
        function loop(now) {
            if (!running || !ready) { raf = 0; return; }
            const dt = Math.min(.05, (now - (last || now)) / 1000); last = now;
            t += dt; shown = Math.min(1, shown + dt / 1.4);
            // the frost slowly grows back
            fadeAcc += dt;
            if (fadeAcc > 1 / 30) { mx.fillStyle = 'rgba(0,0,0,.012)'; mx.fillRect(0, 0, MW, MH); fadeAcc = 0; }
            sizeCanvas(canvas, 1.6e6);
            fitMask();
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
        return { ok: true, setBehind, clarity };
    }

    window.PierraGlass = { FridgeGlass };
})();
