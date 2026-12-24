/* ==========================================================
   Chaos Matters — SPACE
   A black hole forms on the button, drinks the whole page,
   collapses to a strobing seed and bursts into a universe
   that is generated fresh for every visit: nebulae, galaxies,
   ringed planets and their moons, suns, comets, asteroids.
   One fragment shader draws all of it.
   ========================================================== */

const Space = (() => {
    const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

    const FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uNoise;
uniform sampler2D uFrame;     // the home page at the moment it was swallowed
uniform vec2  uRes;
uniform float uTime;
uniform float uMode;          // 0 = black hole over the page, 1 = the universe
uniform vec2  uHole;          // black hole centre (uv)
uniform float uRs;            // its shadow radius (screen heights)
uniform float uPull;          // how far the page has been sucked in
uniform float uSwirl;
uniform float uSwirlV;        // how fast the swirl is turning (for the motion streaks)
uniform float uDisk;          // accretion disk brightness
uniform float uBall;          // 0..1 collapse into the seed
uniform float uStrobe;        // the seed's pulse
uniform float uBang;          // seconds since the big bang (< 0 before)
uniform vec3  uCam;
uniform mat3  uRot;
uniform vec3  uSeed;
uniform vec3  uSpawn;         // the visitor starts in a clear patch of sky
// the bodies near the visitor, found once per frame in JavaScript instead of per pixel
uniform vec4  uPl[6];         // planet: centre, radius (0 = none)
uniform vec4  uPq[6];         // planet: hash x, y, z, kind
uniform vec4  uRing[6];       // ring normal, on/off
uniform vec4  uRingB[6];      // ring tint/phase
uniform vec4  uMoon[6];       // moon: centre, radius (0 = none)
uniform vec4  uSun[2];        // sun: centre, radius (0 = none)
uniform vec4  uSunC[2];       // sun: tint
uniform vec4  uRock[8];       // asteroid: centre, radius (0 = none)
uniform vec3  uAura;          // xy = pointer, z = strength
uniform float uVhs;           // rewind: tape distortion
uniform float uRoll;          // rewind: vertical roll
uniform float uStatic;        // rewind: the signal gives out
uniform samplerCube uSky;     // the distant sky, painted once per visit
uniform float uSkyOn;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 hash33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float sq(float x) { return x * x; }
float noise3(vec3 x) {
    vec3 p = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    vec2 uv = (p.xy + vec2(37.0, 17.0) * p.z) + f.xy;
    vec2 rg = texture2D(uNoise, (uv + 0.5) / 256.0).yx;
    return mix(rg.x, rg.y, f.z);
}
float fbm2o(vec3 p) { return (0.5 * noise3(p) + 0.25 * noise3(p * 2.03 + 1.7)) / 0.75; }
float fbm3(vec3 p) { return (0.5 * noise3(p) + 0.25 * noise3(p * 2.03 + 1.7) + 0.125 * noise3(p * 4.01 + 3.1)) / 0.875; }
vec3 hueShift(vec3 c, float a) { const vec3 k = vec3(0.57735); float ca = cos(a); return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

/* ---------------- the black hole ---------------- */
vec3 blackHole(vec2 uv, vec2 A) {
    float t = uTime;
    vec2 p = (uv - uHole) * A;
    float r = length(p);
    float a = atan(p.y, p.x);
    float Rs = uRs * (1.0 - uBall);
    // light bends around the hole: each pixel sees a point further out (Einstein lens)
    float src = r - (Rs * Rs * 2.2) / max(r, 1e-4);
    float sr = max(src, 0.0);
    // the whole page is dragged in: we sample from further out as the pull grows
    float rs = sr * exp(uPull) + uPull * 0.02;
    // and it turns, much faster near the hole than at the edges, so it winds into spiral arms
    float wind = 1.0 / (sr * 3.2 + 0.09) + 0.55;
    float aa = a + uSwirl * wind;
    // spiral ripples: the arms wobble as they're pulled, like water down a drain
    aa += 0.35 * smoothstep(0.0, 1.5, uSwirl) * sin(log(sr + 0.02) * 9.0 - uSwirl * 1.7);
    // motion streaks along the spin, longer where it turns fastest
    float streak = clamp(uSwirlV * wind * 0.035, 0.0, 0.55);
    vec3 bg = vec3(0.0), wsum = vec3(0.0);
    for (int j = 0; j < 5; j++) {
        float fj = float(j) / 4.0;
        float ang = aa - streak * fj;
        vec2 q = uHole + vec2(cos(ang), sin(ang)) * rs / A;
        float inside = step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0);
        float w = (1.0 - 0.6 * fj) * inside;
        float ca = 0.004 * uPull + streak * 0.01;
        vec2 o = vec2(-sin(ang), cos(ang)) * ca;          // colour splits along the spin
        bg += w * vec3(texture2D(uFrame, q + o).r, texture2D(uFrame, q).g, texture2D(uFrame, q - o).b);
        wsum += w;
    }
    bg = bg / max(wsum.x, 1e-3);
    vec2 sp = uHole + vec2(cos(aa), sin(aa)) * rs / A;
    // the frame's edges fade into the dark, and light climbing out of the well is reddened and dimmed
    bg *= smoothstep(-0.02, 0.06, min(sp.x, 1.0 - sp.x)) * smoothstep(-0.02, 0.06, min(sp.y, 1.0 - sp.y));
    float well = smoothstep(Rs * 1.0, Rs * 3.5, r);
    bg *= mix(vec3(0.9, 0.35, 0.15), vec3(1.0), well) * (0.25 + 0.75 * well);
    // the page darkens as it's swallowed, and the swirl glows faintly hot along its arms
    bg *= 1.0 - 0.55 * smoothstep(0.6, 2.6, uPull) * smoothstep(0.5, 0.0, r);
    bg += vec3(1.0, 0.5, 0.2) * streak * 0.25 * smoothstep(0.35, 0.0, r) * (0.5 + 0.5 * sin(aa * 3.0 + log(sr + 0.02) * 6.0));
    vec3 col = bg;

    // accretion disk, almost edge-on, with the lensed far side arching over and under the shadow
    float tilt = 0.12;
    vec2 dp = rot(-0.18) * p;
    float rr = length(vec2(dp.x, dp.y / tilt));
    float Rin = Rs * 1.6, Rout = Rs * (5.5 + 2.0 * uBall);
    float spin = t * 3.0 / max(rr / max(Rs, 1e-3), 1.0);
    float swirl = fbm3(vec3(rr / max(Rs, 1e-3) * 2.4, (atan(dp.y / tilt, dp.x) - spin) * 2.0, t * 0.3));
    float band = smoothstep(Rin, Rin * 1.25, rr) * (1.0 - smoothstep(Rout * 0.6, Rout, rr));
    float beam = 1.0 + 0.75 * dp.x / max(rr, 1e-4);                 // the side spinning toward us is brighter
    // the far half hides behind the shadow; the cut follows the shadow's circle so its edge stays perfectly round
    float front = smoothstep(Rs * 0.04, -Rs * 0.04, dp.y) + smoothstep(Rs * 1.02, Rs * 1.22, r);
    vec3 hot = mix(vec3(1.0, 0.45, 0.12), vec3(1.0, 0.92, 0.75), smoothstep(Rout, Rin, rr));
    hot = mix(hot, hueShift(hot, 0.6 * sin(t * 0.3 + rr * 30.0)), 0.18);   // a breath of the page's colour
    float disk = band * (0.35 + 0.9 * swirl) * beam * min(front, 1.0);
    // the lensed image of the disk's far side: a halo hugging the shadow, brightest top and bottom
    float halo = exp(-sq((r - Rs * 1.55) / (Rs * 0.32))) * (0.35 + 0.65 * sq(sin(a))) * (0.6 + 0.6 * swirl);
    col += hot * (disk * 2.4 + halo * 1.6) * uDisk;
    // the photon ring and the shadow
    col += vec3(1.0, 0.85, 0.65) * exp(-sq((r - Rs * 1.04) / (Rs * 0.035))) * 1.2 * uDisk;
    col *= smoothstep(Rs * 0.98, Rs * 1.01, r);

    // the seed: everything compressed to a pulsing point of light
    float ball = uBall;
    float core = exp(-r * r / sq(0.004 + 0.012 * ball)) * ball;
    vec3 seedCol = mix(vec3(1.0, 0.75, 0.45), vec3(0.8, 0.9, 1.0), uStrobe);
    col += seedCol * core * (0.6 + 3.0 * uStrobe);
    col += seedCol * exp(-r * r * 60.0) * ball * uStrobe * 0.8;
    // an anamorphic streak and rays on every pulse
    col += vec3(0.6, 0.75, 1.0) * exp(-abs(p.y) * 160.0) * exp(-abs(p.x) * 2.5) * ball * uStrobe * 1.6;
    float rays = pow(0.5 + 0.5 * sin(a * 9.0 + t * 2.0), 8.0) + pow(0.5 + 0.5 * sin(a * 5.0 - t * 3.0), 12.0);
    col += seedCol * rays * exp(-r * 6.0) * ball * uStrobe * 0.6;
    return col;
}

/* ---------------- the universe ---------------- */
vec3 nebulaColor(float k, float w) {
    vec3 teal = vec3(0.05, 0.42, 0.55), violet = vec3(0.32, 0.16, 0.8), magenta = vec3(0.78, 0.14, 0.46), amber = vec3(1.0, 0.56, 0.2);
    vec3 c = mix(teal, violet, smoothstep(0.0, 0.35, k));
    c = mix(c, magenta, smoothstep(0.35, 0.65, k));
    return mix(c, amber, smoothstep(0.68, 0.95, k) * (0.4 + 0.6 * w));
}

float sphereHit(vec3 ro, vec3 rd, vec3 c, float r) {
    vec3 oc = ro - c;
    float b = dot(oc, rd), h = b * b - dot(oc, oc) + r * r;
    if (h < 0.0) return -1.0;
    return -b - sqrt(h);
}

vec3 starField(vec3 rd) {
    vec3 col = vec3(0.0);
    for (int i = 0; i < 3; i++) {
        float sc = 160.0 + float(i) * 230.0;
        vec3 q = rd * sc + uSeed * 31.0;
        vec3 id = floor(q), f = fract(q) - 0.5;
        vec3 h = hash33(id);
        vec3 o = (h - 0.5) * 0.7;
        float d = length(f - o);
        float on = step(0.8 - float(i) * 0.05, h.x);
        float tw = 0.82 + 0.18 * sin(uTime * (1.0 + h.z * 3.0) + h.y * 40.0);
        vec3 c = mix(vec3(0.65, 0.78, 1.0), vec3(1.0, 0.82, 0.6), h.y);
        // a star is never drawn smaller than about a pixel; when it's widened, it's dimmed to keep the same light
        float k0 = 260.0 + float(i) * 200.0;
        float px = sc / (1.25 * uRes.y);                        // one pixel, measured in star cells
        float k = min(k0, 1.0 / max(px * px * 0.8, 1e-6));
        // widened stars fade faster than their size grows, so the faintest drop out instead of becoming a grain
        col += c * on * tw * (exp(-d * d * k) * (3.0 - float(i) * 0.7) * pow(k / k0, 1.25) + exp(-d * d * 40.0) * 0.08);
    }
    return col;
}

vec3 milkyWay(vec3 rd) {
    vec3 n = normalize(vec3(0.25, 1.0, 0.35) + (uSeed - 0.5) * 0.6);
    float b = dot(rd, n);
    float lane = exp(-b * b * 14.0);
    if (lane < 0.02) return vec3(0.0);
    float f = fbm3(rd * 3.0 + uSeed * 9.0), g = fbm2o(rd * 9.0 + 4.0);
    vec3 c = mix(vec3(0.25, 0.22, 0.45), vec3(0.75, 0.5, 0.35), f) * lane * (0.12 + 0.25 * g);
    c *= 1.0 - smoothstep(0.5, 0.7, fbm2o(rd * 6.0 + 8.0)) * exp(-b * b * 60.0) * 0.8;   // dark rift
    return c;
}

vec3 galaxies(vec3 rd) {
    vec3 col = vec3(0.0);
    for (int i = 0; i < 4; i++) {
        float fi = float(i);
        vec3 h = hash33(uSeed * 13.0 + fi * 7.1);
        vec3 g = normalize(h * 2.0 - 1.0 + vec3(0.0, 0.0, 0.001));
        float cg = dot(rd, g);
        if (cg < 0.96) continue;
        vec3 n = normalize(hash33(h * 5.0 + 1.3) - 0.5);
        vec3 e1 = normalize(cross(n, g)), e2 = cross(g, e1);
        vec2 q = vec2(dot(rd, e1), dot(rd, e2));
        q.y /= 0.3 + 0.7 * h.y;                    // inclination
        float size = 0.05 + 0.08 * h.z;
        float r = length(q) / size, th = atan(q.y, q.x);
        float arms = 0.5 + 0.5 * cos(2.0 * th - log(r + 0.02) * 4.5 + fi * 2.0);
        float disk = exp(-r * 3.2) * (0.25 + 0.75 * pow(arms, 2.0) * smoothstep(0.03, 0.25, r));
        float core = exp(-r * r * 90.0);
        vec3 armCol = mix(vec3(0.55, 0.65, 1.0), vec3(1.0, 0.45, 0.7), smoothstep(0.55, 0.85, noise3(vec3(q * 140.0, fi))) * arms);
        col += armCol * disk * 0.9 + vec3(1.0, 0.85, 0.6) * core * 1.4;
    }
    return col;
}

// the distant sky: read from the painted cube map, or drawn live if this device couldn't paint it
vec3 skyAt(vec3 rd) {
    if (uSkyOn > 0.5) { vec3 s = textureCube(uSky, rd).rgb; return s * s * 2.0; }
    return milkyWay(rd) + galaxies(rd);
}

vec4 nebula(vec3 ro, vec3 rd, float maxT, float expand) {
    vec3 acc = vec3(0.0);
    float T = 1.0, t = 2.0;
    for (int i = 0; i < 9; i++) {
        if (t > maxT) break;
        vec3 p = ro + rd * t;
        vec3 q = p * 0.03 / expand + uSeed * 10.0;
        float n = fbm3(q);
        float d = smoothstep(0.53, 0.82, n);
        float stepLen = t * 0.45;
        if (d > 0.001) {
            float w = fbm2o(q * 3.1 + 7.0);
            // dust in thin dark threads rather than blobs, and a glowing skin where the gas thins out
            float dust = smoothstep(0.8, 0.96, 1.0 - abs(fbm2o(q * 1.7 + 11.0) * 2.0 - 1.0));
            float dens = d * (0.3 + 0.9 * w) * stepLen * 0.015;
            float k = fract(noise3(q * 0.45 + 3.0) * 1.6 + uSeed.x * 0.37);
            float skin = d * (1.0 - d) * 4.0;
            vec3 c = nebulaColor(k, w) * (0.35 + 1.6 * w * w + skin * 0.7);
            acc += T * c * dens * 3.0 * (1.0 - dust * 0.85);
            T *= 1.0 - clamp(dens * (0.35 + dust * 2.2), 0.0, 1.0);
        }
        t *= 1.45;
    }
    return vec4(acc, T);
}

vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
float fbm5(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise3(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s / 0.96875; }

// craters: dark bowls with bright rims, scattered through space so the surface cuts them as discs
float craters(vec3 p) {
    vec3 b = floor(p - 0.5);
    float k = 0.0;
    for (int x = 0; x <= 1; x++)
    for (int y = 0; y <= 1; y++)
    for (int z = 0; z <= 1; z++) {
        vec3 id = b + vec3(float(x), float(y), float(z));
        vec3 h = hash33(id + 17.0);
        if (h.z < 0.35) continue;
        float r = 0.18 + 0.3 * h.x;
        float d = length(p - (id + 0.2 + 0.6 * h)) / r;
        k += -0.5 * smoothstep(1.0, 0.2, d) + 0.35 * exp(-sq((d - 1.0) / 0.18));
    }
    return k;
}

// what the surface shader found, for the lighting afterwards
float gSea, gCloud, gLights;

vec3 planetSurface(vec3 N, vec3 h, float kind) {
    gSea = 0.0; gCloud = 0.0; gLights = 0.0;
    float spinA = uTime * 0.015 * (0.5 + h.y);
    vec3 P = rotY(N, spinA);              // turning the point (not the longitude) keeps the surface seamless
    float lat = N.y;
    if (kind < 0.45) {        // gas giant: turbulent bands, eddies and a great storm
        float warp = fbm3(P * vec3(2.2, 7.0, 2.2) + h * 20.0);
        float eddy = noise3(P * vec3(7.0, 22.0, 7.0) + h * 9.0);
        float la = lat + (warp - 0.5) * 0.16 + (eddy - 0.5) * 0.04;
        float bands = 0.5 + 0.5 * sin(la * (9.0 + 9.0 * h.x) + h.y * 6.0);
        float fine = noise3(vec3(la * 70.0, h.z * 13.0, h.x * 7.0));
        vec3 cA, cB, cC, cD;
        if (h.z < 0.4)       { cA = vec3(0.93, 0.86, 0.72); cB = vec3(0.8, 0.58, 0.38); cC = vec3(0.6, 0.33, 0.2);  cD = vec3(0.98, 0.95, 0.88); }
        else if (h.z < 0.72) { cA = vec3(0.72, 0.88, 0.96); cB = vec3(0.38, 0.62, 0.86); cC = vec3(0.2, 0.35, 0.68); cD = vec3(0.9, 0.97, 1.0); }
        else                 { cA = vec3(0.92, 0.75, 0.88); cB = vec3(0.62, 0.38, 0.75); cC = vec3(0.35, 0.2, 0.5);  cD = vec3(1.0, 0.85, 0.7); }
        vec3 c = mix(cA, cB, smoothstep(0.25, 0.75, bands));
        c = mix(c, cC, smoothstep(0.55, 0.85, fine) * 0.55);
        c = mix(c, cD, smoothstep(0.62, 0.9, warp) * 0.4);
        // the great storm: an oval that slowly turns
        vec3 sd = normalize(vec3(cos(h.x * 6.28), (h.y - 0.5) * 0.9, sin(h.x * 6.28)));
        vec3 dv = (P - sd) * vec3(1.0, 2.4, 1.0);
        float ds = length(dv);
        float storm = smoothstep(0.24, 0.05, ds);
        float curl = noise3(vec3(rot(ds * 14.0 - uTime * 0.3) * vec2(dv.x + dv.z, dv.y) * 10.0, h.z * 5.0));
        c = mix(c, mix(cC, cD, curl) * vec3(1.15, 0.8, 0.7), storm * 0.85);
        return c * (0.9 + 0.2 * fine);
    }
    if (kind < 0.8) {         // rocky world: continents, mountains, shallow seas, ice caps, weather
        float cont = fbm5(P * 1.7 + h * 30.0);
        float sea = 0.53 + (h.y - 0.5) * 0.1;
        float mount = pow(1.0 - abs(noise3(P * 9.0 + h * 5.0) * 2.0 - 1.0), 3.0);
        float hgt = cont + mount * 0.07 * smoothstep(sea, sea + 0.06, cont);
        float wet = fbm3(P * 3.0 + 40.0 + h * 3.0);
        float coast = smoothstep(sea - 0.05, sea, cont);
        vec3 water = mix(mix(vec3(0.01, 0.05, 0.18), vec3(0.02, 0.1, 0.2), h.z), mix(vec3(0.04, 0.3, 0.42), vec3(0.08, 0.38, 0.36), h.z), coast * coast);
        vec3 land = mix(mix(vec3(0.78, 0.6, 0.4), vec3(0.72, 0.42, 0.28), h.x), mix(vec3(0.16, 0.32, 0.12), vec3(0.3, 0.42, 0.18), h.x), smoothstep(0.42, 0.6, wet));
        land = mix(land, vec3(0.42, 0.38, 0.34), smoothstep(0.67, 0.77, hgt));
        float isLand = smoothstep(sea, sea + 0.008, hgt);
        vec3 c = mix(water, land, isLand);
        float ice = smoothstep(0.74, 0.82, abs(lat) + (cont - 0.5) * 0.3);
        c = mix(c, vec3(0.93, 0.96, 1.0), max(ice, smoothstep(0.78, 0.83, hgt) * isLand));
        gSea = (1.0 - isLand) * (1.0 - ice);
        // clouds turn a little faster than the ground and curl as they go
        vec3 cw = rotY(N, spinA * 1.6 + 0.4) * 3.2 + h * 7.0;
        cw += (vec3(noise3(cw * 0.9), noise3(cw * 0.9 + 5.0), noise3(cw * 0.9 + 9.0)) - 0.5) * 1.6;
        float cl = fbm5(cw) + (noise3(cw * 5.0) - 0.5) * 0.12;
        gCloud = smoothstep(0.54, 0.8, cl);
        c *= 1.0 - 0.3 * smoothstep(0.44, 0.58, cl) * (1.0 - gCloud);      // soft shade under their edges
        c = mix(c, vec3(0.97), gCloud * 0.8);
        // some worlds are lived on: their cities light up the night side
        gLights = step(0.55, h.x) * isLand * (1.0 - ice) * smoothstep(0.55, 0.8, noise3(P * 30.0 + h * 3.0)) * smoothstep(0.5, 0.85, noise3(P * 95.0 + 3.0));
        return c;
    }
    // barren: dust, dark plains and craters on craters
    float n = fbm5(P * 4.0 + h * 11.0);
    float mare = smoothstep(0.5, 0.62, fbm3(P * 1.6 + h * 4.0));
    vec3 c = mix(vec3(0.5, 0.47, 0.44), vec3(0.78, 0.75, 0.7), n);
    c = mix(c, c * vec3(0.55, 0.55, 0.6), mare);
    c *= mix(vec3(1.0), vec3(1.15, 0.75, 0.55), step(0.62, h.x));          // some are rust red
    return c * (1.0 + (craters(P * 5.0 + h * 50.0) + craters(P * 13.0 + h * 20.0) * 0.6) * 0.5);
}

vec3 universe(vec3 ro, vec3 rd, vec2 uv, vec2 A) {
    vec3 L = normalize(vec3(0.6, 0.35, -0.5) + (uSeed - 0.5));
    float expand = 1.0 + 3.0 * exp(-max(uBang, 0.0) * 0.6);

    vec3 col = vec3(0.004, 0.006, 0.014) + vec3(0.01, 0.0, 0.02) * (rd.y * 0.5 + 0.5);
    col += skyAt(rd) + starField(rd);

    // planets, moons, suns and asteroids near us (listed by the page each frame).
    // The loops only find the nearest hit; the costly surface is shaded once afterwards.
    float tHit = 1e9, hitKind = 0.0, hitR = 1.0, hitFade = 1.0, hitType = 0.0;
    vec3 hitC = vec3(0.0), hitH = vec3(0.0);
    float ringT = 1e9; vec4 ringCol = vec4(0.0);
    vec3 glow = vec3(0.0);
    for (int i = 0; i < 6; i++) {
        vec4 P = uPl[i];
        if (P.w <= 0.0) continue;
        vec3 c = P.xyz; float R = P.w; vec4 Q = uPq[i];
        vec3 oc = c - ro;
        float tc = dot(oc, rd);
        // drift right up to a world and it thins away rather than filling the screen
        float near = smoothstep(R * 1.6, R * 3.2, length(oc));
        float t = sphereHit(ro, rd, c, R);
        if (t > 0.0 && t < tHit) { tHit = t; hitKind = 1.0; hitC = c; hitR = R; hitH = Q.xyz; hitType = Q.w; hitFade = near; }
        vec3 atm = mix(vec3(0.35, 0.6, 1.0), vec3(1.0, 0.55, 0.35), Q.z);
        if (tc > 0.0) {
            float dm = length(oc - rd * tc);
            glow += atm * exp(-max(dm - R, 0.0) / (R * 0.08)) * step(R, dm) * 0.25 * (1.0 - smoothstep(85.0, 130.0, tc)) * near;
        }
        vec4 RG = uRing[i];
        if (RG.w > 0.5) {
            vec3 n = RG.xyz;
            float dn = dot(rd, n);
            float tp = dot(oc, n) / (abs(dn) > 1e-3 ? dn : 1e-3);
            if (tp > 0.0 && tp < ringT) {
                float rr = length(ro + rd * tp - c) / R;
                if (rr > 1.35 && rr < 2.4) {
                    vec4 RB = uRingB[i];
                    // hundreds of fine ringlets, a dark gap, and the planet's shadow lying across them
                    float fine = noise3(vec3(rr * 60.0, RB.x * 20.0, 0.5));
                    float bands = 0.6 * fine + 0.4 * (0.5 + 0.5 * sin(rr * 23.0 + RB.x * 9.0));
                    float gap = smoothstep(0.015, 0.045, abs(rr - (1.8 + RB.y * 0.25)));
                    float a = (0.15 + 0.75 * bands) * gap * smoothstep(1.35, 1.45, rr) * (1.0 - smoothstep(2.25, 2.4, rr));
                    float shade = sphereHit(ro + rd * tp, L, c, R) > 0.0 ? 0.12 : 1.0;
                    vec3 rc = mix(vec3(0.88, 0.76, 0.6), vec3(0.62, 0.66, 0.82), RB.y) * (0.75 + 0.5 * fine);
                    rc *= (0.35 + 0.9 * max(dot(n, L) * sign(-dn), 0.15)) * shade;
                    ringT = tp; ringCol = vec4(rc, a * (1.0 - smoothstep(85.0, 130.0, tp)) * near);
                }
            }
        }
        vec4 M = uMoon[i];
        if (M.w > 0.0) {
            float tm = sphereHit(ro, rd, M.xyz, M.w);
            if (tm > 0.0 && tm < tHit) { tHit = tm; hitKind = 2.0; hitC = M.xyz; hitR = M.w; hitH = Q.zxy; hitFade = smoothstep(M.w * 2.0, M.w * 5.0, tm); }
        }
    }
    for (int i = 0; i < 2; i++) {
        vec4 P = uSun[i];
        if (P.w <= 0.0) continue;
        vec3 oc = P.xyz - ro; float tc = dot(oc, rd);
        if (tc > 0.0) {
            float dm = length(oc - rd * tc);
            glow += mix(vec3(1.0, 0.8, 0.5), vec3(0.75, 0.85, 1.0), uSunC[i].x) * (P.w * P.w / (dm * dm + P.w * 0.3)) * 0.12 * (1.0 - smoothstep(90.0, 135.0, tc));
            float t = sphereHit(ro, rd, P.xyz, P.w);
            if (t > 0.0 && t < tHit) { tHit = t; hitKind = 3.0; hitC = P.xyz; hitR = P.w; hitH = vec3(0.0, 0.0, uSunC[i].x); hitFade = 1.0; }
        }
    }
    for (int i = 0; i < 8; i++) {
        vec4 P = uRock[i];
        if (P.w <= 0.0) continue;
        float t = sphereHit(ro, rd, P.xyz, P.w);
        if (t > 0.0 && t < tHit) { tHit = t; hitKind = 4.0; hitC = P.xyz; hitR = P.w; hitH = fract(P.xyz * 0.37); hitFade = 1.0 - smoothstep(15.0, 24.0, t); }
    }

    // drifting stardust: parallax specks in a fine grid around us
    const float S = 7.0;
    vec3 sc0 = floor(ro / S - 0.5);       // the 8 cells closest to us
    for (int x = 0; x <= 1; x++)
    for (int y = 0; y <= 1; y++)
    for (int z = 0; z <= 1; z++) {
        vec3 id = sc0 + vec3(float(x), float(y), float(z));
        vec3 h = hash33(id * 1.7 + uSeed * 5.0);
        vec3 op = (id + 0.2 + 0.6 * h) * S - ro;
        float tp = dot(op, rd);
        float dm2 = dot(op, op) - tp * tp;
        float wpx = max(0.012, 1.2 / (1.25 * uRes.y));                 // at least a pixel or so wide
        glow += mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.8, 0.6), h.y) * exp(-dm2 / sq(wpx * max(tp, 0.2))) * 0.5 * (0.012 / wpx) * (1.0 - smoothstep(8.0, 14.0, tp)) * step(0.2, tp);
    }

    // shade whatever we hit, once
    vec3 hitCol = col;
    if (hitKind > 0.5) {
        vec3 N = normalize(ro + rd * tHit - hitC);
        vec3 sc;
        if (hitKind < 1.5) {
            float ndl = dot(N, L);
            float diff = smoothstep(-0.08, 0.5, ndl);
            vec3 atm = mix(vec3(0.35, 0.6, 1.0), vec3(1.0, 0.55, 0.35), hitH.z);
            float mu = max(dot(N, -rd), 0.0);
            float rim = pow(1.0 - mu, 3.0);
            sc = planetSurface(N, hitH, hitType) * (diff * 1.25 + 0.04) * (0.75 + 0.25 * mu);     // a little starlight on the night side, darker at the limb
            sc += vec3(1.0, 0.92, 0.8) * pow(max(dot(N, normalize(L - rd)), 0.0), 80.0) * gSea * (1.0 - gCloud) * diff * 1.4;   // sun glint on the seas
            sc += vec3(1.0, 0.45, 0.2) * exp(-sq(ndl / 0.12)) * (hitType < 0.8 ? 0.12 : 0.04);   // a sunset band along the terminator
            sc += vec3(1.0, 0.75, 0.4) * gLights * smoothstep(0.1, -0.15, ndl) * 0.9;           // city lights in the dark
            sc += atm * rim * (0.25 + diff * 0.9);
            hitFade *= 1.0 - smoothstep(85.0, 130.0, tHit);
        } else if (hitKind < 2.5) {
            sc = planetSurface(N, hitH, 0.9) * (smoothstep(-0.05, 0.4, dot(N, L)) * 1.2 + 0.01);
            hitFade *= 1.0 - smoothstep(85.0, 130.0, tHit);
        } else if (hitKind < 3.5) {
            // a boiling surface of granules and dark spots, brightest at the centre
            vec3 suc = mix(vec3(1.0, 0.8, 0.5), vec3(0.75, 0.85, 1.0), hitH.z);
            vec3 Ps = rotY(N, uTime * 0.02);
            float gran = fbm3(Ps * 14.0 + uTime * 0.08);
            float spots = smoothstep(0.68, 0.76, fbm3(Ps * 3.0 + 9.0));
            sc = suc * (2.0 + 1.6 * gran) * (0.45 + 0.55 * pow(max(dot(N, -rd), 0.0), 0.45)) * (1.0 - spots * 0.55);
        } else {
            vec3 N0 = N;
            N = normalize(N + (vec3(noise3(N * 6.0 + hitH * 9.0), noise3(N * 6.0 + 3.0), noise3(N * 6.0 + 7.0)) - 0.5) * 0.9);
            vec3 rc = mix(vec3(0.3, 0.27, 0.24), vec3(0.44, 0.37, 0.3), noise3(N0 * 5.0 + hitH * 7.0));
            sc = rc * (smoothstep(-0.1, 0.6, dot(N, L)) * 1.3 + 0.02) * (1.0 + craters(N0 * 4.0 + hitH * 30.0) * 0.6);
        }
        hitCol = mix(col, sc, hitFade);
    }

    // gas: the nebulae, thinned by whatever stands in front
    vec4 neb = nebula(ro, rd, min(tHit, 80.0), expand);
    col = hitCol;
    col = col * neb.a + neb.rgb;
    if (ringT < tHit) col = mix(col, ringCol.rgb, ringCol.a);
    col += glow;

    // comets slipping past
    for (int i = 0; i < 2; i++) {
        float fi = float(i);
        vec3 hc = hash33(uSeed * 3.0 + fi * 4.7);
        float w = 0.025 + 0.02 * hc.x;
        vec3 head = ro + vec3(sin(uTime * w + fi * 3.0) * 34.0, (hc.y - 0.5) * 18.0 + sin(uTime * w * 0.7) * 6.0, cos(uTime * w + fi * 3.0) * 34.0);
        vec3 vel = normalize(vec3(cos(uTime * w + fi * 3.0), 0.0, -sin(uTime * w + fi * 3.0)));
        for (int k = 0; k < 2; k++) {
            vec3 tail = normalize(-vel + (k == 0 ? -L * 0.35 : vec3(0.0, 0.25, 0.0)));
            vec3 B = head + tail * (k == 0 ? 9.0 : 12.0);
            vec3 v = B - head, w0 = ro - head;
            float b = dot(rd, v), c = dot(v, v), d = dot(rd, w0), e = dot(v, w0);
            float den = c - b * b;
            float tc = clamp((e - b * d) / max(den, 1e-4), 0.0, 1.0);
            vec3 q = head + v * tc;
            float sc = max(dot(q - ro, rd), 0.0);
            float dist = length(ro + rd * sc - q);
            float wid = 0.06 + tc * (k == 0 ? 0.9 : 0.5);
            vec3 tc0 = k == 0 ? vec3(1.0, 0.9, 0.75) : vec3(0.45, 0.7, 1.0);
            col += tc0 * exp(-sq(dist / wid)) * pow(1.0 - tc, 1.6) * 0.55;
        }
        vec3 oh = head - ro; float th = dot(oh, rd);
        if (th > 0.0) col += vec3(0.9, 0.95, 1.0) * exp(-sq(length(oh - rd * th) / 0.12)) * 1.4;
    }
    return col;
}

void main() {
    vec2 uv = vUv;
    vec2 A = vec2(uRes.x / uRes.y, 1.0);
    float t = uTime;

    // rewind: the tape wobbles, tracking breaks and the picture rolls away
    if (uVhs > 0.0) {
        float line = floor(uv.y * uRes.y / 3.0);
        uv.x += (sin(uv.y * 35.0 + t * 50.0) * 0.004 + (hash(vec2(line, floor(t * 24.0))) - 0.5) * 0.01) * uVhs;
        float band = step(0.94, hash(vec2(floor(uv.y * 14.0 - t * 9.0), floor(t * 12.0))));
        uv.x += band * 0.06 * uVhs;
        uv.y = fract(uv.y + uRoll);
        uv.y = 0.5 + (uv.y - 0.5) * (1.0 + 0.35 * uVhs * smoothstep(0.3, 1.0, fract(uRoll)));
    }

    vec3 col;
    if (uMode < 0.5) {
        col = blackHole(uv, A);
    } else {
        vec2 sc = (uv - 0.5) * A;
        vec3 rd = normalize(uRot * vec3(sc, 1.25));
        col = universe(uCam, rd, uv, A);

        // the big bang: a white burst, a ring of plasma, light streaking outward
        float bang = max(uBang, 0.0);
        float r = length(sc);
        float R = bang * 1.1;
        float ang = atan(sc.y, sc.x);
        col *= smoothstep(R, R - 0.25, r) * (1.0 - exp(-bang * 1.5)) + (1.0 - step(0.0, uBang));
        col += hueShift(vec3(1.0, 0.45, 0.2), ang * 2.0 + bang * 2.0) * exp(-sq((r - R) / (0.05 + bang * 0.05))) * 1.6 * exp(-bang * 0.7);
        float warp = exp(-bang * 0.9);
        float streak = step(0.93, hash(vec2(floor(ang * 260.0), 1.0))) * fract(r * 2.0 - bang * 3.0 + hash(vec2(floor(ang * 260.0), 2.0)));
        col += vec3(0.75, 0.85, 1.0) * pow(streak, 6.0) * warp * smoothstep(0.0, 0.1, r) * 1.5;
        col += vec3(1.0, 0.97, 0.92) * exp(-bang * 3.2) * 2.5;
    }

    // the visitor's light: a soft, shifting aura wherever the pointer drifts
    if (uAura.z > 0.0) {
        vec2 ap = (vUv - uAura.xy) * A;
        float ad = length(ap);
        float wisps = fbm3(vec3(atan(ap.y, ap.x) * 1.6, ad * 9.0 - t * 0.9, t * 0.2));
        vec3 ac = hueShift(vec3(0.55, 0.35, 1.0), t * 0.4 + ad * 5.0);
        col *= 1.0 + exp(-ad * ad * 22.0) * 0.6 * uAura.z;                     // it lights what it passes
        col += ac * (exp(-ad * ad * 900.0) * 0.5 + wisps * exp(-ad * 10.0) * 0.32 + exp(-ad * ad * 70.0) * 0.12) * uAura.z;
    }

    // filmic response, vignette, grain
    col = 1.0 - exp(-col * 1.25);
    col *= 1.0 - 0.35 * dot((vUv - 0.5) * A, (vUv - 0.5) * A);
    float grain = hash(floor(vUv * uRes) + fract(t * 7.0) * 91.0);
    col += (grain - 0.5) * 0.008;

    if (uVhs > 0.0) {
        float scan = 0.85 + 0.15 * sin(vUv.y * uRes.y * 1.5);
        col = mix(col, vec3(dot(col, vec3(0.33))), 0.25 * uVhs) * mix(1.0, scan, uVhs);
        col += vec3(0.9) * step(0.985, hash(vec2(floor(vUv.y * 90.0), floor(t * 30.0)))) * 0.35 * uVhs;
    }
    col = mix(col, vec3(grain), uStatic);
    gl_FragColor = vec4(col, 1.0);
}`;

    /* The distant sky (Milky Way, emission nebulae, galaxies and a haze of faint stars) only depends on
       which way you look, so it's painted once into a cube map while the black hole forms. That lets it
       carry far more detail than could ever be drawn live, and makes every frame after the bang cheaper. */
    const SKY = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uNoise;
uniform vec3  uSeed;
uniform float uFace;
uniform float uSize;

float sq(float x) { return x * x; }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 hash33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float noise3(vec3 x) {
    vec3 p = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    vec2 uv = (p.xy + vec2(37.0, 17.0) * p.z) + f.xy;
    vec2 rg = texture2D(uNoise, (uv + 0.5) / 256.0).yx;
    return mix(rg.x, rg.y, f.z);
}
float fbm4(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise3(p); p = p * 2.02 + vec3(3.1, 1.7, 5.3); a *= 0.5; } return s / 0.9375; }
float fbm6(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * noise3(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s / 0.984375; }
float ridge5(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * (1.0 - abs(noise3(p) * 2.0 - 1.0)); p = p * 2.03 + vec3(1.3, 7.1, 2.9); a *= 0.5; } return s / 0.96875; }
vec3 hueShift(vec3 c, float a) { const vec3 k = vec3(0.57735); float ca = cos(a); return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca); }

// the direction each texel of each cube face looks along (the standard GL cube map layout)
vec3 faceDir(vec2 c) {
    float u = c.x, v = c.y;
    if (uFace < 0.5) return vec3(1.0, -v, -u);
    if (uFace < 1.5) return vec3(-1.0, -v, u);
    if (uFace < 2.5) return vec3(u, 1.0, v);
    if (uFace < 3.5) return vec3(u, -1.0, -v);
    if (uFace < 4.5) return vec3(u, -v, 1.0);
    return vec3(-u, -v, -1.0);
}

// our galaxy seen from inside: a band of star clouds, a warm glowing heart, torn by lanes of dust
vec4 milky(vec3 d) {
    vec3 n = normalize(vec3(0.25, 1.0, 0.35) + (uSeed - 0.5) * 0.6);
    vec3 e1 = normalize(cross(n, vec3(0.31, 0.17, 0.93)));
    vec3 e2 = cross(n, e1);
    float ga = uSeed.y * 6.2832;
    vec3 g = e1 * cos(ga) + e2 * sin(ga);
    float b = dot(d, n);
    float bb = b + (fbm4(d * 1.6 + uSeed * 7.0) - 0.5) * 0.16;
    float toCore = max(dot(d, g), 0.0);
    float thick = 0.1 + 0.08 * toCore;
    float glow = exp(-sq(bb / (thick * 3.0)));
    if (glow < 0.004) return vec4(0.0);
    float band = exp(-sq(bb / thick));
    float bulge = pow(toCore, 10.0) * exp(-bb * bb * 14.0);
    float clouds = pow(fbm6(d * 5.0 + uSeed * 3.0), 2.2) * 2.2;
    float knots = smoothstep(0.62, 0.85, fbm4(d * 18.0 + 4.0));
    float lanes = smoothstep(0.7, 0.95, ridge5(d * 4.0 + uSeed * 11.0)) * exp(-sq((bb - 0.012) / (thick * 0.6)));
    float patches = smoothstep(0.5, 0.75, fbm4(d * 7.0 + 9.0)) * band;
    float absorb = exp(-(lanes * 2.8 + patches * 1.1));
    vec3 cool = vec3(0.55, 0.66, 1.0), warm = vec3(1.0, 0.78, 0.52);
    vec3 c = mix(cool, warm, clamp(toCore * 0.9 + clouds * 0.25 - 0.15, 0.0, 1.0));
    vec3 light = c * (glow * 0.05 + band * (0.07 + 0.3 * clouds) + knots * band * 0.12) + warm * bulge * 0.7;
    light *= absorb;
    light += vec3(0.5, 0.18, 0.08) * lanes * (1.0 - lanes) * band * 0.14;          // light reddened at the dust's edges
    light += vec3(1.0, 0.3, 0.45) * smoothstep(0.78, 0.92, fbm4(d * 26.0 + 17.0)) * band * absorb * 0.28;   // star-forming knots
    return vec4(light, band * absorb);
}

// glowing clouds of gas: teal cores, red edges, golden streaks, bright filaments and dark dust
vec4 nebulae(vec3 d) {
    vec3 acc = vec3(0.0);
    float T = 1.0;
    for (int i = 0; i < 4; i++) {
        float fi = float(i);
        vec3 h = hash33(uSeed * 17.0 + fi * 3.31);
        vec3 c = normalize(h * 2.0 - 1.0 + vec3(0.0, 0.0, 0.001));
        float size = 0.24 + 0.24 * h.x;
        float cd = dot(d, c);
        if (cd < 0.3) continue;
        float r = sqrt(max(2.0 * (1.0 - cd), 0.0)) / size;
        if (r > 1.6) continue;
        vec3 p = d * (1.6 / size) + h * 20.0;
        vec3 w = vec3(fbm4(p), fbm4(p + vec3(5.2, 1.3, 2.8)), fbm4(p + vec3(9.7, 4.1, 7.3)));
        vec3 q = p + (w - 0.5) * 2.6;
        float f = fbm6(q);
        float mask = smoothstep(1.25, 0.2, r + (f - 0.5) * 1.1);
        if (mask <= 0.0) continue;
        float gas = smoothstep(0.38, 0.8, f) * mask;
        float fil = pow(ridge5(q * 1.7 + 3.0), 5.0) * mask;
        float k = fbm4(q * 0.7 + 11.0);
        vec3 col = mix(vec3(0.12, 0.78, 0.85), vec3(1.0, 0.22, 0.32), smoothstep(0.38, 0.62, k + (r - 0.5) * 0.3));
        col = mix(col, vec3(1.0, 0.62, 0.22), smoothstep(0.6, 0.78, k) * 0.55);
        col = hueShift(col, (h.y - 0.5) * 1.2);
        vec3 em = col * (gas * 0.2 + fil * 0.75) + vec3(0.8, 0.9, 1.0) * exp(-r * r * 5.0) * gas * 0.2;
        float dust = smoothstep(0.52, 0.7, fbm6(q * 1.3 + 21.0)) * mask;
        acc *= 1.0 - dust * 0.6;
        acc += em * (1.0 - dust * 0.85) + col * dust * (1.0 - dust) * 4.0 * fil * 0.3;
        T *= 1.0 - dust * 0.75;
    }
    return vec4(acc, T);
}

// far-off spiral galaxies, one of them closer and grander than the rest
vec3 galaxies(vec3 d) {
    vec3 col = vec3(0.0);
    for (int i = 0; i < 6; i++) {
        float fi = float(i);
        vec3 h = hash33(uSeed * 13.0 + fi * 7.1);
        vec3 g = normalize(h * 2.0 - 1.0 + vec3(0.0, 0.0, 0.001));
        float size = (0.025 + 0.05 * h.z * h.z) * (i == 0 ? 2.4 : 1.0);
        float cg = dot(d, g);
        if (cg < 1.0 - sq(size * 2.2) * 0.5) continue;
        vec3 n = normalize(hash33(h * 5.0 + 1.3) - 0.5);
        vec3 e1 = normalize(cross(n, g)), e2 = cross(g, e1);
        vec2 q = vec2(dot(d, e1), dot(d, e2));
        q.y /= 0.25 + 0.75 * h.y;
        float r = length(q) / size, th = atan(q.y, q.x);
        float twist = 4.0 + 2.0 * h.x;
        float ph = 2.0 * th - log(r + 0.03) * twist + fi * 2.0;
        float clump = fbm4(vec3(q / size * 6.0, fi * 3.0));
        float arms = pow(0.5 + 0.5 * cos(ph), 3.0) * (0.5 + clump);
        float disk = exp(-r * 3.0) * (0.2 + 0.9 * arms * smoothstep(0.05, 0.3, r));
        float lane = pow(0.5 + 0.5 * cos(ph + 0.7), 6.0) * smoothstep(0.08, 0.25, r) * exp(-r * 1.5);
        float core = exp(-r * r * 60.0);
        vec3 armCol = mix(vec3(0.5, 0.62, 1.0), vec3(1.0, 0.35, 0.6), smoothstep(0.68, 0.85, clump) * arms);
        col += armCol * disk * 0.55 * (1.0 - lane * 0.75) + vec3(1.0, 0.82, 0.55) * (core * 1.3 + exp(-r * 6.0) * 0.12);
    }
    return col;
}

// a haze of faint stars, thicker along the Milky Way
vec3 starHaze(vec2 uv, float dens) {
    vec2 px = floor(uv * uSize);
    // two rounds of hashing so the stars never fall into rows
    vec3 h3 = hash33(vec3(px * 0.7131 + 0.5, uFace * 13.7 + uSeed.z * 17.0));
    h3 = hash33(h3 * 311.7 + px.yxy * 0.0137);
    float th = 0.986 - dens * 0.05;
    if (h3.x < th) return vec3(0.0);
    float b = pow((h3.x - th) / (1.0 - th), 3.0);
    return mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.8, 0.6), h3.y) * b * 0.45;
}

void main() {
    vec3 d = normalize(faceDir(vUv * 2.0 - 1.0));
    vec4 mw = milky(d);
    vec4 nb = nebulae(d);
    float tint = fbm4(d * 1.3 + uSeed * 5.0);
    vec3 col = mix(vec3(0.004, 0.006, 0.02), vec3(0.016, 0.004, 0.018), tint) * tint * 1.5;
    col += mw.rgb + galaxies(d) + starHaze(vUv, mw.a);
    col = col * nb.a + nb.rgb;
    gl_FragColor = vec4(sqrt(clamp(col * 0.5, 0.0, 1.0)), 1.0);    // stored with a curve so the dark stays smooth
}`;

    let ready = Promise.resolve(false);
    let canvas, gl, prog, U = {}, frameTex, noiseTex, ok = false, scale = 1;
    let skyProg = null, SU = {}, skyTex = null, skyFb = null, skySize = 0, skyOk = false;
    const sky = { face: 0, row: 0, done: true };
    let S = null;                       // the running show
    const cam = { pos: [0, 0, 0], yaw: 0, pitch: 0, yawV: 0, pitchV: 0, speed: 0, boost: 0 };
    const aim = { x: 0.5, y: 0.5, on: false };
    let drag = null;

    const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
    const mix = (a, b, k) => a + (b - a) * k;

    // compiled in the background during the loading bar (see screen.js for the same pattern)
    function compile(vs, fs) {
        const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
        const p = gl.createProgram();
        p._sh = [sh(gl.VERTEX_SHADER, vs), sh(gl.FRAGMENT_SHADER, fs)];
        p._sh.forEach(s => gl.attachShader(p, s));
        gl.bindAttribLocation(p, 0, 'aPos');
        gl.linkProgram(p);
        return p;
    }

    function tex(w, h, data, repeat) {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
        return t;
    }

    function init(c) {
        canvas = c;
        gl = c.getContext('webgl', { antialias: false }) || c.getContext('experimental-webgl');
        if (!gl) return false;
        prog = compile(VERT, FRAG);
        skyProg = compile(VERT, SKY);
        makeTextures();
        makeSky();
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        const ext = gl.getExtension('KHR_parallel_shader_compile');
        ready = new Promise(res => {
            const done = p => !ext || gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR);
            const poll = () => { if (done(prog) && done(skyProg)) res(); else setTimeout(poll, 25); };
            poll();
        }).then(() => {
            if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
                console.warn('Chaos Matters: space shader failed', gl.getProgramInfoLog(prog), prog._sh.map(s => gl.getShaderInfoLog(s)).join(' '));
                return false;
            }
            // if the sky painter won't build, the universe falls back to drawing its sky live
            if (!gl.getProgramParameter(skyProg, gl.LINK_STATUS)) {
                console.warn('Chaos Matters: sky shader failed', skyProg._sh.map(s => gl.getShaderInfoLog(s)).join(' '));
                skyOk = false;
            } else {
                ['uNoise', 'uSeed', 'uFace', 'uSize'].forEach(n => SU[n] = gl.getUniformLocation(skyProg, n));
            }
            gl.useProgram(prog);
            locate();
            // each sampler gets its own unit straight away (a 2D and a cube texture can't share one, even in the warm-up draw)
            gl.uniform1i(U.uNoise, 0); gl.uniform1i(U.uFrame, 1); gl.uniform1i(U.uSky, 2);
            gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_CUBE_MAP, skyTex);
            gl.activeTexture(gl.TEXTURE0);
            ok = true;
            return true;
        });
        wire();
        return true;
    }

    function locate() {
        ['uNoise', 'uFrame', 'uRes', 'uTime', 'uMode', 'uHole', 'uRs', 'uPull', 'uSwirl', 'uSwirlV', 'uDisk', 'uBall', 'uStrobe', 'uBang',
         'uCam', 'uRot', 'uSeed', 'uSpawn', 'uPl', 'uPq', 'uRing', 'uRingB', 'uMoon', 'uSun', 'uSunC', 'uRock', 'uAura', 'uVhs', 'uRoll', 'uStatic',
         'uSky', 'uSkyOn'].forEach(n => U[n] = gl.getUniformLocation(prog, n));
    }

    /* the sky's cube map: 1024 a side (512 on smaller devices), painted in slices so no frame stalls */
    function makeSky() {
        const max = gl.getParameter(gl.MAX_CUBE_MAP_TEXTURE_SIZE) || 512;
        const small = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 3;
        skySize = Math.min(max, small ? 512 : 1024);
        skyTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_CUBE_MAP, skyTex);
        for (let i = 0; i < 6; i++) gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, gl.RGBA, skySize, skySize, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        skyFb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, skyFb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X, skyTex, 0);
        skyOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // paint up to 'rows' rows of the sky, carrying on from where the last call stopped
    function bakeSky(rows) {
        if (!skyOk || sky.done || !SU.uFace) return;
        gl.bindFramebuffer(gl.FRAMEBUFFER, skyFb);
        gl.useProgram(skyProg);
        gl.viewport(0, 0, skySize, skySize);
        gl.enable(gl.SCISSOR_TEST);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, noiseTex);
        gl.uniform1i(SU.uNoise, 0);
        gl.uniform3f(SU.uSeed, S.seed[0], S.seed[1], S.seed[2]);
        gl.uniform1f(SU.uSize, skySize);
        while (rows > 0 && !sky.done) {
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + sky.face, skyTex, 0);
            const n = Math.min(rows, skySize - sky.row);
            gl.scissor(0, sky.row, skySize, n);
            gl.uniform1f(SU.uFace, sky.face);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            sky.row += n; rows -= n;
            if (sky.row >= skySize) { sky.row = 0; if (++sky.face >= 6) sky.done = true; }
        }
        gl.disable(gl.SCISSOR_TEST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    function makeTextures() {
        const nz = new Uint8Array(256 * 256 * 4), R = new Uint8Array(256 * 256);
        for (let i = 0; i < R.length; i++) R[i] = Math.random() * 256;
        for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
            const i = (y * 256 + x) * 4;
            nz[i] = R[y * 256 + x];
            nz[i + 1] = R[((y - 17) & 255) * 256 + ((x - 37) & 255)];
            nz[i + 3] = 255;
        }
        noiseTex = tex(256, 256, nz, true);
        frameTex = tex(1, 1, new Uint8Array([0, 0, 0, 255]), false);
    }

    /* draw one throwaway pixel so the driver has finished with the shader before the bang */
    function warm() {
        if (!ok) return;
        gl.useProgram(prog);
        gl.viewport(0, 0, 1, 1);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    }

    let quality = 1;
    function setQuality(q) { quality = q; if (S) resize(); }

    function resize() {
        if (!ok) return;
        // the black hole is cheap enough to draw sharp; the open universe costs more, so it gets a smaller budget.
        // Either way the page's frame-rate watch lowers 'quality' if a device can't keep up.
        const dpr = Math.min(devicePixelRatio || 1, 2);
        const base = S && S.mode === 1 ? 1.45e6 : 1.8e6;
        const budget = base * quality * quality, px = innerWidth * innerHeight * dpr * dpr;
        scale = px > budget ? dpr * Math.sqrt(budget / px) : dpr;
        const w = Math.round(innerWidth * scale), h = Math.round(innerHeight * scale);
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    }

    /* ---------- the show ---------- */
    // seconds from the click
    const K = { calm: 2.2, form: 2.2, grown: 4.4, travel: [3.4, 8.2], consumed: 9.4, ball: [9.6, 11.0], bang: 12.0, explore: 15.0 };

    function start(opts) {
        resize();
        S = { t: 0, opts, hole0: opts.hole, strobePh: 0, lastPulse: 0, mode: 0, consumed: false, banged: false,
              rewind: null, roll: 0, seed: [Math.random(), Math.random(), Math.random()], captured: false };
        cam.pos = [Math.random() * 400 - 200, Math.random() * 60 - 30, Math.random() * 400 - 200];
        S.spawn = cam.pos.slice();
        sky.face = 0; sky.row = 0; sky.done = !skyOk;     // a fresh sky for this visit's universe
        cam.yaw = Math.random() * Math.PI * 2; cam.pitch = 0; cam.yawV = cam.pitchV = 0; cam.boost = 0;
        aim.on = false;
    }

    function capture(source) {
        gl.bindTexture(gl.TEXTURE_2D, frameTex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        gl.bindTexture(gl.TEXTURE_2D, frameTex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }

    function holeUv(t) {
        const k = smooth(K.travel[0], K.travel[1], t);
        return [mix(S.hole0[0], 0.5, k), mix(S.hole0[1], 0.5, k)];
    }

    /* advance the show by dt; returns what the page around it needs to know */
    function step(dt) {
        if (!S) return null;
        S.t += dt;
        const t = S.t, o = S.opts;
        // paint the sky a slice at a time behind the black hole (done in about 80 frames); if a slow device
        // hasn't finished by the bang, the rest is painted right then
        if (!sky.done) bakeSky(S.t >= K.bang ? 1e9 : Math.ceil(skySize * 6 / 80));
        const out = { t, calm: smooth(0, K.calm, t), hole: holeUv(t), rs: 0, consumed: false, explore: false };

        if (!S.captured && t >= K.form) {
            S.captured = true;
            capture(typeof o.frameSource === 'function' ? o.frameSource() : o.frameSource);
            canvas.classList.add('on');
            o.onSwallow && o.onSwallow();
        }
        if (!S.captured) return out;

        const rs = 0.075 * smooth(K.form, K.grown, t);
        const pull = 3.1 * Math.pow(smooth(K.form + 0.25, K.consumed, t), 1.6);
        // starts at zero so the swallowed picture matches the page exactly, then winds up hard
        const sw = smooth(K.form, K.consumed, t);
        const swirl = 9.0 * Math.pow(sw, 1.45) + 1.2 * Math.max(0, t - K.consumed);
        S.swirlV = dt > 0 ? (swirl - (S.lastSwirl == null ? swirl : S.lastSwirl)) / dt : 0;
        S.lastSwirl = swirl;
        const disk = smooth(K.form + 0.6, K.form + 3.5, t);
        const ball = smooth(K.ball[0], K.ball[1], t);
        // the seed beats faster and faster until it can't hold
        let strobe = 0;
        if (t > K.ball[0] && t < K.bang) {
            const k = smooth(K.ball[0], K.bang, t);
            S.strobePh += dt * (1.2 + 24 * k * k);
            strobe = Math.pow(0.5 + 0.5 * Math.cos(S.strobePh * Math.PI * 2), 6);
            if (Math.floor(S.strobePh) !== S.lastPulse) { S.lastPulse = Math.floor(S.strobePh); o.onPulse && o.onPulse(k); }
        }
        if (!S.consumed && t >= K.consumed) { S.consumed = true; o.onConsumed && o.onConsumed(); }
        if (!S.banged && t >= K.bang) { S.banged = true; S.mode = 1; resize(); o.onBang && o.onBang(); }
        out.rs = rs; out.consumed = S.consumed; out.explore = t >= K.explore;
        const bang = t - K.bang;

        // drifting: forward always, steered gently toward wherever the pointer rests
        if (S.mode === 1) {
            const warp = Math.exp(-Math.max(bang, 0) * 1.1);
            if (aim.on && !drag) {
                const ax = (aim.x - 0.5) * 2, ay = (aim.y - 0.5) * 2;
                const dz = v => Math.sign(v) * Math.max(0, Math.abs(v) - 0.12);   // a calm centre
                cam.yawV += (dz(ax) * 0.32 - cam.yawV) * Math.min(1, dt * 1.5);
                cam.pitchV += (dz(ay) * 0.22 - cam.pitchV) * Math.min(1, dt * 1.5);
            } else if (!drag) {
                cam.yawV *= 1 - Math.min(1, dt * 0.8);
                cam.pitchV *= 1 - Math.min(1, dt * 0.8);
            }
            cam.yaw += cam.yawV * dt;
            cam.pitch = Math.max(-1.2, Math.min(1.2, cam.pitch + cam.pitchV * dt));
            cam.boost *= 1 - Math.min(1, dt * 0.7);
            const speed = 1.4 + cam.boost + 70 * warp;
            const f = forward();
            for (let i = 0; i < 3; i++) cam.pos[i] += f[i] * speed * dt;
        }

        // rewind: the tape drags, rolls and drops, then the signal goes
        let vhs = 0, stat = 0;
        if (S.rewind != null) {
            const r = t - S.rewind;
            vhs = smooth(0, 0.25, r);
            S.roll += dt * (0.35 + 7 * Math.pow(smooth(0.5, 1.5, r), 2));
            stat = smooth(1.35, 1.75, r);
            out.rew = r;
            if (r >= 1.85 && !S.returned) {
                S.returned = true;
                o.onReturn && o.onReturn();      // this stops the show
                return out;
            }
        }

        render({ t, rs, pull, swirl, swirlV: S.swirlV || 0, disk, ball, strobe, bang: S.mode === 1 ? bang : -1, vhs, roll: S.roll, stat });
        return out;
    }

    /* The universe is laid out in 46-unit cells; each cell may hold a planet (with a ring
       and a moon) or a sun. Every frame we list the ones around the camera for the shader. */
    function h3(x, y, z, k) {
        const f = v => { const s = Math.sin(v) * 43758.5453; return s - Math.floor(s); };
        const a = x * 127.1 + y * 311.7 + z * 74.7 + k * 19.19 + S.seed[0] * 1000;
        return [f(a), f(a + 51.3 + S.seed[1] * 400), f(a + 97.1 + S.seed[2] * 700)];
    }
    const bodies = {
        pl: new Float32Array(24), pq: new Float32Array(24), ring: new Float32Array(24), ringB: new Float32Array(24),
        moon: new Float32Array(24), sun: new Float32Array(8), sunC: new Float32Array(8), rock: new Float32Array(32)
    };
    function listBodies(t) {
        const C = 46, cx = Math.floor(cam.pos[0] / C), cy = Math.floor(cam.pos[1] / C), cz = Math.floor(cam.pos[2] / C);
        const planets = [], suns = [];
        for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) {
            const ix = cx + x, iy = cy + y, iz = cz + z;
            const h = h3(ix, iy, iz, 0);
            if (h[0] >= 0.3 && h[0] <= 0.95) continue;
            const o = h3(ix, iy, iz, 1);
            const c = [(ix + 0.25 + 0.5 * o[0]) * C, (iy + 0.25 + 0.5 * o[1]) * C, (iz + 0.25 + 0.5 * o[2]) * C];
            if (Math.hypot(c[0] - S.spawn[0], c[1] - S.spawn[1], c[2] - S.spawn[2]) < 70) continue;
            const d = Math.hypot(c[0] - cam.pos[0], c[1] - cam.pos[1], c[2] - cam.pos[2]);
            if (h[0] < 0.3) planets.push({ c, h, d, id: [ix, iy, iz] });
            else suns.push({ c, h, d });
        }
        planets.sort((a, b) => a.d - b.d);
        suns.sort((a, b) => a.d - b.d);
        const B = bodies;
        B.pl.fill(0); B.moon.fill(0); B.ring.fill(0); B.sun.fill(0);
        planets.slice(0, 6).forEach((p, i) => {
            const [hx, hy, hz] = p.h, R = 2.5 + 7.5 * hy * hy;
            const kind = h3(...p.id, 2)[0], hr = h3(...p.id, 3);
            B.pl.set([...p.c, R], i * 4);
            B.pq.set([hx, hy, hz, kind], i * 4);
            if (kind < 0.45 && hr[0] > 0.4) {
                const n = [hr[0] - 0.5, hr[1] - 0.5 + 1.2, hr[2] - 0.5], l = Math.hypot(...n);
                B.ring.set([n[0] / l, n[1] / l, n[2] / l, 1], i * 4);
                B.ringB.set([hr[1], hr[2], 0, 0], i * 4);
            }
            if (hz > 0.4) {
                const ang = t * 0.05 * (0.6 + hy) + hx * 40;
                B.moon.set([p.c[0] + Math.cos(ang) * R * 2.6, p.c[1] + Math.sin(ang) * R * 0.65, p.c[2] + Math.sin(ang) * R * 2.6, R * 0.22], i * 4);
            }
        });
        suns.slice(0, 2).forEach((s, i) => { B.sun.set([...s.c, 3 + 3 * s.h[1]], i * 4); B.sunC.set([s.h[2], 0, 0, 0], i * 4); });
        // asteroid belts: some regions of space are full of rock
        B.rock.fill(0);
        const SR = 7, sx = Math.floor(cam.pos[0] / SR), sy = Math.floor(cam.pos[1] / SR), sz = Math.floor(cam.pos[2] / SR);
        const belt = h3(Math.floor(sx / 12), Math.floor(sy / 12), Math.floor(sz / 12), 7)[0] > 0.55;
        if (belt) {
            const rocks = [];
            for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) {
                const h = h3(sx + x, sy + y, sz + z, 9);
                if (h[2] < 0.6) continue;
                const p = [(sx + x + 0.2 + 0.6 * h[0]) * SR, (sy + y + 0.2 + 0.6 * h[1]) * SR + 1.5, (sz + z + 0.2 + 0.6 * h[2]) * SR];
                rocks.push({ p, r: 0.15 + 0.6 * h[0] * h[0], d: Math.hypot(p[0] - cam.pos[0], p[1] - cam.pos[1], p[2] - cam.pos[2]) });
            }
            rocks.sort((a, b) => a.d - b.d).slice(0, 8).forEach((k, n) => B.rock.set([...k.p, k.r], n * 4));
        }
    }

    function forward() {
        const cp = Math.cos(cam.pitch);
        return [Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), Math.cos(cam.yaw) * cp];
    }

    function render(u) {
        if (!ok) return;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(prog);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, noiseTex);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, frameTex);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_CUBE_MAP, skyTex);
        gl.uniform1i(U.uNoise, 0);
        gl.uniform1i(U.uFrame, 1);
        gl.uniform1i(U.uSky, 2);
        gl.uniform1f(U.uSkyOn, skyOk && sky.done ? 1 : 0);
        gl.uniform2f(U.uRes, canvas.width, canvas.height);
        gl.uniform1f(U.uTime, u.t);
        gl.uniform1f(U.uMode, S.mode);
        const h = holeUv(u.t);
        gl.uniform2f(U.uHole, h[0], h[1]);
        gl.uniform1f(U.uRs, u.rs);
        gl.uniform1f(U.uPull, u.pull);
        gl.uniform1f(U.uSwirl, u.swirl);
        gl.uniform1f(U.uSwirlV, u.swirlV || 0);
        gl.uniform1f(U.uDisk, u.disk);
        gl.uniform1f(U.uBall, u.ball);
        gl.uniform1f(U.uStrobe, u.strobe);
        gl.uniform1f(U.uBang, u.bang);
        gl.uniform3f(U.uCam, cam.pos[0], cam.pos[1], cam.pos[2]);
        const f = forward();
        const right = [Math.cos(cam.yaw), 0, -Math.sin(cam.yaw)];
        const up = [f[1] * right[2] - f[2] * right[1], f[2] * right[0] - f[0] * right[2], f[0] * right[1] - f[1] * right[0]];
        gl.uniformMatrix3fv(U.uRot, false, [right[0], right[1], right[2], up[0], up[1], up[2], f[0], f[1], f[2]]);
        gl.uniform3f(U.uSeed, S.seed[0], S.seed[1], S.seed[2]);
        gl.uniform3f(U.uSpawn, S.spawn[0], S.spawn[1], S.spawn[2]);
        if (S.mode === 1) {
            listBodies(u.t);
            const B = bodies;
            gl.uniform4fv(U.uPl, B.pl); gl.uniform4fv(U.uPq, B.pq); gl.uniform4fv(U.uRing, B.ring); gl.uniform4fv(U.uRingB, B.ringB);
            gl.uniform4fv(U.uMoon, B.moon); gl.uniform4fv(U.uSun, B.sun); gl.uniform4fv(U.uSunC, B.sunC); gl.uniform4fv(U.uRock, B.rock);
        }
        const auraOn = S.mode === 1 ? smooth(1.5, 3.5, u.bang) : 0;
        gl.uniform3f(U.uAura, aim.x, aim.y, aim.on ? auraOn : 0);
        gl.uniform1f(U.uVhs, u.vhs);
        gl.uniform1f(U.uRoll, u.roll);
        gl.uniform1f(U.uStatic, u.stat);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    function rewind() {
        if (S && S.rewind == null) S.rewind = S.t;
    }

    function stop() {
        S = null;
        canvas.classList.remove('on');
    }

    /* pointer: the mouse steers by resting; a finger swipes to look and fly */
    function wire() {
        addEventListener('pointermove', e => {
            aim.x = e.clientX / innerWidth; aim.y = 1 - e.clientY / innerHeight; aim.on = true;
            if (drag && S && S.mode === 1) {
                const dx = e.clientX - drag.x, dy = e.clientY - drag.y, now = performance.now();
                const dtm = Math.max(16, now - drag.at) / 1000;
                cam.yaw -= dx * 0.004;
                cam.pitch = Math.max(-1.2, Math.min(1.2, cam.pitch + dy * 0.003));
                cam.boost = Math.min(14, cam.boost + Math.hypot(dx, dy) / dtm * 0.004);   // a quick swipe flies you forward
                drag.x = e.clientX; drag.y = e.clientY; drag.at = now;
            }
        });
        addEventListener('pointerdown', e => {
            if (!S || S.mode !== 1 || e.pointerType === 'mouse' || e.target.closest('button')) return;
            drag = { x: e.clientX, y: e.clientY, at: performance.now() };
            cam.yawV = cam.pitchV = 0;
        });
        const end = () => { drag = null; };
        addEventListener('pointerup', end);
        addEventListener('pointercancel', end);
        addEventListener('pointerleave', () => { aim.on = false; });
        addEventListener('resize', () => { if (S) resize(); });
    }

    if (/[?&]debug/.test(location.search)) window.SpaceDebug = { cam, bodies, aim, get S() { return S; } };   // for testing only
    return { init, warm, setQuality, get ready() { return ready; }, start, step, rewind, stop, capture, K, get active() { return !!S; }, get ok() { return ok; } };
})();
