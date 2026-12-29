/* ==========================================================
   Chaos Matters — SPACE
   A black hole forms on the button, drinks the whole page,
   collapses to a strobing seed and bursts into our own
   universe: the Sun, the planets where they really are today
   with their moons and rings, the asteroid and Kuiper belts,
   the real night sky, Alpha Centauri, the Orion Nebula, the
   Milky Way seen from outside, and Andromeda. Drift, or jump
   anywhere from the Destinations menu.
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
uniform vec3  uCam;           // the camera's world position, wrapped (only for the drifting dust)
uniform mat3  uRot;
uniform vec3  uSeed;
// the Solar System and beyond. Positions arrive relative to the camera, worked out by the page in double
// precision, so worlds stay sharp whether they're 10 units away or 900,000.
uniform vec4  uB[24];         // body: centre, radius (0 = none)
uniform vec4  uBi[24];        // body: kind, axial tilt, spin angle, rings (1 Saturn, 2 Uranus) or star colour
uniform vec4  uRock[8];       // asteroids and icy bodies near the camera: centre, radius
uniform vec3  uSunP;          // the Sun, relative to the camera
uniform vec4  uFlare;         // the Sun on screen (xy) and how much of its glare reaches the lens (z)
uniform vec4  uNeb;           // the Orion Nebula: centre, radius
uniform float uNebK;          // how strongly it shows
uniform vec4  uGal[2];        // galaxies: the Milky Way seen from outside, Andromeda: centre, radius
uniform vec4  uGalN[2];       // their disc normals (xyz) and how strongly they show (w)
uniform float uSkyFade;       // the Milky Way's band across the sky fades once you leave the galaxy
uniform float uWarp;          // a jump in progress: stars streak past
uniform float uMaps;          // 1 once the planet maps have loaded
uniform sampler2D uAtlas;     // planet maps, full size (Moon, Mars, Jupiter, Saturn, Mercury, Venus, Uranus, Neptune)
uniform sampler2D uAtlasS;    // the same at a quarter size, plus Earth, for worlds seen smaller
uniform sampler2D uEarth;     // Earth by day
uniform sampler2D uEarthX;    // Earth: clouds, city lights, oceans
uniform sampler2D uRingT;     // Saturn's rings: colour and density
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

/* ---------------- the universe: our Solar System, and what lies beyond it ---------------- */
vec3 nebulaColor(float k, float w) {
    vec3 teal = vec3(0.05, 0.42, 0.55), violet = vec3(0.32, 0.16, 0.8), magenta = vec3(0.78, 0.14, 0.46), amber = vec3(1.0, 0.56, 0.2);
    vec3 c = mix(teal, violet, smoothstep(0.0, 0.35, k));
    c = mix(c, magenta, smoothstep(0.35, 0.65, k));
    return mix(c, amber, smoothstep(0.68, 0.95, k) * (0.4 + 0.6 * w));
}

// a ray from the camera (at the origin) against a sphere; measured from the side, so it stays exact far away
float sphereT(vec3 oc, vec3 rd, float r) {
    float tc = dot(oc, rd);
    vec3 pp = oc - rd * tc;
    float h = r * r - dot(pp, pp);
    if (h < 0.0) return -1.0;
    return tc - sqrt(h);
}
// the same from any point (for shadows)
float sphereFrom(vec3 ro, vec3 rd, vec3 c, float r) { return sphereT(c - ro, rd, r); }

vec3 starField(vec3 rd) {
    vec3 col = vec3(0.0);
    for (int i = 0; i < 3; i++) {
        float sc = 160.0 + float(i) * 230.0;
        vec3 q = rd * sc + uSeed * 31.0;
        vec3 id = floor(q), f = fract(q) - 0.5;
        vec3 h = hash33(id);
        vec3 o = (h - 0.5) * 0.7;
        float d = length(f - o);
        float on = step(0.86 - float(i) * 0.04, h.x);
        float tw = 0.82 + 0.18 * sin(uTime * (1.0 + h.z * 3.0) + h.y * 40.0);
        vec3 c = mix(vec3(0.65, 0.78, 1.0), vec3(1.0, 0.82, 0.6), h.y);
        float k0 = 260.0 + float(i) * 200.0;
        float px = sc / (1.25 * uRes.y);
        float k = min(k0, 1.0 / max(px * px * 0.8, 1e-6));
        col += c * on * tw * (exp(-d * d * k) * (3.0 - float(i) * 0.7) * pow(k / k0, 1.25) + exp(-d * d * 40.0) * 0.08);
    }
    return col;
}

// fallbacks for the sky if this device couldn't paint the cube map
vec3 milkyWay(vec3 rd) {
    vec3 n = normalize(vec3(0.25, 1.0, 0.35) + (uSeed - 0.5) * 0.6);
    float b = dot(rd, n);
    float lane = exp(-b * b * 14.0);
    if (lane < 0.02) return vec3(0.0);
    float f = fbm3(rd * 3.0 + uSeed * 9.0), g = fbm2o(rd * 9.0 + 4.0);
    return mix(vec3(0.25, 0.22, 0.45), vec3(0.75, 0.5, 0.35), f) * lane * (0.12 + 0.25 * g);
}
vec3 skyAt(vec3 rd) {
    if (uSkyOn > 0.5) { vec3 s = textureCube(uSky, rd).rgb; return s * s * 2.0; }
    return milkyWay(rd);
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

/* ----- the worlds ----- */
// kinds: 0 Sun, 1 Mercury, 2 Venus, 3 Earth, 4 Moon, 5 Mars, 6 Jupiter, 7 Saturn, 8 Uranus, 9 Neptune, 10 Pluto,
//        11 Io, 12 Europa, 13 Ganymede, 14 Callisto, 15 Titan, 16 Triton, 17 Charon, 18 Ceres, 19 another star
bool isK(float k, float n) { return abs(k - n) < 0.5; }

// each world's overall colour, for when it's only a point of light
vec3 avgCol(float k) {
    if (k < 0.5) return vec3(1.0, 0.86, 0.62);
    if (k < 1.5) return vec3(0.6, 0.57, 0.54);
    if (k < 2.5) return vec3(0.95, 0.85, 0.62);
    if (k < 3.5) return vec3(0.45, 0.58, 0.8);
    if (k < 4.5) return vec3(0.65, 0.64, 0.62);
    if (k < 5.5) return vec3(0.85, 0.5, 0.3);
    if (k < 6.5) return vec3(0.85, 0.76, 0.62);
    if (k < 7.5) return vec3(0.9, 0.82, 0.62);
    if (k < 8.5) return vec3(0.62, 0.86, 0.9);
    if (k < 9.5) return vec3(0.35, 0.5, 0.9);
    if (k < 10.5) return vec3(0.85, 0.75, 0.62);
    if (k < 11.5) return vec3(0.92, 0.82, 0.45);
    if (k < 12.5) return vec3(0.88, 0.83, 0.74);
    if (k < 13.5) return vec3(0.62, 0.58, 0.52);
    if (k < 14.5) return vec3(0.45, 0.4, 0.36);
    if (k < 15.5) return vec3(0.88, 0.62, 0.3);
    if (k < 16.5) return vec3(0.88, 0.8, 0.76);
    return vec3(0.55, 0.53, 0.52);
}
// the colour of a star from its temperature (0 = red dwarf, 1 = blue-white)
vec3 starCol(float k) { return mix(mix(vec3(1.0, 0.42, 0.2), vec3(1.0, 0.86, 0.62), smoothstep(0.0, 0.55, k)), vec3(0.75, 0.85, 1.0), smoothstep(0.55, 1.0, k)); }
// the thin air around a world: its colour, and how thick (0 = none)
vec4 atmos(float k) {
    if (isK(k, 2.0)) return vec4(1.0, 0.85, 0.55, 1.0);
    if (isK(k, 3.0)) return vec4(0.35, 0.62, 1.0, 1.0);
    if (isK(k, 5.0)) return vec4(1.0, 0.62, 0.42, 0.45);
    if (isK(k, 6.0)) return vec4(0.9, 0.82, 0.7, 0.5);
    if (isK(k, 7.0)) return vec4(0.95, 0.88, 0.65, 0.5);
    if (isK(k, 8.0)) return vec4(0.55, 0.9, 0.95, 0.8);
    if (isK(k, 9.0)) return vec4(0.35, 0.55, 1.0, 0.8);
    if (isK(k, 15.0)) return vec4(1.0, 0.65, 0.3, 1.2);
    if (isK(k, 10.0)) return vec4(0.6, 0.75, 1.0, 0.25);
    return vec4(0.0);
}

// turn a direction on the globe into the world's own frame: tipped by its axial tilt, then turned by its spin
vec3 bodyFrame(vec3 N, float tilt, float spin) {
    float ct = cos(tilt), st = sin(tilt);
    vec3 P = vec3(N.x, N.y * ct + N.z * st, -N.y * st + N.z * ct);
    float cs = cos(spin), ss = sin(spin);
    return vec3(cs * P.x - ss * P.z, P.y, ss * P.x + cs * P.z);
}
// longitude and latitude as map coordinates (north at the top of the map)
vec2 lonLat(vec3 P) { return vec2(atan(P.z, P.x) * 0.1591549 + 0.5, 0.5 - asin(clamp(P.y, -1.0, 1.0)) * 0.3183099); }

// a map from the atlas: the small copy for worlds seen small, blending to the full one up close
vec3 mapAt(float slot, vec2 uv, float pr) {
    uv = clamp(uv, vec2(0.0008, 0.003), vec2(0.9992, 0.997));
    vec2 cell = vec2(mod(slot, 2.0), floor(slot * 0.5 + 0.01));
    vec3 s = texture2D(uAtlasS, (cell + uv) * vec2(0.5, 0.2)).rgb;
    if (pr < 140.0) return s;
    return mix(s, texture2D(uAtlas, (cell + uv) * vec2(0.5, 0.25)).rgb, smoothstep(140.0, 210.0, pr));
}
vec3 earthDay(vec2 uv, float pr) {
    uv = clamp(uv, vec2(0.0008, 0.003), vec2(0.9992, 0.997));
    vec3 s = texture2D(uAtlasS, (vec2(0.0, 4.0) + uv) * vec2(0.5, 0.2)).rgb;
    if (pr < 140.0) return s;
    return mix(s, texture2D(uEarth, uv).rgb, smoothstep(140.0, 210.0, pr));
}
vec3 earthX(vec2 uv, float pr) {
    uv = vec2(fract(uv.x), clamp(uv.y, 0.003, 0.997));
    uv.x = clamp(uv.x, 0.0008, 0.9992);
    vec3 s = texture2D(uAtlasS, (vec2(1.0, 4.0) + uv) * vec2(0.5, 0.2)).rgb;
    if (pr < 140.0) return s;
    return mix(s, texture2D(uEarthX, uv).rgb, smoothstep(140.0, 210.0, pr));
}

#ifdef HD
uniform sampler2D uHD;        // a sharp 4K map for whichever world you're closest to
uniform sampler2D uHDX;       // for Earth: its 4K clouds, city lights and oceans
uniform float uHDK;           // which world the sharp maps belong to (-1 = none yet)
// the right size of the sharp map for how big the world looks: crisp up close, steady (no shimmer) further out
vec3 hdAt(sampler2D s, vec2 uv, float pr) {
    float lod = max(0.0, log2(1024.0 / max(pr, 1.0)));
    return texture2DLodEXT(s, vec2(fract(uv.x), clamp(uv.y, 0.0005, 0.9995)), lod).rgb;
}
#endif
vec3 sharpen(float k, vec2 uv, float pr, vec3 lo) {
#ifdef HD
    if (abs(k - uHDK) < 0.5 && pr > 90.0) return mix(lo, hdAt(uHD, uv, pr), smoothstep(90.0, 150.0, pr));
#endif
    return lo;
}
vec3 sharpenX(vec2 uv, float pr, vec3 lo) {
#ifdef HD
    if (abs(3.0 - uHDK) < 0.5 && pr > 90.0) return mix(lo, hdAt(uHDX, uv, pr), smoothstep(90.0, 150.0, pr));
#endif
    return lo;
}

// Pluto's great heart-shaped glacier (a standard heart outline: < 0 inside)
float heartSD(vec2 p) {
    p.x = abs(p.x);
    if (p.y + p.x > 1.0) return length(p - vec2(0.25, 0.75)) - 0.35355;
    vec2 a = p - vec2(0.0, 1.0), b = p - 0.5 * max(p.x + p.y, 0.0);
    return sqrt(min(dot(a, a), dot(b, b))) * sign(p.x - p.y);
}
// cell spots (volcanoes, bright patches)
float spots(vec3 p, float keep) {
    vec3 b = floor(p - 0.5);
    float k = 0.0;
    for (int x = 0; x <= 1; x++)
    for (int y = 0; y <= 1; y++)
    for (int z = 0; z <= 1; z++) {
        vec3 id = b + vec3(float(x), float(y), float(z));
        vec3 h = hash33(id + 41.0);
        if (h.z > keep) continue;
        float d = length(p - (id + 0.2 + 0.6 * h)) / (0.12 + 0.2 * h.x);
        k = max(k, smoothstep(1.0, 0.0, d));
    }
    return k;
}

float gSea, gCloud, gNight;     // what the surface found, for the lighting
vec3 surface(float k, vec3 P, float pr) {
    gSea = 0.0; gCloud = 0.0; gNight = 0.0;
    vec2 uv = lonLat(P);
    if (uMaps > 0.5) {
        if (isK(k, 3.0)) {
            vec3 x = sharpenX(uv, pr, earthX(uv, pr));
            gSea = x.b; gNight = x.g;
            vec2 cuv = uv + vec2(uTime * 0.0012, 0.0);                  // the clouds drift a little faster than the ground
            gCloud = sharpenX(cuv, pr, earthX(cuv, pr)).r;
            // up close, the cloud edges break into finer wisps than the map holds
            float wk = smoothstep(350.0, 1100.0, pr);
            if (wk > 0.0) gCloud = clamp(gCloud + (fbm2o(rotY(P, uTime * 0.0012 * 6.2832) * 260.0) - 0.5) * 0.9 * gCloud * (1.0 - gCloud) * 4.0 * wk, 0.0, 1.0);
            return sharpen(3.0, uv, pr, earthDay(uv, pr));
        }
        if (isK(k, 4.0)) return sharpen(k, uv, pr, mapAt(0.0, uv, pr));
        if (isK(k, 5.0)) return sharpen(k, uv, pr, mapAt(1.0, uv, pr));
        if (isK(k, 6.0)) return sharpen(k, uv, pr, mapAt(2.0, uv, pr));
        if (isK(k, 7.0)) return sharpen(k, uv, pr, mapAt(3.0, uv, pr));
        if (isK(k, 1.0)) return sharpen(k, uv, pr, mapAt(4.0, uv, pr));
        if (isK(k, 2.0)) { vec2 vuv = uv + vec2(uTime * 0.0006, 0.0); return sharpen(k, vuv, pr, mapAt(5.0, vuv, pr)); }
        if (isK(k, 8.0)) return mapAt(6.0, uv, pr);
        if (isK(k, 9.0)) return mapAt(7.0, uv, pr);
    }
    float n = fbm3(P * 3.0 + k * 7.0);
    if (isK(k, 10.0)) {                                   // Pluto: tan and rust, a dark equatorial belt, and the heart
        vec3 c = mix(vec3(0.78, 0.62, 0.46), vec3(0.9, 0.8, 0.68), n);
        float belt = smoothstep(0.08, 0.0, abs(uv.y - 0.56)) * smoothstep(0.05, 0.15, uv.x) * smoothstep(0.4, 0.3, uv.x);
        c = mix(c, vec3(0.32, 0.18, 0.12), belt * (0.6 + 0.4 * n));
        float h = heartSD(vec2((uv.x - 0.5) / 0.13, (0.56 - uv.y) / 0.26));
        c = mix(c, vec3(0.97, 0.94, 0.9) * (0.9 + 0.12 * fbm3(P * 14.0)), smoothstep(0.05, -0.05, h + (n - 0.5) * 0.15));
        return c * (1.0 + craters(P * 7.0) * 0.08 * smoothstep(-0.02, 0.1, h));
    }
    if (isK(k, 11.0)) {                                   // Io: sulphur yellows, with volcanoes ringed in red
        vec3 c = mix(vec3(0.95, 0.88, 0.5), vec3(0.85, 0.6, 0.3), n);
        float v = spots(P * 5.0, 0.4);
        c = mix(c, vec3(0.7, 0.25, 0.1), smoothstep(0.2, 0.6, v));
        return mix(c, vec3(0.12, 0.08, 0.06), smoothstep(0.7, 0.9, v));
    }
    if (isK(k, 12.0)) {                                   // Europa: clean ice scored with long brown cracks
        vec3 c = mix(vec3(0.86, 0.82, 0.74), vec3(0.95, 0.93, 0.88), n);
        float l1 = 1.0 - abs(noise3(P * vec3(5.0, 9.0, 5.0)) * 2.0 - 1.0), l2 = 1.0 - abs(noise3(P * 13.0 + 3.0) * 2.0 - 1.0);
        return mix(c, vec3(0.6, 0.38, 0.22), max(smoothstep(0.94, 0.99, l1), smoothstep(0.95, 0.995, l2) * 0.7));
    }
    if (isK(k, 13.0)) {                                   // Ganymede: dark old ground and bright grooved terrain
        vec3 c = mix(vec3(0.38, 0.34, 0.3), vec3(0.72, 0.68, 0.62), smoothstep(0.45, 0.58, fbm3(P * 2.0 + 5.0)));
        c *= 0.9 + 0.2 * sin(dot(P, vec3(30.0, 12.0, 20.0)) + n * 6.0);
        return c * (1.0 + craters(P * 6.0) * 0.4);
    }
    if (isK(k, 14.0)) {                                   // Callisto: dark, and battered by bright craters
        vec3 c = mix(vec3(0.3, 0.26, 0.22), vec3(0.42, 0.37, 0.32), n);
        return c * (1.0 + max(craters(P * 9.0), 0.0) * 1.6 + craters(P * 4.0) * 0.4);
    }
    if (isK(k, 15.0)) {                                   // Titan: a world hidden in orange haze
        return mix(vec3(0.82, 0.55, 0.26), vec3(0.92, 0.68, 0.36), smoothstep(0.3, 0.7, n) * 0.5 + 0.25 * sin(P.y * 6.0));
    }
    if (isK(k, 16.0)) {                                   // Triton: pinkish ice, a bright polar cap, cantaloupe terrain
        vec3 c = mix(vec3(0.82, 0.72, 0.7), vec3(0.92, 0.86, 0.82), n);
        c *= 0.9 + 0.15 * spots(P * 9.0, 0.8);
        return mix(c, vec3(0.97, 0.92, 0.88), smoothstep(-0.2, -0.4, P.y));
    }
    if (isK(k, 17.0)) {                                   // Charon: grey, with a rust-red north pole
        vec3 c = mix(vec3(0.5, 0.49, 0.48), vec3(0.65, 0.63, 0.6), n);
        c = mix(c, vec3(0.45, 0.25, 0.18), smoothstep(0.75, 0.9, P.y + (n - 0.5) * 0.2));
        return c * (1.0 + craters(P * 6.0) * 0.4);
    }
    if (isK(k, 18.0)) {                                   // Ceres: dark rock, craters, and bright salt spots
        vec3 c = vec3(0.38, 0.37, 0.36) * (0.85 + 0.3 * n);
        c *= 1.0 + craters(P * 6.0) * 0.5;
        return mix(c, vec3(0.95), smoothstep(0.8, 0.95, spots(P * 8.0, 0.08)));
    }
    return avgCol(k) * (0.85 + 0.3 * n);                   // before the maps arrive
}

/* ----- far beyond: the Orion Nebula and the galaxies ----- */
vec4 orion(vec3 rd, float tMax) {
    vec3 oc = uNeb.xyz; float R = uNeb.w;
    float tc = dot(oc, rd);
    vec3 pp = oc - rd * tc;
    float d2 = dot(pp, pp);
    if (d2 > R * R) return vec4(0.0, 0.0, 0.0, 1.0);
    float h = sqrt(R * R - d2), t0 = max(tc - h, 0.0), t1 = min(tc + h, tMax);
    if (t1 <= t0) return vec4(0.0, 0.0, 0.0, 1.0);
    vec3 acc = vec3(0.0); float T = 1.0;
    float dt = (t1 - t0) / 22.0, t = t0 + dt * (0.35 + 0.3 * hash(gl_FragCoord.xy));
    for (int i = 0; i < 22; i++) {
        vec3 q = (rd * t - oc) / R;                         // inside the nebula, -1..1
        float r = length(q);
        float n = fbm3(q * 2.6 + 3.0);
        float d = smoothstep(0.42, 0.78, n + (0.55 - r) * 0.7);
        if (d > 0.001) {
            float w = fbm2o(q * 7.0 + 11.0);
            float dust = smoothstep(0.86, 0.98, 1.0 - abs(noise3(q * 3.5 + 5.0) * 2.0 - 1.0)) * smoothstep(0.15, 0.5, r) * 0.6;
            vec3 c = mix(vec3(0.3, 0.85, 0.9), vec3(1.0, 0.25, 0.35), smoothstep(0.2, 0.7, r + (w - 0.5) * 0.4));
            c = mix(c, vec3(1.0, 0.6, 0.3), smoothstep(0.62, 0.8, w) * 0.5);
            c += vec3(0.9, 0.95, 1.0) * exp(-r * r * 30.0) * 1.5;      // lit from within by the young stars at its heart
            float dens = d * (0.35 + 0.9 * w) * dt / R * 2.2;
            acc += T * c * dens * (1.0 - dust * 0.9) * (0.6 + 1.4 * w * w);
            T *= 1.0 - clamp(dens * (0.2 + dust * 2.0), 0.0, 1.0);
        }
        t += dt;
    }
    // the Trapezium: four hot young stars at its heart, lighting the whole cloud
    for (int k = 0; k < 4; k++) {
        vec3 sp = oc + (hash33(vec3(float(k), 3.0, 7.0)) - 0.5) * R * 0.06;
        float ts = dot(sp, rd);
        if (ts > 0.0 && ts < tMax) {
            float a = length(sp - rd * ts) / ts;
            acc += vec3(0.85, 0.92, 1.0) * (exp(-sq(a / (R * 0.004 / ts + 0.0012))) * 2.5 + exp(-a / (R * 0.03 / ts)) * 0.15);
        }
    }
    return vec4(acc * uNebK, mix(1.0, T, uNebK));
}

// a spiral galaxy seen from anywhere: a glowing bulge (barred, for the Milky Way), irregular arms with fainter spurs,
// clumpy star clouds, dark dust lanes and pink knots where stars are being born
vec3 galaxy(vec3 rd, vec4 G, vec4 Gn, float bar, float tMax) {
    if (Gn.w <= 0.0) return vec3(0.0);
    vec3 n = Gn.xyz, col = vec3(0.0);
    vec3 e1 = normalize(cross(n, vec3(0.31, 0.87, 0.38))), e2 = cross(n, e1);
    float tc = dot(G.xyz, rd);
    if (tc > 0.0 && tc < tMax) {
        vec3 d = (rd * tc - G.xyz) / G.w;
        float dz = dot(d, n);
        vec3 dp = d - n * dz;
        float rb = length(vec3(dot(dp, e1), dot(dp, e2) * (1.0 + bar * 1.8), dz * 2.4));
        col += vec3(1.0, 0.84, 0.58) * (exp(-sq(rb / 0.065)) * 1.3 + exp(-rb / 0.09) * 0.3);
    }
    float dn = dot(rd, n);
    float tp = dot(G.xyz, n) / (abs(dn) > 1e-4 ? dn : 1e-4);
    if (tp > 0.0 && tp < tMax) {
        vec3 X = (rd * tp - G.xyz) / G.w;
        float r = length(X);
        if (r < 1.3) {
            vec2 q = vec2(dot(X, e1), dot(X, e2));
            float th = atan(q.y, q.x);
            float warp = (fbm3(vec3(q * 3.0, 7.0)) - 0.5) * 1.7;
            float lr = log(r + 0.03);
            float ph2 = 2.0 * th - lr * 4.2 + warp;
            float ph4 = 4.0 * th - lr * 4.4 + warp * 1.4 + 1.0;
            float a2 = pow(0.5 + 0.5 * cos(ph2), 2.5), a4 = pow(0.5 + 0.5 * cos(ph4), 4.0);
            float clump = fbm3(vec3(q * 14.0, 2.0));
            float fine = noise3(vec3(q * 70.0, 5.0));
            float arm = (a2 + a4 * 0.45) * (0.4 + clump * 1.0);
            float disk = exp(-r * 3.0) * (0.3 + 1.15 * arm * smoothstep(0.05, 0.3, r)) * (1.0 - smoothstep(0.85, 1.3, r)) * (0.8 + 0.4 * fine);
            float lane = smoothstep(0.55, 1.0, 1.0 - abs(fbm2o(vec3(q * 6.0, 3.0)) * 2.0 - 1.0)) * pow(0.5 + 0.5 * cos(ph2 + 0.5), 3.0) * smoothstep(0.06, 0.3, r) * 0.7;
            // star-forming knots: small round glows strung along the arms
            vec2 kq = q * 38.0, kid = floor(kq);
            vec2 kh = vec2(hash(kid), hash(kid + 7.3));
            float hii = smoothstep(0.3, 0.0, length(fract(kq) - 0.25 - 0.5 * kh)) * step(0.78, hash(kid + 3.1)) * a2 * a2 * smoothstep(0.15, 0.4, r);
            vec3 armC = mix(vec3(0.6, 0.7, 1.0), vec3(1.0, 0.85, 0.65), exp(-r * 4.0));
            float edge = min(1.0 / max(abs(dn), 0.05), 6.0) * 0.35 + 0.65;     // brighter seen edge-on
            if (tp < tc) col *= 1.0 - lane * 0.6;                              // dust in front of the bulge
            col += (armC * disk * 1.5 * (1.0 - lane * 0.75) + vec3(1.0, 0.45, 0.65) * hii * 0.5 * (0.5 + clump)) * edge;
        }
    }
    return col * Gn.w;
}

vec3 universe(vec3 rd, vec2 sc) {
    float pa = 1.0 / (1.25 * uRes.y);                 // one pixel, as an angle
    vec3 col = vec3(0.002, 0.003, 0.007);
    col += skyAt(rd) * uSkyFade + starField(rd) * mix(0.2, 1.0, uSkyFade);

    // find the nearest world on this ray (cheap tests); the costly surface is shaded once afterwards
    float tHit = 1e9, hK = -1.0, hR = 1.0, hTilt = 0.0, hSpin = 0.0, hFlag = 0.0;
    vec3 hC = vec3(0.0);
    float ringT = 1e9; vec4 ringC = vec4(0.0);
    for (int i = 0; i < 24; i++) {
        vec4 B = uB[i];
        if (B.w <= 0.0) continue;
        vec4 Bi = uBi[i];
        float t = sphereT(B.xyz, rd, B.w);
        if (t > 0.0 && t < tHit) { tHit = t; hK = Bi.x; hR = B.w; hC = B.xyz; hTilt = Bi.y; hSpin = Bi.z; hFlag = Bi.w; }
        if (Bi.w > 0.5 && Bi.x > 0.5 && Bi.x < 18.5) {     // rings, in the plane of the world's equator
            vec3 n = vec3(0.0, cos(Bi.y), sin(Bi.y));
            float dn = dot(rd, n);
            float tp = dot(B.xyz, n) / (abs(dn) > 1e-5 ? dn : 1e-5);
            if (tp > 0.0 && tp < ringT) {
                vec3 X = rd * tp;
                float rr = length(X - B.xyz) / B.w;
                vec3 Ls = normalize(uSunP - X);
                float lit = (0.35 + 0.65 * abs(dot(n, Ls))) * (sign(dot(n, Ls)) == sign(-dn) ? 1.0 : 0.45);
                float shade = sphereFrom(X, Ls, B.xyz, B.w) > 0.0 ? 0.08 : 1.0;          // the world's shadow across them
                if (Bi.w < 1.5 && rr > 1.24 && rr < 2.33) {
                    vec4 rt = texture2D(uRingT, vec2((rr - 1.24) / 1.09, 0.5));
                    if (uMaps < 0.5) rt = vec4(0.85, 0.78, 0.65, 0.6 * (0.5 + 0.5 * sin(rr * 40.0)));
                    ringT = tp; ringC = vec4(rt.rgb * lit * shade * 1.1, rt.a);
                } else if (Bi.w > 1.5 && rr > 1.6 && rr < 2.05) {
                    float a = exp(-sq((rr - 2.0) / 0.006)) + 0.5 * exp(-sq((rr - 1.9) / 0.004)) + 0.4 * exp(-sq((rr - 1.75) / 0.004));
                    ringT = tp; ringC = vec4(vec3(0.5, 0.52, 0.55) * lit * shade, a * 0.6);
                }
            }
        }
    }

    // points of light, halos and air: what stands out from far away
    vec3 glow = vec3(0.0), dots = vec3(0.0);
    for (int i = 0; i < 24; i++) {
        vec4 B = uB[i];
        if (B.w <= 0.0) continue;
        float k = uBi[i].x;
        float tc = dot(B.xyz, rd);
        if (tc <= 0.0) continue;
        float dm = length(B.xyz - rd * tc);
        float ang = dm / tc, ar = B.w / tc;
        if (k < 0.5 || k > 18.5) {                      // suns light up the space around them, and reach across the sky
            vec3 scol = k < 0.5 ? vec3(1.0, 0.86, 0.62) : starCol(uBi[i].w);
            float g = ar * ar / (ang * ang + ar * ar * 0.08);
            float block = tHit < tc ? 0.3 : 1.0;
            glow += scol * (g * 0.22 + ar / (ang + ar * 0.5) * 0.04) * block;
            float rr = ang / ar;                         // in solar radii from the centre
            if (rr > 0.98 && rr < 4.0) {
                vec3 pp = rd * tc - B.xyz;
                vec3 e1 = normalize(cross(B.xyz, vec3(0.0, 1.0, 0.0))), e2 = normalize(cross(B.xyz, e1));
                vec2 cs = normalize(vec2(dot(pp, e1), dot(pp, e2)));
                float rays = noise3(vec3(cs * 5.0, uTime * 0.04 + k)) * 0.6 + noise3(vec3(cs * 13.0, uTime * 0.07 + 3.0)) * 0.4;
                glow += scol * exp(-(rr - 1.0) * 3.0) * (0.25 + 0.75 * rays * rays) * 0.55 * block;
            }
            continue;
        }
        if (tc > tHit + B.w) continue;
        vec3 Ls = normalize(uSunP - B.xyz);
        float phase = 0.5 + 0.5 * dot(Ls, normalize(-B.xyz));
        float px = ar / pa;
        if (px < 2.5) {                                 // too small to see as a disc: a point of light, never fainter than a dim star
            float far = 1.0 - smoothstep(5000.0, 12000.0, tc);
            dots += avgCol(k) * max(px * px * 1.5, 0.45) * (0.12 + 0.88 * phase) * exp(-sq(ang / pa) * 0.8) * (1.0 - smoothstep(1.4, 2.5, px)) * far;
        }
        vec4 at = atmos(k);
        if (at.w > 0.0 && dm > B.w) glow += at.rgb * exp(-(dm - B.w) / (B.w * 0.05 * at.w)) * 0.3 * at.w * (0.15 + 0.85 * phase);
    }

    // the asteroid belt and the Kuiper belt: faint dusty rings in the plane of the planets
    {
        float ty = uSunP.y / (abs(rd.y) > 1e-4 ? rd.y : 1e-4);
        if (ty > 0.0 && ty < tHit) {
            vec2 Xp = (rd * ty - uSunP).xz;
            float rr = length(Xp), th = atan(Xp.y, Xp.x);
            float belt = smoothstep(490.0, 540.0, rr) * (1.0 - smoothstep(610.0, 660.0, rr));
            float kuip = smoothstep(1950.0, 2150.0, rr) * (1.0 - smoothstep(2500.0, 2800.0, rr));
            float grain = 0.55 + 0.45 * noise3(vec3(th * 40.0, rr * 0.05, 1.0));
            float slab = min(1.0 / abs(rd.y), 3.5) * smoothstep(0.004, 0.05, abs(rd.y));
            col += (vec3(0.6, 0.52, 0.44) * belt * 0.012 + vec3(0.45, 0.55, 0.7) * kuip * 0.006) * grain * slab * (1.0 - smoothstep(4000.0, 9000.0, ty));
        }
    }

    // asteroids and icy bodies close by
    float rockT = 1e9; vec3 rockN = vec3(0.0), rockC = vec3(0.0); float rockR = 1.0;
    for (int i = 0; i < 8; i++) {
        vec4 P = uRock[i];
        if (P.w <= 0.0) continue;
        float t = sphereT(P.xyz, rd, P.w);
        if (t > 0.0 && t < rockT) { rockT = t; rockC = P.xyz; rockR = P.w; }
    }

    // shade what we hit
    vec3 hitCol = col;
    bool sunHit = hK > -0.5 && (hK < 0.5 || hK > 18.5);
    if (rockT < tHit) {
        vec3 X = rd * rockT, N0 = normalize(X - rockC);
        vec3 h = fract((rockC + uCam) * 0.37);                 // keyed to where it really is, so it doesn't swim as you pass
        vec3 N = normalize(N0 + (vec3(noise3(N0 * 6.0 + h * 9.0), noise3(N0 * 6.0 + 3.0), noise3(N0 * 6.0 + 7.0)) - 0.5) * 0.9);
        vec3 L = normalize(uSunP - X);
        vec3 rc = mix(vec3(0.3, 0.27, 0.24), vec3(0.46, 0.4, 0.33), noise3(N0 * 5.0 + h * 7.0));
        rc = mix(rc, vec3(0.75, 0.8, 0.85), step(1500.0, length(uSunP)));            // out past Neptune they're ice
        hitCol = rc * (smoothstep(-0.1, 0.6, dot(N, L)) * 1.3 + 0.02) * (1.0 + craters(N0 * 4.0 + h * 30.0) * 0.6);
        tHit = rockT; sunHit = false; hK = -1.0;
    } else if (hK > -0.5) {
        vec3 X = rd * tHit;
        vec3 N = normalize(X - hC);
        float pr = hR / tHit / pa;                      // its radius on screen, in pixels
        float mu = max(dot(N, -rd), 0.0);
        if (sunHit) {
            // a boiling surface of granules and dark spots, brightest at the centre
            vec3 tint = hK < 0.5 ? vec3(1.0) : starCol(hFlag) / vec3(1.0, 0.86, 0.62);
            vec3 P = bodyFrame(N, 0.12, uTime * 0.01 + hR);
            float gran = fbm3(P * 34.0 + uTime * 0.07), cell = noise3(P * 90.0 - uTime * 0.12), big = fbm3(P * 5.0 - uTime * 0.02);
            float spot = smoothstep(0.68, 0.76, fbm3(P * 2.5 + 9.0)) * step(abs(P.y), 0.55);
            float heat = smoothstep(0.25, 0.8, gran * 0.55 + cell * 0.2 + big * 0.35);
            vec3 c = mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.93, 0.72), heat);
            float limb = pow(mu, 0.5);
            c *= mix(vec3(0.9, 0.3, 0.06), vec3(1.0), limb) * (0.45 + 0.55 * limb);     // cooler and redder toward the edge
            c = mix(c, vec3(0.35, 0.1, 0.02), spot * 0.85);
            hitCol = c * tint * 1.7;
        } else {
            vec3 L = normalize(uSunP - X);
            vec3 P = bodyFrame(N, hTilt, hSpin);
            vec3 alb = surface(hK, P, pr);
            // finer detail than any map holds, right up close: grit on rock and land, fine streaks along the giants' bands
            float near = smoothstep(500.0, 1400.0, pr);
            if (near > 0.0) {
                if (hK > 5.5 && hK < 9.5) alb *= 1.0 + (noise3(vec3(P.y * 900.0, (P.x + P.z) * 25.0, hK)) - 0.5) * 0.1 * near;
                else if (!isK(hK, 2.0) && !isK(hK, 15.0)) alb *= 1.0 + ((fbm2o(P * 420.0) - 0.5) * 0.22 + (noise3(P * 1500.0) - 0.5) * 0.08) * near * (1.0 - gSea);
            } else if (pr > 250.0 && hK < 5.5) alb *= 1.0 + (fbm2o(P * 160.0) - 0.5) * 0.12 * smoothstep(250.0, 700.0, pr) * (1.0 - gSea);
            float ndl = dot(N, L);
            vec4 at = atmos(hK);
            float diff = clamp((ndl + 0.12 * at.w) / (1.0 + 0.12 * at.w), 0.0, 1.0);
            // Saturn's rings cast their shadow across it
            if (hFlag > 0.5 && hFlag < 1.5) {
                vec3 n = vec3(0.0, cos(hTilt), sin(hTilt));
                float dl = dot(L, n);
                float tp = dot(hC - X, n) / (abs(dl) > 1e-5 ? dl : 1e-5);
                if (tp > 0.0) {
                    float rr = length(X + L * tp - hC) / hR;
                    if (rr > 1.24 && rr < 2.33) diff *= 1.0 - 0.8 * (uMaps > 0.5 ? texture2D(uRingT, vec2((rr - 1.24) / 1.09, 0.5)).a : 0.5);
                }
            }
            vec3 c = alb * (diff * 1.3 + 0.012);
            if (isK(hK, 3.0)) {
                c += vec3(1.0, 0.9, 0.75) * pow(max(dot(N, normalize(L - rd)), 0.0), 60.0) * gSea * (1.0 - gCloud) * diff * 1.2;   // sun glint on the seas
                // clouds cast their shadows on the ground and sea below
                if (pr > 160.0) {
                    vec3 Ps = bodyFrame(normalize(N + L * 0.008), hTilt, hSpin);
                    vec2 suv = lonLat(Ps) + vec2(uTime * 0.0012, 0.0);
                    float sh = sharpenX(suv, pr, earthX(suv, pr)).r;
                    c *= 1.0 - 0.45 * sh * (1.0 - gCloud) * smoothstep(160.0, 320.0, pr);
                }
                c = mix(c, vec3(1.0) * (diff * 1.35 + 0.01), gCloud * 0.9);
                c += vec3(1.0, 0.72, 0.38) * gNight * smoothstep(0.05, -0.2, ndl) * (1.0 - gCloud * 0.8) * 0.9;       // the cities at night
            }
            if (hK > 5.5 && hK < 9.5) c *= 0.7 + 0.3 * mu;          // the giants darken toward their edges
            if (at.w > 0.0) {
                float rim = pow(1.0 - mu, 3.0);
                c += at.rgb * rim * (diff * 1.1 + 0.03) * at.w * 0.8;
                c += vec3(1.0, 0.45, 0.2) * exp(-sq(ndl / 0.1)) * 0.06 * at.w;          // a sunset band at the terminator
            }
            hitCol = c;
        }
    }
    col = hitCol;
    if (ringT < tHit) col = mix(col, ringC.rgb, ringC.a);

    // further out: the Orion Nebula, the Milky Way from outside, Andromeda
    if (uNebK > 0.0) { vec4 nb = orion(rd, tHit); col = col * nb.a + nb.rgb; }
    col += galaxy(rd, uGal[0], uGalN[0], 1.0, tHit) + galaxy(rd, uGal[1], uGalN[1], 0.0, tHit);
    // seen from outside the galaxy: a little marker where the Sun (and all of us) are
    if (uGalN[0].w > 0.01) {
        float a = acos(clamp(dot(rd, normalize(uSunP)), -1.0, 1.0)) / pa;
        col += vec3(0.14, 0.94, 1.0) * (exp(-sq(a - 9.0 - 2.0 * sin(uTime * 3.0)) * 0.7) * 0.8 + exp(-a * a * 0.4) * 1.2) * uGalN[0].w;
    }

    col += glow + dots;

    // drifting stardust: parallax specks in a fine grid around us
    const float S = 7.0;
    vec3 sc0 = floor(uCam / S - 0.5);
    for (int x = 0; x <= 1; x++)
    for (int y = 0; y <= 1; y++)
    for (int z = 0; z <= 1; z++) {
        vec3 id = sc0 + vec3(float(x), float(y), float(z));
        vec3 h = hash33(id * 1.7 + uSeed * 5.0);
        vec3 op = (id + 0.2 + 0.6 * h) * S - uCam;
        float tp = dot(op, rd);
        float dm2 = dot(op, op) - tp * tp;
        float wpx = max(0.012, 1.2 / (1.25 * uRes.y));
        col += mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.8, 0.6), h.y) * exp(-dm2 / sq(wpx * max(tp, 0.2))) * 0.35 * (0.012 / wpx) * (1.0 - smoothstep(8.0, 14.0, tp)) * step(0.2, tp) * step(tp, tHit);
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
        col = universe(rd, sc);

        // a jump: the stars stretch into lines streaming past
        if (uWarp > 0.0) {
            float r0 = length(sc), a0 = atan(sc.y, sc.x);
            float lane = floor(a0 * 180.0);
            float hs = hash(vec2(lane, 7.0));
            float st = step(0.84, hs) * pow(fract(r0 * 1.5 - uTime * (2.0 + 4.0 * hs) + hash(vec2(lane, 3.0))), 8.0);
            col += mix(vec3(0.6, 0.75, 1.0), vec3(1.0, 0.85, 0.7), hs) * st * smoothstep(0.05, 0.5, r0) * uWarp * 1.4;
            col = mix(col, col * vec3(0.8, 0.9, 1.2), uWarp * 0.5);
        }
        // the Sun's glare in the lens: a long streak and a trail of soft ghosts
        if (uFlare.z > 0.0) {
            vec2 d = sc - uFlare.xy;
            col += vec3(1.0, 0.82, 0.6) * exp(-abs(d.y) * 120.0) * exp(-abs(d.x) * 1.4) * 0.3 * uFlare.z;
            col += vec3(1.0, 0.9, 0.75) * exp(-length(d) * 7.0) * 0.12 * uFlare.z;
            for (int k = 0; k < 3; k++) {
                float fk = float(k);
                vec2 g = -uFlare.xy * (0.35 + 0.45 * fk);
                float gr = 0.03 + 0.04 * fk;
                col += mix(vec3(0.4, 0.7, 1.0), vec3(1.0, 0.5, 0.8), fk * 0.5) * smoothstep(gr, gr * 0.6, length(sc - g)) * 0.035 * uFlare.z;
            }
        }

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
uniform sampler2D uPano;      // the real night sky, all the way round, in galactic coordinates
uniform float uPanoOn;
uniform mat3  uGalM;          // turns a direction in our world into galactic coordinates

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
    if (uPanoOn > 0.5) {
        // the real sky: the Milky Way where it truly lies, the Magellanic Clouds, Andromeda's smudge, the constellations
        vec3 g = uGalM * d;
        vec2 uv = vec2(fract(0.5 - atan(g.y, g.x) * 0.1591549), 0.5 + asin(clamp(g.z, -1.0, 1.0)) * 0.3183099);
        vec3 c = texture2D(uPano, uv).rgb;
        c = c * 1.1 + c * c * 1.5;                       // lift the band without greying the dark
        gl_FragColor = vec4(sqrt(clamp(c * 0.5, 0.0, 1.0)), 1.0);
        return;
    }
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
    const sky = { face: 0, row: 0, done: true, withPano: false, real: false };
    let S = null;                       // the running show
    const cam = { pos: [0, 0, 0], yaw: 0, pitch: 0, yawV: 0, pitchV: 0, boost: 0 };
    const aim = { x: 0.5, y: 0.5, on: false };
    let drag = null;

    const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
    const mix = (a, b, k) => a + (b - a) * k;
    const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const len = a => Math.hypot(a[0], a[1], a[2]);
    const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

    /* ---------- the real sky's geometry ----------
       Our world: x points to the March equinox, y to the north pole of the ecliptic (the plane the planets
       circle in), z completes it. Everything outside the Solar System is placed in its true direction. */
    const DEG = Math.PI / 180, OBL = 23.4393 * DEG;
    const fromEcl = (X, Y, Z) => [X, Z, Y];
    function radec(raH, decD) {                    // right ascension (hours) and declination (degrees) → a direction
        const a = raH * 15 * DEG, d = decD * DEG;
        const xe = Math.cos(d) * Math.cos(a), ye = Math.cos(d) * Math.sin(a), ze = Math.sin(d);
        return fromEcl(xe, ye * Math.cos(OBL) + ze * Math.sin(OBL), -ye * Math.sin(OBL) + ze * Math.cos(OBL));
    }
    const EQ_GAL = [[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.4448296300, 0.7469822445], [-0.8676661490, -0.1980763734, 0.4559837762]];
    function toGal(w) {
        const X = w[0], Y = w[2], Z = w[1];
        const eq = [X, Y * Math.cos(OBL) - Z * Math.sin(OBL), Y * Math.sin(OBL) + Z * Math.cos(OBL)];
        return EQ_GAL.map(r => r[0] * eq[0] + r[1] * eq[1] + r[2] * eq[2]);
    }
    const GCOL = [toGal([1, 0, 0]), toGal([0, 1, 0]), toGal([0, 0, 1])];
    const GAL_M = new Float32Array([...GCOL[0], ...GCOL[1], ...GCOL[2]]);
    const fromGal = g => [dot(GCOL[0], g), dot(GCOL[1], g), dot(GCOL[2], g)];

    /* ---------- the Solar System, at storybook scale ----------
       Real order, real colours, real tilts and the planets where they actually are today along their orbits;
       sizes and distances squeezed so neighbours can see each other. */
    const PLANETS = [
        { id: 'sun', name: 'The Sun', kind: 0, R: 70, a: 0, fact: 'A middle-aged star holding 99.8% of the Solar System\u2019s mass.' },
        { id: 'mercury', name: 'Mercury', kind: 1, R: 1.6, a: 170, L0: 252.2509, n: 4.0923344, tilt: 0.03, spin: 0.004, fact: 'The smallest planet. A year here lasts just 88 days.' },
        { id: 'venus', name: 'Venus', kind: 2, R: 3.9, a: 240, L0: 181.9798, n: 1.6021302, tilt: 177.4, spin: 0.003, fact: 'The hottest planet, wrapped in clouds of sulfuric acid.' },
        { id: 'earth', name: 'Earth', kind: 3, R: 4.2, a: 320, L0: 100.4645, n: 0.9856091, tilt: 23.44, spin: 0.012, fact: 'Home. The only world known to hold life.' },
        { id: 'mars', name: 'Mars', kind: 5, R: 2.3, a: 420, L0: 355.433, n: 0.5240207, tilt: 25.19, spin: 0.012, fact: 'The red planet, home to Olympus Mons, the tallest volcano known.' },
        { id: 'ceres', name: 'Ceres', kind: 18, R: 0.7, a: 560, L0: 153.9, n: 0.2141, tilt: 4, spin: 0.02, fact: 'The largest body in the asteroid belt, a dwarf planet of rock and ice.' },
        { id: 'jupiter', name: 'Jupiter', kind: 6, R: 30, a: 820, L0: 34.3515, n: 0.0830853, tilt: 3.13, spin: 0.03, fact: 'So big that all the other planets would fit inside it.' },
        { id: 'saturn', name: 'Saturn', kind: 7, R: 25, a: 1150, L0: 50.0774, n: 0.0334443, tilt: 26.73, spin: 0.028, rings: 1, fact: 'Its rings are mostly water ice, some pieces as big as houses.' },
        { id: 'uranus', name: 'Uranus', kind: 8, R: 12, a: 1500, L0: 314.055, n: 0.0117308, tilt: 97.77, spin: -0.02, rings: 2, fact: 'An ice giant that spins on its side, tipped over at 98\u00B0.' },
        { id: 'neptune', name: 'Neptune', kind: 9, R: 11.5, a: 1820, L0: 304.3487, n: 0.005981, tilt: 28.32, spin: 0.02, fact: 'The windiest planet, with gusts over 2,000 km/h.' },
        { id: 'pluto', name: 'Pluto', kind: 10, R: 0.85, a: 2100, L0: 238.9288, n: 0.0039757, tilt: 122.5, spin: -0.006, incl: 17.1, node: 110.3, fact: 'A dwarf planet with a heart-shaped glacier of nitrogen ice.' },
    ];
    const MOONS = [
        { id: 'moon', name: 'The Moon', parent: 'earth', kind: 4, R: 1.15, a: 16, days: 27.32, fact: 'Earth\u2019s companion, drifting about 3.8 cm farther away each year.' },
        { id: 'io', name: 'Io', parent: 'jupiter', kind: 11, R: 1.3, a: 48, days: 1.77, fact: 'The most volcanic place in the Solar System.' },
        { id: 'europa', name: 'Europa', parent: 'jupiter', kind: 12, R: 1.1, a: 60, days: 3.55, fact: 'Beneath its ice shell lies a global ocean of salt water.' },
        { id: 'ganymede', name: 'Ganymede', parent: 'jupiter', kind: 13, R: 1.8, a: 76, days: 7.15, fact: 'The largest moon in the Solar System, bigger than Mercury.' },
        { id: 'callisto', name: 'Callisto', parent: 'jupiter', kind: 14, R: 1.7, a: 100, days: 16.69, fact: 'One of the most heavily cratered surfaces known.' },
        { id: 'titan', name: 'Titan', parent: 'saturn', kind: 15, R: 1.75, a: 90, days: 15.95, fact: 'Hidden under orange haze: rivers and lakes of liquid methane.' },
        { id: 'triton', name: 'Triton', parent: 'neptune', kind: 16, R: 1.05, a: 26, days: -5.88, plane: 130, fact: 'It orbits backwards and erupts geysers of nitrogen.' },
        { id: 'charon', name: 'Charon', parent: 'pluto', kind: 17, R: 0.45, a: 3.2, days: 6.39, fact: 'Half Pluto\u2019s size; the two circle each other face to face.' },
    ];
    // beyond: real directions on the sky, distances squeezed to fit
    const ACEN = { dir: radec(14.66, -60.83), dist: 12000 };
    const ORION = { dir: radec(5.588, -5.39), dist: 40000, R: 3500 };
    const MW = { R: 120000, sunOff: 0.53 };       // the Sun sits about halfway out from the centre of our galaxy
    const M31 = { dir: radec(0.712, 41.27), dist: 2000000, R: 140000 };
    const GC_DIR = fromGal([1, 0, 0]), NGP = fromGal([0, 0, 1]);
    const MW_C = mul(GC_DIR, MW.R * MW.sunOff);
    const M31_C = mul(M31.dir, M31.dist);
    const M31_N = (() => {                          // Andromeda's disc: tipped 77° to our line of sight, long axis at 38°
        const los = M31.dir, nc = radec(0, 90);
        const up = norm(sub(nc, mul(los, dot(nc, los)))), east = norm(cross(up, los));
        const maj = add(mul(up, Math.cos(38 * DEG)), mul(east, Math.sin(38 * DEG)));
        const minor = norm(cross(los, maj));
        return norm(add(mul(los, -Math.cos(77 * DEG)), mul(minor, Math.sin(77 * DEG))));
    })();
    const BEYOND = {
        acen: { name: 'Alpha Centauri', fact: 'The nearest stars to the Sun: three suns, 4.37 light-years away.' },
        orion: { name: 'The Orion Nebula', fact: 'A stellar nursery 1,344 light-years away, where new stars are being born.' },
        milkyway: { name: 'The Milky Way', fact: 'Our galaxy: 100,000 light-years across, a few hundred billion stars. We\u2019re in there.' },
        andromeda: { name: 'Andromeda', fact: 'The nearest large galaxy, 2.5 million light-years away and heading our way.' },
    };
    const DEST = [
        ['sun', 'The Sun'], ['mercury', 'Mercury'], ['venus', 'Venus'], ['earth', 'Earth'], ['moon', 'The Moon'], ['mars', 'Mars'],
        ['ceres', 'Ceres'], ['jupiter', 'Jupiter'], ['saturn', 'Saturn'], ['uranus', 'Uranus'], ['neptune', 'Neptune'], ['pluto', 'Pluto'],
        null,
        ['acen', 'Alpha Centauri'], ['orion', 'Orion Nebula'], ['milkyway', 'The Milky Way'], ['andromeda', 'Andromeda'],
    ];

    // every body the shader knows about, in a fixed order (24 slots)
    const bodies = [];
    const byId = {};
    function buildBodies() {
        bodies.length = 0;
        PLANETS.forEach(p => bodies.push({ ...p, tiltR: (p.tilt || 0) * DEG, pos: [0, 0, 0], spinA: 0 }));
        MOONS.forEach(m => bodies.push({ ...m, tiltR: 0, pos: [0, 0, 0], spinA: 0 }));
        const c = mul(ACEN.dir, ACEN.dist);
        bodies.push({ id: 'acenA', name: 'Alpha Centauri A', kind: 19, R: 55, temp: 0.58, pos: c, sys: 'acen' });
        bodies.push({ id: 'acenB', name: 'Alpha Centauri B', kind: 19, R: 44, temp: 0.4, pos: c, sys: 'acen' });
        bodies.push({ id: 'proxima', name: 'Proxima Centauri', kind: 19, R: 10, temp: 0.0, pos: add(c, [2400, -900, 1300]), sys: 'acen',
                      fact: 'A small red dwarf, the single nearest star to the Sun, with a planet of its own.' });
        bodies.forEach(b => { byId[b.id] = b; });
    }
    buildBodies();

    // the axis of a tilted world, and the frame that turns a world direction into map longitude
    const axisOf = tilt => [0, Math.cos(tilt), Math.sin(tilt)];
    function lonOf(dir, tilt) {                  // the longitude (before spin) that a world direction falls on
        const ct = Math.cos(tilt), st = Math.sin(tilt);
        const P = [dir[0], dir[1] * ct + dir[2] * st, -dir[1] * st + dir[2] * ct];
        return Math.atan2(P[2], P[0]);
    }

    const days = () => (Date.now() - Date.UTC(2000, 0, 1, 12)) / 864e5;
    function updateBodies(t) {
        const d = S ? S.day0 : days();
        bodies.forEach(b => {
            if (b.kind === 0) { b.pos = [0, 0, 0]; b.spinA = t * 0.01; return; }
            if (b.a && !b.parent) {
                const L = (b.L0 + b.n * d) * DEG;
                let y = 0;
                if (b.incl) y = b.a * Math.sin(b.incl * DEG) * Math.sin(L - b.node * DEG);
                b.pos = [b.a * Math.cos(L), y, b.a * Math.sin(L)];
            }
        });
        bodies.forEach(b => {
            if (!b.parent) return;
            const P = byId[b.parent];
            let off;
            if (b.id === 'moon') {
                // the Moon where it really is tonight (so its phase is right), creeping round a little faster
                const L = (218.316 + 13.176396 * d) * DEG + t * 0.004;
                off = [Math.cos(L) * b.a, Math.sin(L) * b.a * 0.09, Math.sin(L) * b.a];
            } else {
                const th = (d / b.days) * Math.PI * 2 + t * 0.035 * (1.77 / b.days);
                const tl = (b.plane != null ? b.plane : P.tilt || 0) * DEG;
                const e2 = [0, -Math.sin(tl), Math.cos(tl)];
                off = add(mul([1, 0, 0], Math.cos(th) * b.a), mul(e2, Math.sin(th) * b.a));
            }
            b.pos = add(P.pos, off);
            // moons keep one face to their planet
            b.tiltR = (P.tilt || 0) * DEG;
            b.spinA = -lonOf(norm(mul(off, -1)), b.tiltR);
        });
        // Pluto and Charon are locked face to face; the heart lies on the side turned away from Charon
        const Pl = byId.pluto, Ch = byId.charon;
        Pl.spinA = -lonOf(norm(sub(Pl.pos, Ch.pos)), Pl.tiltR);
        // Earth turns to match the real hour: the day side is where it's day right now
        const E = byId.earth;
        const utc = new Date(); const hrs = utc.getUTCHours() + utc.getUTCMinutes() / 60;
        const subsolar = (12 - hrs) * 15 * DEG;
        E.spinA = subsolar - lonOf(norm(mul(E.pos, -1)), E.tiltR) + t * E.spin;
        bodies.forEach(b => { if (b.spin != null && b.id !== 'earth' && b.id !== 'pluto') b.spinA = (b.spinA0 || (b.spinA0 = Math.random() * 6.28)) + t * b.spin; });
        // Alpha Centauri A and B circle each other
        const c = mul(ACEN.dir, ACEN.dist), w = t * 0.01;
        byId.acenA.pos = add(c, [Math.cos(w) * 120, 0, Math.sin(w) * 120]);
        byId.acenB.pos = add(c, [-Math.cos(w) * 150, 0, -Math.sin(w) * 150]);
    }

    /* ---------- the planet maps and the real sky: loaded in the background ---------- */
    const maps = { atlas: null, atlasS: null, earth: null, earthX: null, ring: null, pano: null, on: false, panoOn: false, started: false };
    function blankTex() { return tex(1, 1, new Uint8Array([0, 0, 0, 255]), false); }
    function imgTex(src, opts = {}) {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, opts.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return t;
    }
    const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.decoding = 'async'; i.onload = () => res(i); i.onerror = rej; i.src = src; });
    function loadMaps() {
        if (maps.started) return;
        maps.started = true;
        const base = 'media/space/';
        const big = (gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048) >= 4096 && skySize >= 1024;
        loadImg(base + (big ? 'sky-4k.jpg' : 'sky-2k.jpg')).then(img => {
            maps.pano = imgTex(img, { repeat: true });
            maps.panoOn = true;
            if (S && !sky.real) { sky.face = 0; sky.row = 0; sky.done = false; }     // repaint this visit's sky with the real one
        }).catch(() => {});
        Promise.all(['planets.jpg', 'earth.jpg', 'earth-x.jpg', 'rings.png'].map(f => loadImg(base + f))).then(([pl, ea, ex, ri]) => {
            maps.atlas = imgTex(pl); maps.earth = imgTex(ea); maps.earthX = imgTex(ex); maps.ring = imgTex(ri);
            // a quarter-size copy (plus Earth) for worlds seen small: sharper and steadier than shrinking the big maps
            const c = document.createElement('canvas'); c.width = 1024; c.height = 1280;
            const x = c.getContext('2d');
            x.imageSmoothingQuality = 'high';
            x.drawImage(pl, 0, 0, 1024, 1024);
            x.drawImage(ea, 0, 1024, 512, 256);
            x.drawImage(ex, 512, 1024, 512, 256);
            maps.atlasS = imgTex(c);
            maps.on = true;
        }).catch(e => console.warn('Chaos Matters: planet maps did not load', e));
    }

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
        // sharp 4K maps for close-ups, on devices that can take them: they need explicit detail levels (so the map never
        // shimmers at a distance), two more texture slots and 4K textures; smaller devices keep the standard maps
        // (memory is checked only where the browser reports it; core counts aren't reliable, Safari understates them)
        const lowMem = navigator.deviceMemory != null && navigator.deviceMemory < 4;
        hd.on = !!gl.getExtension('EXT_shader_texture_lod') && gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) >= 10 &&
                gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096 && !lowMem && !/[?&]nohd/.test(location.search);   // ?nohd: compare without
        prog = compile(VERT, (hd.on ? '#extension GL_EXT_shader_texture_lod : enable\n#define HD\n' : '') + FRAG);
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
                ['uNoise', 'uSeed', 'uFace', 'uSize', 'uPano', 'uPanoOn', 'uGalM'].forEach(n => SU[n] = gl.getUniformLocation(skyProg, n));
                gl.useProgram(skyProg);
                gl.uniform1i(SU.uNoise, 0); gl.uniform1i(SU.uPano, 3);
            }
            gl.useProgram(prog);
            locate();
            // each sampler gets its own unit straight away (a 2D and a cube texture can't share one, even in the warm-up draw)
            gl.uniform1i(U.uNoise, 0); gl.uniform1i(U.uFrame, 1); gl.uniform1i(U.uSky, 2);
            gl.uniform1i(U.uAtlas, 3); gl.uniform1i(U.uAtlasS, 4); gl.uniform1i(U.uEarth, 5); gl.uniform1i(U.uEarthX, 6); gl.uniform1i(U.uRingT, 7);
            if (hd.on) { gl.uniform1i(U.uHD, 8); gl.uniform1i(U.uHDX, 9); gl.uniform1f(U.uHDK, -1); }
            bindAll();
            ok = true;
            // the maps follow once the home page has settled
            setTimeout(loadMaps, 2500);
            return true;
        });
        buildUI();
        wire();
        return true;
    }

    function locate() {
        ['uNoise', 'uFrame', 'uRes', 'uTime', 'uMode', 'uHole', 'uRs', 'uPull', 'uSwirl', 'uSwirlV', 'uDisk', 'uBall', 'uStrobe', 'uBang',
         'uCam', 'uRot', 'uSeed', 'uB', 'uBi', 'uRock', 'uSunP', 'uFlare', 'uNeb', 'uNebK', 'uGal', 'uGalN', 'uSkyFade', 'uWarp', 'uMaps',
         'uAtlas', 'uAtlasS', 'uEarth', 'uEarthX', 'uRingT', 'uHD', 'uHDX', 'uHDK', 'uAura', 'uVhs', 'uRoll', 'uStatic', 'uSky', 'uSkyOn'].forEach(n => U[n] = gl.getUniformLocation(prog, n));
    }

    let blank = null;
    function bindAll() {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, noiseTex);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, frameTex);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_CUBE_MAP, skyTex);
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, maps.atlas || blank);
        gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, maps.atlasS || blank);
        gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, maps.earth || blank);
        gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, maps.earthX || blank);
        gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, maps.ring || blank);
        if (hd.on) {
            gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, hd.tex || blank);
            gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, hd.texX || blank);
        }
        gl.activeTexture(gl.TEXTURE0);
    }

    /* ---------- sharp maps for close-ups ----------
       Only the world you're nearest gets its 4K map, fetched as you approach and swapped in when it's ready, so nobody
       downloads (or holds in memory) maps for worlds they never visit. */
    const HD_FILES = { 3: ['earth.jpg', 'earth-x.jpg'], 4: ['moon.jpg'], 5: ['mars.jpg'], 6: ['jupiter.jpg'], 7: ['saturn.jpg'], 1: ['mercury.jpg'], 2: ['venus.jpg'] };
    const hd = { on: false, kind: -1, loading: false, tex: null, texX: null, t: 0, failed: {} };
    function hdUpload(img, t) {
        t = t || gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return t;
    }
    function hdRelease(t) {                          // shrink a texture we no longer need to a single pixel
        if (!t) return;
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
    function wantHD(dt) {
        if (!hd.on || hd.loading || !maps.on || (hd.t -= dt) > 0) return;
        hd.t = 0.4;
        let best = null, bestPr = 0;
        bodies.forEach(b => {
            if (!HD_FILES[b.kind] || hd.failed[b.kind]) return;
            const pr = b.R / Math.max(len(sub(b.pos, cam.pos)), b.R) * 1.25 * canvas.height;
            if (pr > bestPr) { bestPr = pr; best = b; }
        });
        if (!best || bestPr < 110 || best.kind === hd.kind) return;
        const kind = best.kind;
        hd.loading = true;
        Promise.all(HD_FILES[kind].map(f => loadImg('media/space/hd/' + f).then(i => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => i))))
            .then(imgs => {
                if (!gl) return;
                hd.tex = hdUpload(imgs[0], hd.tex);
                if (imgs[1]) hd.texX = hdUpload(imgs[1], hd.texX); else hdRelease(hd.texX);
                hd.kind = kind;
            })
            .catch(() => { hd.failed[kind] = true; })
            .then(() => { hd.loading = false; });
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
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, maps.pano || blank);
        gl.uniform3f(SU.uSeed, S.seed[0], S.seed[1], S.seed[2]);
        gl.uniform1f(SU.uSize, skySize);
        gl.uniform1f(SU.uPanoOn, maps.panoOn ? 1 : 0);
        gl.uniformMatrix3fv(SU.uGalM, false, GAL_M);
        if (sky.face === 0 && sky.row === 0) sky.withPano = maps.panoOn;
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
        gl.activeTexture(gl.TEXTURE0);
        // once the real sky is painted it never changes, so keep it for later visits and free the big panorama
        if (sky.done && sky.withPano && !sky.real) { sky.real = true; if (maps.pano) { gl.deleteTexture(maps.pano); maps.pano = null; } }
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
        frameTex = blankTex();
        blank = blankTex();
    }

    /* draw one throwaway pixel so the driver has finished with the shader before the bang */
    function warm() {
        if (!ok) return;
        gl.useProgram(prog);
        bindAll();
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

    const lookAt = d => { const n = norm(d); cam.yaw = Math.atan2(n[0], n[2]); cam.pitch = Math.max(-1.3, Math.min(1.3, Math.asin(n[1]))); };

    function start(opts) {
        resize();
        S = { t: 0, opts, hole0: opts.hole, strobePh: 0, lastPulse: 0, mode: 0, consumed: false, banged: false,
              rewind: null, roll: 0, seed: [Math.random(), Math.random(), Math.random()], captured: false, day0: days(), jump: null, label: '' };
        updateBodies(0);
        // you arrive beside Earth, on its sunlit side, with the Moon close by and the Sun blazing beyond
        const E = byId.earth.pos, toSun = norm(mul(E, -1));
        const side = norm(cross(toSun, [0, 1, 0]));
        const off = norm(add(add(mul(toSun, 0.45), mul(side, 0.85)), [0, 0.2, 0]));
        cam.pos = add(E, mul(off, 26));
        lookAt(sub(add(E, mul(side, 4)), cam.pos));
        cam.yawV = cam.pitchV = 0; cam.boost = 0;
        aim.on = false;
        if (!sky.real) { sky.face = 0; sky.row = 0; sky.done = !skyOk; }     // paint the sky (only until the real one is in)
        loadMaps();
        ui.root.hidden = true; closeDest();
    }

    function capture(source) {
        gl.bindTexture(gl.TEXTURE_2D, frameTex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.bindTexture(gl.TEXTURE_2D, frameTex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }

    function holeUv(t) {
        const k = smooth(K.travel[0], K.travel[1], t);
        return [mix(S.hole0[0], 0.5, k), mix(S.hole0[1], 0.5, k)];
    }

    /* ---------- getting around ---------- */
    // how far to the nearest surface: you cruise slowly near worlds and quickly through empty space
    function nearestSurface() {
        let best = Infinity, who = null;
        bodies.forEach(b => { const d = len(sub(cam.pos, b.pos)) - b.R; if (d < best) { best = d; who = b; } });
        return { d: best, b: who };
    }
    function keepOut() {
        bodies.forEach(b => {
            const v = sub(cam.pos, b.pos), d = len(v), min = b.R * (b.kind === 0 || b.kind === 19 ? 1.7 : 1.3);
            if (d < min) cam.pos = add(b.pos, mul(v, min / (d || 1)));
        });
    }

    // where a jump ends and what it looks at
    function goal(id) {
        const b = byId[id];
        if (b) {
            const p = b.pos;
            const toSun = b.kind === 0 ? norm(sub(cam.pos, p)) : norm(mul(p, -1));
            const side = norm(cross(toSun, [0, 1, 0]));
            let off = norm(add(add(mul(toSun, 0.55), mul(side, 0.75)), [0, 0.22, 0]));
            if (id === 'pluto') off = norm(add(add(mul(norm(sub(p, byId.charon.pos)), 0.85), mul(toSun, 0.5)), [0, 0.15, 0]));   // face the heart
            const k = b.kind === 0 ? 4.6 : b.R > 8 ? 3.1 : 4.2;
            return { pos: add(p, mul(off, b.R * k)), look: p, stand: b.R * k };
        }
        if (id === 'acen') {
            const c = mul(ACEN.dir, ACEN.dist), toSun = norm(mul(c, -1)), side = norm(cross(toSun, [0, 1, 0]));
            return { pos: add(c, mul(norm(add(toSun, mul(side, 0.5))), 900)), look: c, stand: 900 };
        }
        if (id === 'orion') {
            const c = mul(ORION.dir, ORION.dist);
            return { pos: add(c, mul(norm(mul(c, -1)), ORION.R * 1.3)), look: c, stand: ORION.R * 1.3 };
        }
        if (id === 'milkyway') {
            const back = norm(mul(MW_C, -1));
            return { pos: add(add(MW_C, mul(NGP, MW.R * 1.6)), mul(back, MW.R * 0.5)), look: MW_C, stand: MW.R * 1.7 };
        }
        if (id === 'andromeda') {
            const toSun = norm(mul(M31_C, -1));
            return { pos: add(M31_C, mul(norm(add(mul(M31_N, 0.8), mul(toSun, 0.6))), M31.R * 2.4)), look: M31_C, stand: M31.R * 2.4 };
        }
        return null;
    }
    function jumpTo(id) {
        if (!S || S.mode !== 1 || S.rewind != null) return;
        const g = goal(id);
        if (!g) return;
        const dist0 = len(sub(g.pos, cam.pos));
        S.jump = { id, t: 0, dur: 2.6 + Math.min(4, Math.max(0, Math.log10(dist0 + 1) * 0.75)), from: cam.pos.slice(), v0: sub(cam.pos, g.pos),
                   yaw0: cam.yaw, pitch0: cam.pitch, dist0, k: Math.min(14, Math.max(1.5, Math.log(dist0 / (g.stand * 0.3)))) };
        cam.yawV = cam.pitchV = 0; cam.boost = 0;
        ctl.id = null; ctl.flying = false; ctl.speed = 0;
        if (ui.hold) ui.hold.hidden = true;
        Sound.select && Sound.select();
    }
    const angLerp = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
    function stepJump(dt) {
        const J = S.jump;
        J.t += dt;
        const s = Math.min(1, J.t / J.dur);
        const g = goal(J.id);
        // first turn to face it, then rush in: the distance shrinks exponentially, so a hop to Mars and a leap to
        // Andromeda both feel like one smooth flight
        const turn = smooth(0, 0.18, s);
        const e = smooth(0.12, 1, s);
        const k = J.k, f = (Math.exp(-k * e) - Math.exp(-k)) / (1 - Math.exp(-k));
        cam.pos = add(g.pos, mul(J.v0, f));
        const want = norm(sub(g.look, cam.pos));
        const wy = Math.atan2(want[0], want[2]), wp = Math.asin(Math.max(-1, Math.min(1, want[1])));
        if (s < 0.18) { cam.yaw = angLerp(J.yaw0, wy, turn); cam.pitch = mix(J.pitch0, wp, turn); }
        else { cam.yaw = wy; cam.pitch = Math.max(-1.3, Math.min(1.3, wp)); }
        S.warp = smooth(0.14, 0.32, s) * (1 - smooth(0.7, 0.96, s)) * Math.min(1, Math.max(0.2, Math.log10(J.dist0 / 50) / 3));
        if (s >= 1) { S.jump = null; S.warp = 0; }
    }

    /* advance the show by dt; returns what the page around it needs to know */
    function step(dt) {
        if (!S) return null;
        S.t += dt;
        const t = S.t, o = S.opts;
        // paint the sky a slice at a time behind the black hole (done in about 80 frames); if a slow device
        // hasn't finished by the bang, the rest is painted right then
        if (!sky.done) bakeSky(S.t >= K.bang ? (S.mode === 1 && maps.panoOn ? Math.ceil(skySize * 6 / 40) : 1e9) : Math.ceil(skySize * 6 / 80));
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

        if (S.mode === 1) {
            updateBodies(t);
            if (S.jump) stepJump(dt);
            else {
                fly(dt);
            }
            if (t >= K.explore && S.rewind == null && ui.root.hidden) { ui.root.hidden = false; showHint(); }
            updateLabel(dt);
            wantHD(dt);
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

    /* asteroids in the belt, icy bodies in the Kuiper belt: listed around the camera each frame */
    function h3(x, y, z, k) {
        const f = v => { const s = Math.sin(v) * 43758.5453; return s - Math.floor(s); };
        const a = x * 127.1 + y * 311.7 + z * 74.7 + k * 19.19 + S.seed[0] * 1000;
        return [f(a), f(a + 51.3 + S.seed[1] * 400), f(a + 97.1 + S.seed[2] * 700)];
    }
    const rocks = new Float32Array(32);
    function listRocks() {
        rocks.fill(0);
        const rr = Math.hypot(cam.pos[0], cam.pos[2]);
        const inBelt = rr > 480 && rr < 660, inKuiper = rr > 1950 && rr < 2800;
        if ((!inBelt && !inKuiper) || Math.abs(cam.pos[1]) > 40) return;
        const SR = 7, sx = Math.floor(cam.pos[0] / SR), sy = Math.floor(cam.pos[1] / SR), sz = Math.floor(cam.pos[2] / SR), found = [];
        for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) {
            const h = h3(sx + x, sy + y, sz + z, 9);
            if (h[2] < (inBelt ? 0.55 : 0.75)) continue;
            const p = [(sx + x + 0.2 + 0.6 * h[0]) * SR, (sy + y + 0.2 + 0.6 * h[1]) * SR, (sz + z + 0.2 + 0.6 * h[2]) * SR];
            found.push({ p, r: 0.15 + 0.7 * h[0] * h[0], d: len(sub(p, cam.pos)) });
        }
        found.sort((a, b) => a.d - b.d).slice(0, 8).forEach((k, n) => rocks.set([...sub(k.p, cam.pos), k.r], n * 4));
    }

    function forward() {
        const cp = Math.cos(cam.pitch);
        return [Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), Math.cos(cam.yaw) * cp];
    }

    const ub = new Float32Array(96), ubi = new Float32Array(96);
    function render(u) {
        if (!ok) return;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(prog);
        bindAll();
        gl.uniform1f(U.uSkyOn, skyOk && (sky.done || sky.face > 5) ? 1 : (skyOk && S.mode === 1 ? 1 : 0));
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
        const W = 7 * 4096, wrap = v => v - Math.floor(v / W) * W;
        gl.uniform3f(U.uCam, wrap(cam.pos[0]), wrap(cam.pos[1]), wrap(cam.pos[2]));
        const f = forward();
        const right = [Math.cos(cam.yaw), 0, -Math.sin(cam.yaw)];
        const up = cross(f, right);
        gl.uniformMatrix3fv(U.uRot, false, [right[0], right[1], right[2], up[0], up[1], up[2], f[0], f[1], f[2]]);
        gl.uniform3f(U.uSeed, S.seed[0], S.seed[1], S.seed[2]);
        if (S.mode === 1) {
            ub.fill(0); ubi.fill(0);
            bodies.forEach((b, i) => {
                const r = sub(b.pos, cam.pos);
                ub.set([r[0], r[1], r[2], b.R], i * 4);
                ubi.set([b.kind, b.tiltR || 0, b.spinA || 0, b.kind === 19 ? b.temp : (b.rings || 0)], i * 4);
            });
            gl.uniform4fv(U.uB, ub); gl.uniform4fv(U.uBi, ubi);
            listRocks();
            gl.uniform4fv(U.uRock, rocks);
            const sunR = sub([0, 0, 0], cam.pos), dSun = len(sunR);
            gl.uniform3f(U.uSunP, sunR[0], sunR[1], sunR[2]);
            // the Sun's glare: where it falls on screen, and whether a world stands in the way
            let fl = 0, fx = 0, fy = 0;
            const z = dot(sunR, f);
            if (z > 0) {
                fx = dot(sunR, right) / z * 1.25; fy = dot(sunR, up) / z * 1.25;
                const A = canvas.width / canvas.height;
                fl = (1 - smooth(A * 0.5, A * 0.5 + 0.4, Math.abs(fx))) * (1 - smooth(0.5, 0.9, Math.abs(fy)));
                const dir = norm(sunR);
                for (let i = 1; i < bodies.length; i++) {
                    const b = bodies[i];
                    if (b.kind === 19) continue;
                    const oc = sub(b.pos, cam.pos), tc = dot(oc, dir);
                    if (tc > 0 && tc < dSun && len(sub(oc, mul(dir, tc))) < b.R) { fl = 0; break; }
                }
                fl *= 1 - smooth(3000, 30000, dSun) * 0.85;
            }
            gl.uniform4f(U.uFlare, fx, fy, fl, 0);
            const neb = sub(mul(ORION.dir, ORION.dist), cam.pos), dn = len(neb);
            gl.uniform4f(U.uNeb, neb[0], neb[1], neb[2], ORION.R);
            gl.uniform1f(U.uNebK, 0.3 + 0.7 * smooth(30000, 6000, dn));
            const g0 = sub(MW_C, cam.pos), g1 = sub(M31_C, cam.pos);
            gl.uniform4fv(U.uGal, [g0[0], g0[1], g0[2], MW.R, g1[0], g1[1], g1[2], M31.R]);
            const mwK = smooth(MW.R * 0.7, MW.R * 1.3, dSun), m31K = 0.35 + 0.65 * smooth(M31.dist * 0.4, M31.R * 3, len(g1));
            gl.uniform4fv(U.uGalN, [NGP[0], NGP[1], NGP[2], mwK, M31_N[0], M31_N[1], M31_N[2], m31K]);
            gl.uniform1f(U.uSkyFade, 1 - 0.85 * mwK);
            gl.uniform1f(U.uWarp, S.warp || 0);
            gl.uniform1f(U.uMaps, maps.on ? 1 : 0);
            if (hd.on) gl.uniform1f(U.uHDK, hd.kind);
        }
        const auraOn = S.mode === 1 ? smooth(1.5, 3.5, u.bang) : 0;
        gl.uniform3f(U.uAura, aim.x, aim.y, aim.on ? auraOn : 0);
        gl.uniform1f(U.uVhs, u.vhs);
        gl.uniform1f(U.uRoll, u.roll);
        gl.uniform1f(U.uStatic, u.stat);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    /* ---------- the name tag and the destinations menu ---------- */
    const ui = {};
    const GLYPHS = '!<>-_\\/[]{}=+*^?#ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    function scramble(node, text, dur) {
        const t0 = performance.now();
        clearInterval(node._scr);
        node._scr = setInterval(() => {
            const p = Math.min(1, (performance.now() - t0) / dur), n = Math.floor(p * text.length);
            node.textContent = text.slice(0, n) + [...text.slice(n)].map(c => c === ' ' ? ' ' : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]).join('');
            if (p >= 1) clearInterval(node._scr);
        }, 40);
    }
    function buildUI() {
        const root = document.createElement('div');
        root.className = 'sp-ui';
        root.hidden = true;
        root.innerHTML = `
            <div class="sp-label" aria-live="polite"><b class="sp-name"></b><span class="sp-fact"></span></div>
            <button type="button" class="sp-dest-btn" aria-expanded="false" aria-controls="spDest"><span aria-hidden="true">&#9673;</span> Destinations</button>
            <div class="sp-dest" id="spDest" hidden>
                <p class="sp-h">The Solar System</p><ul class="sp-list sp-sol"></ul>
                <p class="sp-h">Beyond</p><ul class="sp-list sp-far"></ul>
                <p class="sp-credit">Planet maps &amp; sky: Solar System Scope (CC BY 4.0), from NASA data. Positions are today\u2019s; sizes and distances are squeezed to fit.</p>
            </div>`;
        document.body.appendChild(root);
        ui.root = root;
        // the hold ring and the first-visit hint sit outside the menu so they never block it
        const hold = document.createElement('div');
        hold.className = 'sp-hold'; hold.hidden = true; hold.setAttribute('aria-hidden', 'true');
        hold.innerHTML = '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" class="sp-hold-bg"/><circle cx="32" cy="32" r="28" class="sp-hold-arc"/></svg><span></span>';
        document.body.appendChild(hold);
        ui.hold = hold; ui.holdArc = hold.querySelector('.sp-hold-arc'); ui.holdTxt = hold.querySelector('span');
        const hint = document.createElement('p');
        hint.className = 'sp-hint'; hint.setAttribute('aria-live', 'polite');
        document.body.appendChild(hint);
        ui.hint = hint;
        ui.label = root.querySelector('.sp-label'); ui.name = root.querySelector('.sp-name'); ui.fact = root.querySelector('.sp-fact');
        ui.btn = root.querySelector('.sp-dest-btn'); ui.panel = root.querySelector('.sp-dest');
        let far = false;
        DEST.forEach(d => {
            if (!d) { far = true; return; }
            const li = document.createElement('li');
            li.innerHTML = `<button type="button" data-go="${d[0]}">${d[1]}</button>`;
            root.querySelector(far ? '.sp-far' : '.sp-sol').appendChild(li);
        });
        ui.btn.addEventListener('click', () => (ui.panel.hidden ? openDest() : closeDest()));
        ui.panel.addEventListener('click', e => {
            const b = e.target.closest('[data-go]');
            if (!b) return;
            closeDest();
            jumpTo(b.dataset.go);
        });
        addEventListener('keydown', e => { if (e.key === 'Escape') closeDest(); });
    }
    function openDest() { ui.panel.hidden = false; ui.btn.setAttribute('aria-expanded', 'true'); Sound.hover && Sound.hover(3); }
    function closeDest() { if (!ui.panel) return; ui.panel.hidden = true; ui.btn.setAttribute('aria-expanded', 'false'); }

    // which name to show: wherever you're headed, or whatever you're close to
    let labelT = 0;
    function updateLabel(dt) {
        if ((labelT -= dt) > 0) return;
        labelT = 0.25;
        let pick = null;
        if (S.jump) {
            const b = byId[S.jump.id];
            pick = b ? b : { id: S.jump.id, ...BEYOND[S.jump.id] };
        } else {
            // whatever looks biggest near the middle of the view (and close enough to matter)
            let best = 0;
            const f = forward();
            bodies.forEach(b => {
                if (b.sys === 'acen' && b.id !== 'proxima') return;
                const v = sub(b.pos, cam.pos), d = len(v), lim = b.kind === 0 ? 6 : b.kind === 19 ? 30 : 16;
                if (d / b.R > lim) return;
                const c = Math.max(0, dot(v, f) / d);
                const score = (b.R / d) * Math.pow(c, 4);
                if (score > best) { best = score; pick = b; }
            });
            const dSun = len(cam.pos);
            if (!pick) {
                if (len(sub(cam.pos, mul(ACEN.dir, ACEN.dist))) < 3500) pick = { id: 'acen', ...BEYOND.acen };
                else if (len(sub(cam.pos, mul(ORION.dir, ORION.dist))) < ORION.R * 2.2) pick = { id: 'orion', ...BEYOND.orion };
                else if (len(sub(cam.pos, M31_C)) < M31.R * 4) pick = { id: 'andromeda', ...BEYOND.andromeda };
                else if (dSun > MW.R * 0.9 && dSun < MW.R * 5) pick = { id: 'milkyway', ...BEYOND.milkyway };
            }
        }
        const id = pick ? pick.id : '';
        if (id === S.label) return;
        S.label = id;
        if (!pick) { ui.label.classList.remove('on'); return; }
        ui.label.classList.add('on');
        scramble(ui.name, pick.name, 500);
        ui.fact.textContent = pick.fact || '';
    }

    function rewind() {
        if (S && S.rewind == null) { S.rewind = S.t; S.jump = null; S.warp = 0; ui.root.hidden = true; closeDest(); ctl.id = null; ctl.flying = false; ctl.speed = 0; ui.hold.hidden = true; hideHint(); }
    }

    function stop() {
        S = null;
        canvas.classList.remove('on');
        if (ui.root) { ui.root.hidden = true; closeDest(); ui.label.classList.remove('on'); ui.hold.hidden = true; hideHint(); }
        ctl.id = null; ctl.flying = false; ctl.speed = 0;
    }

    /* pointer: the mouse steers by resting; a finger swipes to look and fly */
    /* ---------- flying ----------
       Drag (or swipe) to look around: you stay put. Hold still for a moment and the ring around your finger fills;
       then you fly. While holding, slide up to go faster and down to slow down; slide sideways to turn (you turn
       by as much as your finger moves, and fly straight on when it rests).
       Let go and you glide to a stop. On a keyboard: W to fly (Shift for faster), A/D or arrows to turn. */
    const HOLD = 0.6, STILL = 14;
    const ctl = { id: null, x: 0, y: 0, lx: 0, ly: 0, ax: 0, ay: 0, still: 0, flying: false, fx: 0, fy: 0, mult: 1, turn: 0, speed: 0, mouse: false };
    const keys = {};
    function fly(dt) {
        const now = performance.now();
        // the charge: holding still long enough starts the flight
        if (ctl.id != null && !ctl.flying && now - ctl.still >= HOLD * 1000) {
            ctl.flying = true; ctl.fx = ctl.x; ctl.fy = ctl.y; ctl.mult = 1; ctl.turn = 0;
            Sound.select && Sound.select();
            flownOnce = true; hideHint();
        }
        // the keyboard flies too
        const kFly = keys.KeyW || keys.ShiftW;
        const kTurn = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
        const kLook = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0);
        cam.yaw -= kTurn * 0.9 * dt;                 // A / left arrow turn left, D / right arrow turn right
        cam.pitch = Math.max(-1.3, Math.min(1.3, cam.pitch + kLook * 0.7 * dt));
        const ns = nearestSurface();
        const pace = Math.min(60, Math.max(0.5, ns.d * 0.05));          // slower near worlds, quicker through empty space
        const mult = ctl.flying ? ctl.mult : kFly ? (keys.Shift ? 6 : 2.5) : 0;
        const target = pace * mult;
        ctl.speed += (target - ctl.speed) * Math.min(1, dt * (target > ctl.speed ? 2.2 : 6));     // ease in; let go and glide to a quick stop
        if (target === 0 && ctl.speed < Math.max(0.02, pace * 0.03)) ctl.speed = 0;
        if (ctl.speed > 0) { cam.pos = add(cam.pos, mul(forward(), ctl.speed * dt)); keepOut(); }
        drawHold(now);
    }

    // the ring under your finger: fills while charging, glows with your speed while flying
    function drawHold(now) {
        const r = ui.hold;
        if (!r) return;
        const showCharge = ctl.id != null && !ctl.flying && now - ctl.still > 80;
        if (!showCharge && !ctl.flying) { if (!r.hidden) r.hidden = true; return; }
        r.hidden = false;
        r.style.transform = `translate3d(${ctl.x}px, ${ctl.y}px, 0)`;
        const k = ctl.flying ? 1 : Math.min(1, (now - ctl.still - 80) / (HOLD * 1000 - 80));
        ui.holdArc.style.strokeDashoffset = (1 - k) * 176;   // the arc's length in the ring's own units
        r.classList.toggle('fly', ctl.flying);
        ui.holdTxt.textContent = ctl.flying ? '\u00D7' + ctl.mult.toFixed(1) : '';
    }

    function canSteer(e) {
        return S && S.mode === 1 && S.t >= K.explore && S.rewind == null && !S.jump && !(e.target.closest && (e.target.closest('button') || e.target.closest('.sp-ui')));
    }
    function wire() {
        addEventListener('pointermove', e => {
            if (e.target.closest && e.target.closest('.sp-ui')) { aim.on = false; } else { aim.x = e.clientX / innerWidth; aim.y = 1 - e.clientY / innerHeight; aim.on = true; }
            if (ctl.id !== e.pointerId) return;
            const dx = e.clientX - ctl.lx, dy = e.clientY - ctl.ly;
            ctl.lx = ctl.x = e.clientX; ctl.ly = ctl.y = e.clientY;
            if (!ctl.flying) {
                // looking around: you turn the way your finger moves (right turns right, up looks up)
                const k = ctl.mouse ? 0.0032 : 0.0042;
                cam.yaw += dx * k;
                cam.pitch = Math.max(-1.3, Math.min(1.3, cam.pitch - dy * k * 0.8));
                // any real movement restarts the charge, so swiping never sends you off by accident
                if (Math.hypot(e.clientX - ctl.ax, e.clientY - ctl.ay) > STILL) { ctl.ax = e.clientX; ctl.ay = e.clientY; ctl.still = performance.now(); }
            } else {
                // flying: up is faster, down is slower, sideways steers
                const up = (ctl.fy - e.clientY) / innerHeight;
                ctl.mult = up >= 0 ? Math.min(8, 1 + up * 20) : Math.max(0.15, 1 + up * 3);
                // steering follows the finger: you turn by as much as it moves sideways, and when it rests you fly straight on
                cam.yaw += dx * (ctl.mouse ? 0.0022 : 0.003);
            }
        });
        addEventListener('pointerdown', e => {
            if (!canSteer(e) || ctl.id != null || (e.pointerType === 'mouse' && e.button !== 0)) return;
            ctl.id = e.pointerId; ctl.mouse = e.pointerType === 'mouse';
            ctl.x = ctl.lx = ctl.ax = e.clientX; ctl.y = ctl.ly = ctl.ay = e.clientY;
            ctl.still = performance.now(); ctl.flying = false;
            closeDest();
        });
        const end = e => { if (e.pointerId !== ctl.id) return; ctl.id = null; ctl.flying = false; ctl.turn = 0; };
        addEventListener('pointerup', end);
        addEventListener('pointercancel', end);
        addEventListener('pointerleave', () => { aim.on = false; });
        addEventListener('blur', () => { ctl.id = null; ctl.flying = false; for (const k in keys) keys[k] = false; });
        addEventListener('keydown', e => {
            if (!S || S.mode !== 1 || e.target.closest && e.target.closest('input, textarea')) return;
            if (['KeyW', 'KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) { keys[e.code] = true; e.preventDefault(); if (e.code === 'KeyW') { flownOnce = true; hideHint(); } }
            keys.Shift = e.shiftKey;
        });
        addEventListener('keyup', e => { keys[e.code] = false; keys.Shift = e.shiftKey; });
        addEventListener('resize', () => { if (S) resize(); });
    }

    // a one-line hint the first time you arrive, gone once you've flown
    let hintTimer = 0, flownOnce = false;
    function showHint() {
        if (flownOnce || !ui.hint) return;
        const touch = matchMedia('(hover: none)').matches;
        ui.hint.textContent = touch ? 'Swipe to look around \u00B7 Hold still to fly \u00B7 Slide up to speed up \u00B7 Let go to stop'
                                    : 'Drag to look around \u00B7 Hold still to fly \u00B7 Drag up to speed up \u00B7 Let go to stop \u00B7 or W, A, D';
        ui.hint.classList.add('on');
        clearTimeout(hintTimer);
        hintTimer = setTimeout(hideHint, 9000);
    }
    function hideHint() { if (ui.hint) ui.hint.classList.remove('on'); }

    if (/[?&]debug/.test(location.search)) window.SpaceDebug = { cam, bodies, byId, aim, jumpTo, goal, maps, ctl, hd, get S() { return S; } };   // for testing only
    return { init, warm, setQuality, get ready() { return ready; }, start, step, rewind, stop, capture, K, get active() { return !!S; }, get ok() { return ok; } };
})();
