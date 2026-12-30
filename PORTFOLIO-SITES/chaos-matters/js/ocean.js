/* ==========================================================
   Chaos Matters — ATLANTIS
   The screen floods slowly from the bottom. What's on it bobs
   and floats as the water reaches it, then drowns in blue as
   the water carries the visitor down into an endless ocean:
   sunlit reefs, kelp forests, schools of fish, jellyfish in the
   deep, a whale now and then, eroded stone, and once in a long
   while the wreck of a ship or a plane. Light pours down from
   the surface in shifting beams and caustics.
   One fragment shader draws all of it.
   ========================================================== */

const Ocean = (() => {
    const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

    const FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uNoise;
uniform sampler2D uFrame;     // the home page at the moment the water came in
uniform sampler2D uDetail;    // the painted detail tile: relief, cells, caustic web, ridges
uniform vec2  uRes;
uniform float uTime;
uniform float uLevel;         // flood: the waterline, in screen heights from the bottom
uniform float uDrown;         // flood: how far the page has sunk into the blue (0..1)
uniform float uMix;           // 0 = the flooding page, 1 = the open ocean
uniform vec3  uCam;
uniform mat3  uRot;
uniform vec3  uSeed;
uniform vec4  uObj[6];        // stone and wrecks: position, size (0 = none)
uniform vec4  uObjQ[6];       // kind, hash, yaw, tilt
uniform vec4  uJelly[4];      // jellyfish: position, size
uniform vec4  uWhale;         // the big one: position, size
uniform vec4  uWhaleD;        // its heading (xyz) and stroke phase
uniform vec4  uRay;          // a manta ray: position, wingspan (0 = none)
uniform vec4  uRayD;         // its heading (xyz) and wingbeat phase
uniform vec4  uShark[2];     // sharks and dolphins: position, length (0 = none)
uniform float uSharkK[2];    // which: 0 grey reef shark, 1 hammerhead, 2 bottlenose dolphin
uniform vec4  uSharkD[2];    // their headings (xyz) and tail-beat phase
uniform vec3  uAura;
uniform float uVhs;
uniform float uRoll;
uniform float uStatic;
uniform vec4  uTurtle;       // a green sea turtle: position, size (0 = none)
uniform vec4  uTurtleD;      // its heading and stroke phase
uniform vec4  uSting;        // a stingray: position, size (0 = none)
uniform vec4  uStingD;       // its heading and ripple phase
uniform float uPick;         // 1: instead of colour, report what's at uPickUv (for the name tags)
uniform vec2  uPickUv;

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
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

/* ---------------- light in water ---------------- */
const vec3 ABS = vec3(0.042, 0.02, 0.015);           // red goes first, then green; blue travels furthest
const vec3 SUN = vec3(0.32, 0.92, 0.22);               // towards the sun (normalised below)
vec3 sunAt(float y) { return exp(min(y, 0.0) * vec3(0.015, 0.0085, 0.0065)) * 1.3; }   // dreamier than real water: warm light reaches the reef   // daylight left at depth y
vec3 waterTint(float y) {
    float k = exp(min(y, 0.0) * 0.012);
    vec3 deep = vec3(0.004, 0.02, 0.08), mid = vec3(0.015, 0.16, 0.42), shallow = vec3(0.10, 0.58, 0.72);
    return mix(deep, mix(mid, shallow, k * k), k);
}
// bright, shifting lines of light thrown by the waves above
float caustic(vec2 q, float t) {
    float a = noise3(vec3(q * 0.42, t * 0.35)), b = noise3(vec3(q * 0.42 * 1.31 + 5.0, t * 0.29 + 3.0));
    float l = 1.0 - smoothstep(0.0, 0.035, abs(a - b));
    float c = noise3(vec3(q * 0.9 + 9.0, t * 0.5)), d = noise3(vec3(q * 0.9 * 1.27 + 2.0, t * 0.43 + 7.0));
    return l * 0.55 + (1.0 - smoothstep(0.0, 0.03, abs(c - d))) * 0.35;
}
// the same light, from the painted web: two layers drifting across each other, where they cross it focuses
float causticW(vec2 q, float t) {
    float a = texture2D(uDetail, q * 0.055 + vec2(t * 0.011, t * 0.007)).b;
    float b = texture2D(uDetail, q * 0.071 + vec2(-t * 0.009, t * 0.012) + 0.37).b;
    return min(a, b) * 1.6 + a * b * 0.6;
}
vec3 causticRGB(vec2 q, float t) {      // a little rainbow at the edges, like light through a lens
    return vec3(causticW(q + vec2(0.05, 0.015), t), causticW(q, t), causticW(q - vec2(0.05, 0.015), t));
}

/* ---------------- the seabed ---------------- */
float sharedFloor(vec2 p) {     // the same sums of waves run in the page script, so we never swim through it
    float s = 0.5 + 0.5 * sin(p.x * 0.0041 + 1.7) * sin(p.y * 0.0036 + 0.4);
    return -40.0 + 10.0 * sin(p.x * 0.031 + 2.0 * sin(p.y * 0.017)) + 8.0 * sin(p.y * 0.027 + 1.3)
           + 14.0 * sin(p.x * 0.011) * sin(p.y * 0.013) - 70.0 * smoothstep(0.55, 0.95, s);
}
// the march only needs the broad shape (one noise read per step); the lighting uses the full relief
float floorM(vec2 p) { return sharedFloor(p) + (noise3(vec3(p * 0.09, 1.0)) - 0.5) * 3.75; }
float floorH(vec2 p) { return sharedFloor(p) + (fbm2o(vec3(p * 0.09, 1.0)) - 0.5) * 5.0; }

/* ---------------- shapes for stone and wrecks ---------------- */
float sdBox(vec3 p, vec3 b) { vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }
float sdCyl(vec3 p, float h, float r) { vec2 d = abs(vec2(length(p.xz), p.y)) - vec2(r, h); return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)); }
float sdCap(vec3 p, vec3 a, vec3 b, float r) { vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - r; }
float objSDF(vec3 p, vec4 Q) {
    float k = Q.x;
    if (k < 0.5) {                                      // a worn boulder, sometimes an arch
        float d = length(p * vec3(1.0, 1.35, 1.0)) - 1.0;
        d += (fbm2o(p * 2.2 + Q.y * 10.0) - 0.5) * 0.45;
        float hole = length(p.xy * vec2(1.0, 1.1) - vec2(0.0, -0.25)) - 0.52;
        if (Q.y > 0.5) d = max(d, -hole);
        return d * 0.7;
    }
    if (k < 1.5) {                                      // broken columns of a drowned temple
        float d = sdBox(p - vec3(0.0, -0.9, 0.0), vec3(1.3, 0.12, 0.8));
        d = min(d, sdCyl(p - vec3(-0.85, -0.25, 0.35), 0.62, 0.16));
        d = min(d, sdCyl(p - vec3(0.2, -0.55, 0.4), 0.32, 0.16));
        d = min(d, sdCyl(p - vec3(0.95, 0.05, -0.3), 0.92, 0.16));
        vec2 fl = rot(0.5) * (p.xy - vec2(0.2, -0.68));                    // a fallen drum of stone
        d = min(d, sdBox(vec3(fl, p.z + 0.35), vec3(0.75, 0.13, 0.13)));
        d += (noise3(p * 6.0) - 0.5) * 0.05;
        return d;
    }
    if (k < 2.5) {                                      // the wreck of a wooden ship, listing in the sand
        vec3 q = p;
        float w = 0.32 * (1.0 - sq(q.x / 1.05));
        float hull = sdBox(q - vec3(0.0, -0.05, 0.0), vec3(1.05, 0.22, max(w, 0.02)));
        hull = max(hull, -sdBox(q - vec3(0.0, 0.18, 0.0), vec3(0.98, 0.12, max(w - 0.05, 0.01))));   // open deck
        hull = max(hull, -(length(q - vec3(0.45, 0.0, 0.32)) - 0.22));                              // the hole that sank her
        float mast = sdCyl(q - vec3(-0.2, 0.5, 0.0), 0.55, 0.025);
        float mast2 = sdCap(q, vec3(0.45, 0.15, 0.0), vec3(0.95, 0.45, 0.25), 0.02);                // a snapped mast
        return min(hull, min(mast, mast2)) + (noise3(p * 9.0) - 0.5) * 0.02;
    }
    // a plane that ditched long ago, half in the sand
    float body = sdCap(p, vec3(-1.0, 0.0, 0.0), vec3(0.95, 0.05, 0.0), 0.13);
    float wing = sdBox(p - vec3(0.05, -0.02, 0.0), vec3(0.17, 0.025, 1.05));
    wing = max(wing, -(length(p - vec3(0.05, 0.0, 0.85)) - 0.2));                                    // a wing tip torn away
    float tail = sdBox(p - vec3(-0.92, 0.12, 0.0), vec3(0.08, 0.17, 0.02));
    float stab = sdBox(p - vec3(-0.92, 0.04, 0.0), vec3(0.07, 0.015, 0.32));
    return min(min(body, wing), min(tail, stab)) + (noise3(p * 10.0) - 0.5) * 0.015;
}

/* ---------------- the ocean ---------------- */
/* ---------------- sea life: shapes drawn in flat planes (fins, blades, fans are thin, so this is both right and cheap) ---------------- */
// a fish's fins and tail, in the plane through its middle: q.x runs nose (+) to tail (-), q.y is up; body half-length L, half-height H
float finMask(vec2 q, float sp, vec3 bs, out float rays) {
    float L = bs.z, H = bs.y, z = q.x, y = q.y;
    float top = H * sqrt(max(1.0 - sq(z / L), 0.0));
    float m = 0.0;
    rays = 0.0;
    float tz = (-L * 0.8 - z) / (L * 0.8);                       // the tail: 0 at its root, 1 at its tip
    if (tz > 0.0 && tz < 1.0) {
        float hh = H * (0.22 + (sp > 2.5 && sp < 3.5 ? 1.0 : 0.9) * tz);
        float ay = abs(y) / hh;
        if (sp < 0.5 || (sp > 1.5 && sp < 2.5)) m = step(ay, 1.0) * (1.0 - step(0.5, tz) * step(ay, (tz - 0.5) * 1.7));   // forked
        else if (sp < 1.5) m = step(ay, 1.0) * step(tz, 0.78 + 0.22 * ay * ay);                                         // crescent
        else if (sp < 3.5) m = step(length(vec2(tz * 0.95, y / (H * 1.15))), 1.0);                                       // rounded fan
        else m = step(ay, 1.0) * step(tz, 0.62 + 0.38 * ay);                                                             // a lyre
        rays = tz;
    }
    // dorsal fin along the back, anal fin along the belly
    float span = smoothstep(-L * 0.75, -L * 0.25, z) * smoothstep(L * 0.45, L * 0.05, z);
    if (sp > 3.5) span = smoothstep(-L * 1.9, -L * 0.4, z) * smoothstep(L * 0.55, L * 0.0, z);        // angelfish fins trail far back
    float fh = sp < 0.5 ? 0.3 : sp < 1.5 ? 0.55 : sp < 2.5 ? 0.32 : sp < 3.5 ? 0.42 : 1.5;
    float over = (abs(y) - top * 0.9) / (H * fh * (y > 0.0 ? 1.0 : 0.8));
    if (over > 0.0 && over < span) { m = 1.0; rays = over; }
    return m;
}

// is a point inside a triangle (fins are triangles, more or less)
float inTri(vec2 p, vec2 a, vec2 b, vec2 c) {
    vec2 v0 = c - a, v1 = b - a, v2 = p - a;
    float d00 = dot(v0, v0), d01 = dot(v0, v1), d11 = dot(v1, v1), d20 = dot(v2, v0), d21 = dot(v2, v1);
    float den = d00 * d11 - d01 * d01;
    float v = (d11 * d20 - d01 * d21) / den, w = (d00 * d21 - d01 * d20) / den;
    return step(0.0, v) * step(0.0, w) * step(v + w, 1.0);
}

// a manta ray's outline (x is distance out along the wing, z runs head to tail, both in wingspans)
float mantaMask(vec2 q) {
    float x = abs(q.x), z = q.y;
    if (x > 1.0) return 0.0;
    float zf = 0.35 - 0.45 * pow(x, 1.3), zb = -0.42 + 0.32 * pow(x, 0.75);
    float m = step(zb, z) * step(z, zf);
    m = max(m, step(0.06, x) * step(x, 0.15) * step(0.33, z) * step(z, 0.46));       // the two horn-like fins by its mouth
    m = max(m, step(x, 0.012) * step(-1.05, z) * step(z, -0.4));                         // the whip of a tail
    return m;
}

// what the nearest thing on the ray is (see the list in the page script), and how far away
float gPick, gPickT;

vec3 ocean(vec3 ro, vec3 rd, vec2 uv) {
    gPick = 0.0; gPickT = 1e9;
    float t = uTime;
    vec3 L = normalize(SUN);
    const float TMAX = 110.0;

    // the water itself, brighter looking up toward the light
    float up = rd.y * 0.5 + 0.5;
    vec3 bgW = waterTint(ro.y + rd.y * 25.0) * (0.5 + 1.1 * up * up) * mix(vec3(1.0), sunAt(ro.y), 0.4);
    bgW += vec3(0.25, 0.55, 0.5) * pow(max(dot(rd, L), 0.0), 6.0) * sunAt(ro.y) * 0.6;          // the glow toward the sun

    // seabed: march the height field
    float tHit = TMAX, kind = 0.0;
    float tt = 0.6;
    const float TOP = -6.0;                                         // nothing on the seabed rises above this
    if (ro.y > TOP && rd.y < 0.0) tt = max(tt, (TOP - ro.y) / rd.y);  // looking down from above it: skip the empty water
    for (int i = 0; i < 44; i++) {
        vec3 p = ro + rd * tt;
        if (rd.y > 0.0 && p.y > TOP) break;                           // heading up past it: nothing left to hit
        float h = p.y - floorM(p.xz);
        if (h < 0.02 * tt) { kind = 1.0; tHit = tt; break; }
        tt += max(h * 0.55, 0.12 + tt * 0.012);
        if (tt > TMAX) break;
    }

    // kelp forests and sea fans: at most one per 9-unit cell, found by stepping through the cells the ray crosses.
    // Kelp is a stalk with leafy blades; a fan is a lacy half-disc standing on the reef. Both are thin, so each is one flat shape.
    const float KC = 9.0;
    vec2 cell = floor(ro.xz / KC), stp = sign(rd.xz + 1e-6);
    vec2 rdz = abs(rd.xz) + 1e-5;
    vec2 tNext = ((cell + max(stp, 0.0)) * KC - ro.xz) / (rd.xz + stp * 1e-5);
    vec2 tDel = KC / rdz;
    float kelpT = 1e9, kelpH = 0.0, kelpK = 0.0; vec3 kelpN = vec3(0.0); vec2 kelpQ = vec2(0.0);
    for (int i = 0; i < 12; i++) {
        vec3 hh = hash33(vec3(cell, 3.0) + uSeed * 7.0);
        float forest = smoothstep(0.58, 0.74, noise3(vec3(cell * 0.07, 2.0)));
        bool isKelp = hh.x < forest * 0.7;
        vec2 c = (cell + 0.2 + 0.6 * hh.yz) * KC;
        // a fan needs a reef; only the cells that could hold one look the reef up
        bool isFan = !isKelp && hh.x > 0.55 && hh.x > 1.0 - smoothstep(0.45, 0.6, noise3(vec3(c * 0.045, 6.0))) * 0.45;
        float ang = hh.z * 6.2832;
        vec2 nk = vec2(cos(ang), sin(ang)), tk = vec2(-nk.y, nk.x);
        float dn = dot(rd.xz, nk);
        if ((isKelp || isFan) && abs(dn) > 1e-3) {
            // quick check: where the ray crosses the plant's plane, is it anywhere near the plant?
            float th0 = dot(c - ro.xz, nk) / dn;
            float reach = isKelp ? 2.6 : 3.6;
            if (th0 > -reach && th0 < min(tHit, kelpT) + reach && abs(dot(ro.xz + rd.xz * th0 - c, tk)) < reach) {
            float base = sharedFloor(c) - (isKelp ? 1.0 : 0.3);
            float height = isKelp ? 14.0 + 22.0 * hh.y : 1.6 + 1.8 * hh.y;
                float yG = ro.y, th = -1.0;
                vec2 sway = vec2(0.0);
                for (int k = 0; k < 2; k++) {               // a second pass corrects for the sway at the height we hit
                    float rel = clamp((yG - base) / height, 0.0, 1.0);
                    sway = vec2(sin(t * 0.7 + hh.z * 9.0 + yG * 0.18), cos(t * 0.55 + hh.y * 7.0 + yG * 0.14)) * (isKelp ? 1.1 : 0.12) * rel;
                    th = dot(c + sway - ro.xz, nk) / dn;
                    yG = ro.y + rd.y * th;
                }
                if (th > 0.0 && th < kelpT && th < tHit && yG > base && yG < base + height) {
                    vec2 P2 = ro.xz + rd.xz * th - c - sway;
                    float u = dot(P2, tk), yy = yG - base;
                    float m = 0.0;
                    vec2 qq = vec2(-1.0, yy);
                    if (isKelp) {
                        m = step(abs(u), 0.07);                                 // the stalk
                        // leafy blades, alternating sides, angled up from the stalk, their edges ruffled
                        for (int j = 0; j < 2; j++) {
                            if (abs(u) > 1.25) break;                       // too far out for any leaf to reach
                            float jj = floor(yy / 1.25) - float(j);
                            float yj = (jj + 0.5) * 1.25, side = mod(jj, 2.0) * 2.0 - 1.0;
                            vec2 lq = vec2(u * side, yy - yj);
                            lq = vec2(lq.x * 0.8 + lq.y * 0.6, -lq.x * 0.6 + lq.y * 0.8) - vec2(0.72, 0.0);
                            float rr = length(lq / vec2(0.72, 0.17 + 0.03 * sin(lq.x * 22.0 + jj)));
                            if (rr < 1.0 && jj >= 1.0) { m = 1.0; qq = lq; }
                            if (jj >= 1.0 && length((vec2(u * side, yy - yj) - vec2(0.13, 0.06)) / vec2(0.1, 0.075)) < 1.0) { m = 1.0; qq = vec2(-2.0, 0.0); }   // a gas bladder
                        }
                    } else {
                        // a sea fan: a lacy half-disc of branches
                        float r = length(vec2(u, yy)) / height;
                        if (r < 1.0) {
                            float web = texture2D(uDetail, vec2(u, yy) * 0.23 + hh.xy).b;
                            m = step(0.38, web + (1.0 - r) * 0.15) * step(r, 0.97);
                            qq = vec2(r, web);
                        }
                    }
                    if (m > 0.5) { kelpT = th; kelpH = hh.x + hh.y; kelpK = isKelp ? 2.0 : 4.0; kelpQ = qq; kelpN = normalize(vec3(nk.x, 0.0, nk.y) * -sign(dn)); }
                }
            }
        }
        if (min(tNext.x, tNext.y) > min(tHit, kelpT)) break;
        if (tNext.x < tNext.y) { tNext.x += tDel.x; cell.x += stp.x; } else { tNext.y += tDel.y; cell.y += stp.y; }
    }
    if (kelpT < tHit) { tHit = kelpT; kind = kelpK; }

    // stone, temples and the rare wreck: sphere-traced only where the ray meets their bounds
    vec3 objP = vec3(0.0); vec4 objQ = vec4(0.0); float objS = 1.0;
    for (int i = 0; i < 6; i++) {
        vec4 O = uObj[i];
        if (O.w <= 0.0) continue;
        vec3 oc = ro - O.xyz;
        float bR = O.w * 1.6, b = dot(oc, rd), c = dot(oc, oc) - bR * bR, h = b * b - c;
        if (h < 0.0) continue;
        float t0 = max(-b - sqrt(h), 0.0), t1 = -b + sqrt(h);
        if (t0 > tHit) continue;
        vec4 Q = uObjQ[i];
        mat2 yr = rot(Q.z);
        float s = t0;
        for (int j = 0; j < 28; j++) {
            vec3 lp = (ro + rd * s - O.xyz) / O.w;
            lp.xz = yr * lp.xz;
            lp.xy = rot(Q.w) * lp.xy;
            float d = objSDF(lp, Q) * O.w;
            if (d < 0.004 * s) {
                if (s < tHit) { tHit = s; kind = 3.0; objP = O.xyz; objQ = Q; objS = O.w; }
                break;
            }
            s += d;
            if (s > t1 || s > tHit) break;
        }
    }

    // shade what we hit
    vec3 p = ro + rd * tHit;
    vec3 col = bgW;
    if (kind > 0.5) {
        vec3 N, base;
        float pk = 0.0;
        float e = 0.08 + tHit * 0.004;
        if (kind < 1.5) {
            float h0 = floorH(p.xz);                                     // the slope from three height samples
            N = normalize(vec3(h0 - floorH(p.xz + vec2(e, 0.0)), e, h0 - floorH(p.xz + vec2(0.0, e))));
            float fineK = 1.0 - smoothstep(22.0, 65.0, tHit);           // fine detail fades with distance, so nothing shimmers
            vec4 D1 = texture2D(uDetail, p.xz * 0.04);                  // a 25-unit tile
            vec4 D2 = texture2D(uDetail, p.xz * 0.21 + 0.31);           // a 5-unit tile
            float n1 = D1.r, n2 = D2.r, n3 = noise3(vec3(p.xz * 2.2, 1.0));
            // rock where the ground is steep or the relief rises, sand everywhere else
            float rocky = smoothstep(0.52, 0.68, n1 + (1.0 - N.y) * 0.9 + (D1.a - 0.5) * 0.3);
            pk = rocky > 0.6 ? 2.0 : 1.0;
            // sand ripples, combed into lines by the current
            float ra = 0.6 + n1 * 1.4;
            vec2 rdir = vec2(cos(ra), sin(ra));
            float ph = dot(p.xz, rdir) * 2.6 + n1 * 9.0 + D2.r * 2.0;
            N.xz -= rdir * cos(ph) * 0.2 * (1.0 - rocky) * fineK;
            vec3 sand = mix(vec3(0.62, 0.55, 0.42), vec3(0.8, 0.72, 0.56), n2) * (0.92 + 0.12 * sin(ph));
            sand *= 0.9 + 0.2 * texture2D(uDetail, p.xz * 1.1).r * fineK;          // grain
            // rock: bumpy, cracked and cobbled, with pebbles gathered at its edges
            float tone = texture2D(uDetail, p.xz * 0.5 + 0.13).r;
            vec3 rock = mix(vec3(0.26, 0.25, 0.27), vec3(0.44, 0.39, 0.33), D2.r) * (0.75 + 0.45 * mix(0.5, tone, fineK));
            N.xz += (vec2(D2.r, tone) - 0.5) * 0.8 * rocky * fineK;
            base = mix(sand, rock, rocky);
            float peb = smoothstep(0.3, 0.12, D2.g) * smoothstep(0.15, 0.5, rocky) * (1.0 - smoothstep(0.6, 0.9, rocky));
            base = mix(base, vec3(0.52, 0.48, 0.43) * (0.75 + 0.5 * D2.r), peb * fineK);
            float reef = smoothstep(0.40, 0.58, noise3(vec3(p.xz * 0.045, 6.0))) * smoothstep(-85.0, -30.0, p.y);
            float b0 = noise3(vec3(p.xz * 0.7, 2.0));
            float blob = smoothstep(0.55, 0.72, b0 + n3 * 0.25);
            float cm = reef * blob;
            vec3 coral = vec3(0.0);
            if (reef > 0.01) {          // only reefs pay for coral
                // each clump is a mound: tilt the light across it and shade its foot
                float bx = noise3(vec3((p.xz + vec2(0.25, 0.0)) * 0.7, 2.0)), bz = noise3(vec3((p.xz + vec2(0.0, 0.25)) * 0.7, 2.0));
                N.xz -= vec2(bx - b0, bz - b0) * 9.0 * reef * smoothstep(0.45, 0.62, b0 + n3 * 0.25);
                base *= 1.0 - 0.35 * reef * smoothstep(0.45, 0.58, b0 + n3 * 0.25) * (1.0 - blob);
                if (cm > 0.001) {
                    // each clump of coral takes one colour from the reef's palette, blended softly at the edges
                    float c1 = noise3(vec3(p.xz * 0.28, 8.0)), c2 = noise3(vec3(p.xz * 0.28 + 31.0, 5.0));
                    vec3 pinkC = mix(vec3(1.0, 0.36, 0.46), vec3(1.0, 0.58, 0.36), n3);
                    vec3 violetC = mix(vec3(0.6, 0.38, 0.95), vec3(0.88, 0.5, 0.9), n1);
                    vec3 tealC = mix(vec3(0.2, 0.82, 0.72), vec3(0.45, 0.9, 0.55), n3);
                    vec3 goldC = mix(vec3(1.0, 0.8, 0.32), vec3(1.0, 0.55, 0.22), n1);
                    coral = mix(mix(pinkC, violetC, smoothstep(0.42, 0.58, c1)), mix(goldC, tealC, smoothstep(0.42, 0.58, c1)), smoothstep(0.45, 0.6, c2)) * 1.55;
                    base = mix(base, coral, cm);
                }
            }
            if (cm > 0.05) {
                float knob = noise3(vec3(p.xz * 3.5, p.y * 3.5));
                float polyp = smoothstep(0.08, 0.5, texture2D(uDetail, p.xz * 0.55 + 0.7).g);     // a skin of tiny polyps
                N = normalize(N + vec3(knob - 0.5, 0.0, noise3(vec3(p.zx * 3.5, 7.0)) - 0.5) * 1.4 * cm);
                base *= (0.75 + 0.5 * knob) * mix(1.0, 0.55 + 0.6 * polyp, cm * fineK);
                base += coral * (1.0 - polyp) * 0.22 * cm * fineK;                                  // their open mouths catch the light
                float ctype = noise3(vec3(p.xz * 0.12, 21.0));
                if (cm > 0.4) pk = ctype < 0.42 ? 4.0 : ctype > 0.62 ? 5.0 : 3.0;
                if (ctype < 0.42) {                     // brain coral: deep winding grooves
                    float g = abs(sin(noise3(vec3(p.xz * 2.6, 3.0)) * 28.0));
                    base *= mix(1.0, 0.5 + 0.65 * smoothstep(0.1, 0.6, g), cm * fineK);
                } else if (ctype > 0.62) {              // staghorn: branching ridges
                    float r = 1.0 - abs(noise3(vec3(p.xz * 1.8, 5.0)) * 2.0 - 1.0);
                    base *= mix(1.0, 0.5 + 0.8 * smoothstep(0.6, 0.95, r), cm * fineK);
                    N.xz += (vec2(noise3(vec3(p.xz * 1.8 + 0.3, 5.0)), noise3(vec3(p.xz * 1.8, 5.3))) - 0.5) * 0.8 * cm * fineK;
                }
            }
            float grass = smoothstep(0.55, 0.7, noise3(vec3(p.xz * 0.06, 12.0))) * (1.0 - reef) * smoothstep(0.85, 0.95, N.y);
            base = mix(base, mix(vec3(0.15, 0.38, 0.12), vec3(0.32, 0.48, 0.16), n3), grass * smoothstep(0.35, 0.7, n2));
            if (grass * smoothstep(0.35, 0.7, n2) > 0.5) pk = 8.0;
            base *= 0.85 + 0.3 * n3;
            base *= mix(1.0, 0.6 + 0.4 * (1.0 - smoothstep(0.3, 0.65, D2.g)), rocky * fineK);   // shade in the gaps between stones
            // sea urchins on the rocks, small shells on the sand
            {
                vec2 uq = p.xz * 0.8, uid = floor(uq);
                vec3 uh = hash33(vec3(uid, 4.0) + uSeed);
                if (uh.x > 0.9 && fineK > 0.0) {
                    vec2 d = (fract(uq) - 0.3 - 0.4 * uh.yz) / (rocky > 0.4 ? 0.12 : 0.06);
                    float r = length(d), a = atan(d.y, d.x);
                    if (rocky > 0.4) {
                        float sp = 0.45 + 0.55 * pow(0.5 + 0.5 * cos(a * 18.0 + uh.y * 9.0), 6.0);
                        float um = smoothstep(sp, sp - 0.1, r);
                        if (um > 0.5) pk = 7.0;
                        base = mix(base, mix(vec3(0.1, 0.04, 0.16), vec3(0.4, 0.2, 0.45), smoothstep(0.4, 0.0, r)), um * fineK);
                        N.xz += d / max(r, 0.05) * 0.4 * um * fineK;
                    } else if (uh.x > 0.96) {
                        float sh = smoothstep(1.0, 0.9, r) * (0.8 + 0.2 * sin(a * 9.0 + r * 12.0));
                        base = mix(base, vec3(0.95, 0.86, 0.72), sh * fineK * 0.9);
                    }
                }
            }
            // sea anemones on the reef: a ring of swaying tentacles with glowing tips
            {
                vec2 aq = p.xz * 0.35, aid = floor(aq);
                vec3 ah = hash33(vec3(aid, 13.0) + uSeed);
                if (ah.x > 0.9 && reef > 0.3 && fineK > 0.0) {
                    vec2 d = (fract(aq) - 0.3 - 0.4 * ah.yz) / 0.16;
                    float r = length(d);
                    if (r < 1.0) {
                        float a = atan(d.y, d.x);
                        float sway = sin(t * 1.4 + r * 5.0 + ah.y * 6.0) * 0.5;
                        float tent = pow(0.5 + 0.5 * cos(a * 26.0 + sway * (1.0 + r)), 3.0);
                        float am = smoothstep(1.0, 0.85, r) * mix(1.0, tent, smoothstep(0.25, 0.6, r));
                        vec3 ac = ah.z < 0.35 ? vec3(0.95, 0.4, 0.7) : ah.z < 0.7 ? vec3(0.5, 0.95, 0.55) : vec3(0.75, 0.55, 1.0);
                        vec3 an = mix(ac * 0.5, ac * 1.4, smoothstep(0.5, 1.0, r) * tent);        // brighter toward the tips
                        an = mix(an, vec3(0.95, 0.85, 0.6), smoothstep(0.18, 0.05, r));            // the mouth
                        base = mix(base, an, am * fineK);
                        N.xz += d / max(r, 0.05) * 0.35 * am * fineK;
                        if (am > 0.5) pk = 9.0;
                    }
                }
            }
            // starfish on the sand and the rocks
            {
                vec2 sq0 = p.xz * 0.55, sid = floor(sq0);
                vec3 sh3 = hash33(vec3(sid, 9.0) + uSeed);
                if (sh3.x > 0.94 && fineK > 0.0 && cm < 0.3) {
                    vec2 d = (fract(sq0) - 0.25 - 0.5 * sh3.yz) / 0.16;
                    float r = length(d), a = atan(d.y, d.x) + sh3.y * 6.28;
                    float arm = 0.32 + 0.68 * pow(0.5 + 0.5 * cos(a * 5.0), 2.2);
                    float sm = smoothstep(arm, arm - 0.08, r);
                    if (sm > 0.5) pk = 6.0;
                    if (sm > 0.0) {
                        vec3 sc = sh3.z < 0.4 ? vec3(1.0, 0.42, 0.15) : sh3.z < 0.75 ? vec3(0.9, 0.2, 0.25) : vec3(0.55, 0.3, 0.8);
                        sc *= 0.85 + 0.15 * step(0.5, fract(r * 9.0 + a)) + 0.2 * (1.0 - r / arm);     // a bumpy skin
                        base = mix(base, sc * 1.25, sm * fineK);
                        N.xz += d / max(r, 0.05) * 0.35 * sm * fineK * (r / arm);
                    }
                }
            }
            N = normalize(N);
        } else if (kind < 2.5) {
            // kelp: an olive-gold stalk and leafy blades with a bright midrib, lit through by the sun
            N = kelpN;
            vec3 kc = mix(vec3(0.42, 0.45, 0.1), vec3(0.66, 0.5, 0.14), fract(kelpH));
            if (kelpQ.x < -1.5) base = vec3(0.75, 0.55, 0.18) * 1.1;          // the glossy gas bladder that keeps the blade afloat
            else if (kelpQ.x < -0.5) base = kc * 0.55;
            else {
                float along = kelpQ.x / 0.72;
                float vein = exp(-sq(kelpQ.y / 0.018)) * 0.35 + (0.5 + 0.5 * sin(along * 30.0 + kelpQ.y * 60.0)) * 0.08;
                base = kc * (0.75 + vein + 0.25 * (1.0 - abs(along)));
                base = mix(base, base * vec3(0.55, 0.45, 0.2), smoothstep(0.7, 0.8, noise3(p * vec3(3.0, 1.2, 3.0) + kelpH * 9.0)) * 0.5);
                N = normalize(N + vec3(0.0, 0.25 * sin(along * 9.0), 0.0));
            }
        } else if (kind > 3.5) {
            // a sea fan: purple, crimson, orange or gold, its branches thicker toward the foot
            N = kelpN;
            float fh = fract(kelpH * 3.7);
            vec3 fc = fh < 0.3 ? vec3(0.62, 0.22, 0.85) : fh < 0.55 ? vec3(0.9, 0.18, 0.3) : fh < 0.8 ? vec3(1.0, 0.5, 0.15) : vec3(1.0, 0.82, 0.25);
            base = fc * (0.65 + 0.5 * kelpQ.y) * (0.8 + 0.3 * (1.0 - kelpQ.x)) * 1.3;
        } else {
            vec3 lp = (p - objP) / objS;
            lp.xz = rot(objQ.z) * lp.xz; lp.xy = rot(objQ.w) * lp.xy;
            vec2 ee = vec2(0.01, 0.0);
            vec3 nl = normalize(vec3(objSDF(lp + ee.xyy, objQ) - objSDF(lp - ee.xyy, objQ), objSDF(lp + ee.yxy, objQ) - objSDF(lp - ee.yxy, objQ), objSDF(lp + ee.yyx, objQ) - objSDF(lp - ee.yyx, objQ)));
            nl.xy = rot(-objQ.w) * nl.xy; nl.xz = rot(-objQ.z) * nl.xz;
            N = nl;
            float m = fbm3(p * 1.3);
            vec3 mat = objQ.x < 0.5 ? vec3(0.36, 0.33, 0.30) : objQ.x < 1.5 ? vec3(0.72, 0.68, 0.58) : objQ.x < 2.5 ? vec3(0.30, 0.20, 0.12) : vec3(0.42, 0.44, 0.46);
            // moss and weed take over everything facing up, and rust and coral creep over the rest
            vec3 moss = mix(vec3(0.16, 0.32, 0.12), vec3(0.32, 0.42, 0.14), m);
            base = mix(mat * (0.7 + 0.5 * m), moss, smoothstep(0.1, 0.7, N.y + m * 0.5 - 0.2));
            base = mix(base, vec3(0.62, 0.30, 0.16), smoothstep(0.62, 0.72, m) * step(2.5, objQ.x));
            base = mix(base, vec3(0.9, 0.45, 0.5), smoothstep(0.7, 0.78, noise3(p * 3.0)) * 0.7);
            base = mix(base, vec3(1.0, 0.55, 0.12), smoothstep(0.74, 0.8, noise3(p * 2.2 + 11.0)) * 0.8);         // orange sponges
            base = mix(base, vec3(0.55, 0.25, 0.6), smoothstep(0.6, 0.72, noise3(p * 6.0 + 5.0)) * 0.35 * (1.0 - N.y));   // purple algae on the sides
        }
        // daylight from above, scattered and patterned by the waves
        float diff = max(dot(N, L), 0.0) * 0.8 + 0.25 * (N.y * 0.5 + 0.5);
        vec2 cq = p.xz + L.xz / L.y * (-p.y);
        vec3 cau = causticRGB(cq, t) * smoothstep(-95.0, -8.0, p.y) * max(N.y, 0.0);
        vec3 lit = base * sunAt(p.y) * (diff * 1.15 + cau * 1.2) + base * waterTint(p.y) * 0.5;
        if (kind > 1.5 && (kind < 2.5 || kind > 3.5)) lit += base * vec3(1.1, 1.2, 0.5) * (0.35 + 0.9 * pow(max(dot(rd, L), 0.0), 2.0)) * sunAt(p.y) * 0.8;   // light glowing through the blades   // light through the blades
        // the water between us and it
        vec3 tr = exp(-ABS * tHit * (1.0 + 0.6 * smoothstep(-20.0, -140.0, ro.y)));
        col = lit * tr + bgW * (1.0 - tr);
        gPick = kind < 1.5 ? pk : kind < 2.5 ? 10.0 : kind > 3.5 ? 11.0 : 12.0 + objQ.x; gPickT = tHit;
        if (kind < 1.5) col = mix(col, bgW, smoothstep(TMAX * 0.7, TMAX, tHit));
    }

    // the surface seen from below: a bright window to the sky, a silver mirror around it
    if (rd.y > 0.0) {
        float ts = -ro.y / rd.y;
        if (ts < tHit) {
            vec2 sp = ro.xz + rd.xz * ts;
            vec2 wv = vec2(noise3(vec3(sp * 0.25, t * 0.5)), noise3(vec3(sp * 0.25 + 7.0, t * 0.45))) - 0.5;
            float cw = rd.y + (wv.x + wv.y) * 0.12;
            float window = smoothstep(0.62, 0.72, cw);
            vec3 sky = mix(vec3(0.55, 0.85, 0.95), vec3(1.0, 0.98, 0.9), pow(max(dot(normalize(rd + vec3(wv.x, 0.0, wv.y) * 0.25), L), 0.0), 24.0));
            vec3 mirror = waterTint(-8.0) * (0.7 + 0.35 * caustic(sp * 0.6, t));
            sky += vec3(1.0, 0.96, 0.85) * pow(max(dot(normalize(rd + vec3(wv.x, 0.0, wv.y) * 0.2), L), 0.0), 700.0) * 5.0;   // the sun itself
            vec3 sc = mix(mirror, sky * 1.6, window);
            vec3 tr = exp(-ABS * ts);
            col = sc * tr + col * 0.15 * (1.0 - tr) + bgW * (1.0 - tr) * 0.85;
        }
    }

    // shafts of sunlight: the wave pattern above, projected down through the water
    {
        float shafts = 0.0;
        float lim = min(tHit, 46.0);
        for (int i = 0; i < 6; i++) {
            float s = (float(i) + 0.25 + 0.5 * hash(gl_FragCoord.xy)) / 6.0 * lim;
            vec3 q = ro + rd * s;
            vec2 sq2 = q.xz + L.xz / L.y * (-q.y);
            float beam = smoothstep(0.35, 0.85, texture2D(uDetail, sq2 * 0.0112 + vec2(t * 0.0009, t * 0.0006)).r * 0.75 + texture2D(uDetail, sq2 * 0.029 + vec2(0.5 - t * 0.0016, t * 0.0011)).r * 0.5);
            shafts += beam * exp(min(q.y, 0.0) * 0.03) * exp(-s * 0.03);
        }
        col += vec3(0.6, 0.9, 0.92) * shafts / 6.0 * (0.3 + 0.9 * pow(max(dot(rd, L), 0.0), 2.0)) * 0.9;
    }

    // schools of fish in the nearest cells: five kinds, each a body with real fins and a tail that beats
    {
        const float FC = 12.0;
        vec3 fc0 = floor(ro / FC - 0.5);
        for (int ix = 0; ix <= 1; ix++)
        for (int iy = 0; iy <= 1; iy++)
        for (int iz = 0; iz <= 1; iz++) {
            vec3 id = fc0 + vec3(float(ix), float(iy), float(iz));
            vec3 h = hash33(id * 1.3 + uSeed * 3.0);
            if (h.x < 0.3) continue;
            vec3 cen = (id + 0.5) * FC + (h - 0.5) * 5.0;
            if (cen.y > -2.0) continue;
            { vec3 oc = ro - cen; float b = dot(oc, rd), c = dot(oc, oc) - 36.0; if (b * b - c < 0.0 || -b - sqrt(max(b * b - c, 0.0)) > tHit) continue; }
            if (cen.y < sharedFloor(cen.xz) + 3.0) continue;              // (checked last: it's the costly one)
            // 0 silver sardines, 1 yellow tangs, 2 blue tangs, 3 clownfish, 4 angelfish; bs = half-width, half-height, half-length
            float sp = floor(h.y * 5.0);
            vec3 bs = sp < 0.5 ? vec3(0.06, 0.09, 0.34) : sp < 1.5 ? vec3(0.05, 0.2, 0.27) : sp < 2.5 ? vec3(0.065, 0.15, 0.3) : sp < 3.5 ? vec3(0.085, 0.13, 0.28) : vec3(0.045, 0.24, 0.22);
            float scale = sp < 0.5 ? 0.7 : 0.95 + 0.4 * h.x;
            float spd = (sp < 0.5 ? 0.42 : 0.22) + 0.12 * h.z, ph = h.z * 6.28;
            for (int f = 0; f < 8; f++) {
                float ff = float(f);
                vec3 o = hash33(id + ff * 17.3) - 0.5;
                float a = t * spd + ph + ff * (sp < 0.5 ? 0.22 : 0.35) + o.x * 2.0;
                float rr = 2.2 + 1.6 * o.y;
                vec3 fp = cen + vec3(cos(a) * rr, o.z * 2.0 + sin(a * 1.7) * 0.4, sin(a) * rr);
                vec3 fw = normalize(vec3(-sin(a), 0.1 * cos(a * 1.7), cos(a)));
                vec3 fr = normalize(cross(vec3(0.0, 1.0, 0.0), fw)), fu = cross(fw, fr);
                vec3 oc = ro - fp;
                vec3 lo0 = vec3(dot(oc, fr), dot(oc, fu), dot(oc, fw)), ld0 = vec3(dot(rd, fr), dot(rd, fu), dot(rd, fw));
                // quick reject: does the ray pass anywhere near this fish?
                { float tc0 = -dot(lo0, ld0); vec3 cp = lo0 + ld0 * tc0; if (tc0 < 0.0 || dot(cp, cp) > sq(scale * (bs.z * 2.6 + 0.12))) continue; }
                float wag = sin(t * (sp < 0.5 ? 15.0 : 8.0) + ff * 1.7 + h.z * 6.0);
                vec3 sz = bs * scale;
                vec3 lo = (lo0 - vec3(wag * 0.012 * scale, 0.0, 0.0)) / sz, ld = ld0 / sz;
                float A2 = dot(ld, ld), B = dot(lo, ld), C = dot(lo, lo) - 1.0, D = B * B - A2 * C;
                float tb = 1e9;
                if (D > 0.0) { tb = (-B - sqrt(D)) / A2; if (tb < 0.0) tb = 1e9; }
                // fins and tail, in the plane through its middle, bent by the beat of the tail
                float shr = wag * 0.4, z0 = -bs.z * 0.3 * scale;
                float den = ld0.x - shr * ld0.z, tf = 1e9, rays = 0.0;
                if (abs(den) > 1e-4) {
                    float tp = (shr * (lo0.z - z0) - lo0.x) / den;
                    if (tp > 0.0 && tp < min(tb, tHit)) {
                        vec3 P = lo0 + ld0 * tp;
                        if (finMask(P.zy / scale, sp, bs, rays) > 0.5) tf = tp;
                    }
                }
                float best = min(tb, tf);
                if (best > tHit) continue;
                vec3 tr = exp(-ABS * best);
                vec3 light = sunAt(fp.y) * 1.05 + waterTint(fp.y) * 0.45;
                if (tb < tf) {
                    vec3 nl = normalize((lo + ld * tb) / sz);
                    vec3 nW = fr * nl.x + fu * nl.y + fw * nl.z;
                    vec3 lh = (lo0 + ld0 * tb) / scale;                     // on the fish, in fish units
                    float z = lh.z, y = lh.y;
                    vec3 bodyC;
                    if (sp < 0.5) {                                          // sardine: dark blue back, silver flanks, an iridescent stripe
                        bodyC = mix(vec3(0.86, 0.9, 0.95), vec3(0.12, 0.28, 0.4), smoothstep(-0.01, 0.05, y));
                        bodyC += vec3(0.25, 0.55, 0.6) * exp(-sq((y - 0.012) / 0.01)) * 0.6;
                    } else if (sp < 1.5) {                                   // yellow tang, with its white spine by the tail
                        bodyC = vec3(1.0, 0.86, 0.04) * 1.15;
                        bodyC = mix(bodyC, vec3(1.0), smoothstep(0.022, 0.012, length(vec2(y, z + bs.z * 0.78))));
                    } else if (sp < 2.5) {                                   // blue tang: royal blue, a black swoop, a yellow tail
                        bodyC = vec3(0.12, 0.32, 0.95);
                        float sw = y - 0.05 * sin((z + 0.05) * 9.0) - 0.015;
                        bodyC = mix(bodyC, vec3(0.03, 0.04, 0.08), step(abs(sw), 0.03) * step(-bs.z * 0.7, z) * step(z, bs.z * 0.55));
                        bodyC = mix(bodyC, vec3(0.03, 0.04, 0.08), smoothstep(0.05, 0.03, length(vec2(y * 1.6 - 0.02, z + bs.z * 0.15))));
                        bodyC = mix(bodyC, vec3(1.0, 0.85, 0.15), smoothstep(-bs.z * 0.72, -bs.z * 0.85, z));
                    } else if (sp < 3.5) {                                   // clownfish: orange, three white bands edged in black
                        bodyC = vec3(1.0, 0.42, 0.04) * 1.15;
                        float d = min(min(abs(z - bs.z * 0.48), abs(z + bs.z * 0.05)), abs(z + bs.z * 0.72));
                        bodyC = mix(bodyC, vec3(0.04), step(d, 0.05));
                        bodyC = mix(bodyC, vec3(1.0), step(d, 0.036));
                    } else {                                                 // angelfish: silver, with bold black bars
                        bodyC = vec3(0.88, 0.88, 0.82);
                        float d = min(abs(z - bs.z * 0.35), abs(z + bs.z * 0.25));
                        bodyC = mix(bodyC, vec3(0.06, 0.05, 0.05), step(d, 0.028) * 0.9);
                        bodyC = mix(bodyC, vec3(1.0, 0.8, 0.35), smoothstep(0.12, 0.2, y) * 0.5);
                    }
                    // scales, the gill cover, and an eye with a gold iris and a glint
                    bodyC *= 0.95 + 0.05 * sin(z * 260.0 + sin(y * 260.0) * 1.6) * sin(y * 260.0 + z * 60.0);
                    bodyC *= 1.0 - 0.25 * smoothstep(0.006, 0.0, abs(length(vec2(y * 0.9, z - bs.z * 0.55)) - bs.y * 0.6)) * step(z, bs.z * 0.55);
                    vec2 ep = vec2(z - bs.z * 0.68, y - bs.y * 0.22);
                    float er = length(ep);
                    bodyC = mix(bodyC, vec3(0.75, 0.6, 0.2), smoothstep(0.03, 0.026, er));
                    bodyC = mix(bodyC, vec3(0.01), smoothstep(0.022, 0.017, er));
                    bodyC += vec3(1.0) * smoothstep(0.008, 0.002, length(ep - vec2(0.006, 0.008)));
                    float dl = max(dot(nW, L), 0.0);
                    vec3 body = bodyC * (0.38 + 0.75 * dl + 0.15 * max(nW.y, 0.0));
                    body += vec3(1.0) * pow(max(dot(reflect(rd, nW), L), 0.0), 24.0) * (sp < 0.5 ? 0.9 : 0.35);   // the flash of scales
                    body += vec3(0.35, 0.75, 0.85) * pow(1.0 - abs(dot(nW, rd)), 3.0) * 0.18;                       // a pearly rim
                    col = body * light * tr + bgW * (1.0 - tr);
                    tHit = tb;
                    gPick = 20.0 + sp; gPickT = tb;
                } else {
                    // fins: thin and lit through, with fine rays; some kinds have them edged or banded in black
                    float zf = (lo0.z + ld0.z * tf) / scale, yf = (lo0.y + ld0.y * tf) / scale;
                    vec3 fc = sp < 0.5 ? vec3(0.75, 0.85, 0.9) : sp < 1.5 ? vec3(1.0, 0.86, 0.06) * 1.1 : sp < 2.5 ? vec3(0.08, 0.12, 0.35) : sp < 3.5 ? vec3(1.0, 0.5, 0.12) : vec3(0.92, 0.9, 0.8);
                    if (sp > 1.5 && sp < 2.5 && zf < -bs.z * 0.8) fc = vec3(1.0, 0.85, 0.15);
                    if (sp > 2.5 && sp < 3.5 && rays > 0.82) fc = vec3(0.04);
                    if (sp > 3.5) fc = mix(fc, vec3(0.06), step(0.5, fract(rays * 3.0)) * 0.6);
                    fc *= 0.8 + 0.2 * sin(atan(yf, zf + bs.z * 0.3) * 60.0);
                    float alpha = sp < 0.5 ? 0.55 : 0.85;
                    vec3 fin = fc * (0.5 + 0.6 * abs(dot(fu, L))) + fc * 0.35 * pow(max(dot(rd, L), 0.0), 2.0);
                    col = mix(col, fin * light * tr + bgW * (1.0 - tr), alpha);
                    if (alpha > 0.7) tHit = tf;
                    gPick = 20.0 + sp; gPickT = tf;
                }
            }
        }
    }

    // the big one: a humpback gliding through the haze, long pectoral fins sweeping, its fluke beating
    if (uWhale.w > 0.0) {
        float W = uWhale.w;
        vec3 fw = normalize(uWhaleD.xyz), fr = normalize(cross(vec3(0.0, 1.0, 0.0), fw)), fu = cross(fw, fr);
        vec3 oc = ro - uWhale.xyz;
        vec3 lo = vec3(dot(oc, fr), dot(oc, fu), dot(oc, fw)) / W;          // measured in whale lengths
        vec3 ld = vec3(dot(rd, fr), dot(rd, fu), dot(rd, fw));
        float best = 1e9, part = 0.0;
        vec3 bnl = vec3(0.0, 1.0, 0.0);
        {   // the body
            vec3 sz = vec3(0.21, 0.19, 1.0), a = lo / sz, b = ld / sz;
            float A2 = dot(b, b), B = dot(a, b), C = dot(a, a) - 1.0, D = B * B - A2 * C;
            if (D > 0.0) { float th = (-B - sqrt(D)) / A2; if (th > 0.0) { best = th; bnl = normalize((a + b * th) / sz); } }
        }
        {   // the fluke: a wide notched crescent, rising and falling
            float beat = sin(uWhaleD.w) * 0.25;
            vec3 n = vec3(0.0, cos(beat), sin(beat)), c = vec3(0.0, sin(uWhaleD.w) * 0.06, -1.0);
            float dn = dot(ld, n);
            if (abs(dn) > 1e-4) {
                float th = dot(c - lo, n) / dn;
                if (th > 0.0 && th < best) {
                    vec3 P = lo + ld * th - c;
                    float x = abs(P.x), zz = dot(P, vec3(0.0, -n.z, n.y));
                    float le = 0.04 - 0.12 * x, te = le - 0.16 * (1.0 - sq(x / 0.5)) + 0.05 * smoothstep(0.08, 0.0, x);
                    if (x < 0.5 && zz < le && zz > te) { best = th; part = 1.0; }
                }
            }
        }
        for (int sdd = 0; sdd < 2; sdd++) {   // the pectoral fins: a third of its length, scalloped along the front edge
            float side = float(sdd) * 2.0 - 1.0;
            float flap = sin(uWhaleD.w * 0.5 + 1.0) * 0.15;
            vec3 root = vec3(0.17 * side, -0.07, 0.32);
            vec3 dir = normalize(vec3(side, -0.35 + flap, -0.45));
            vec3 n = normalize(cross(dir, vec3(0.0, 0.0, 1.0)));
            float dn = dot(ld, n);
            if (abs(dn) > 1e-4) {
                float th = dot(root - lo, n) / dn;
                if (th > 0.0 && th < best) {
                    vec3 P = lo + ld * th - root;
                    float u = dot(P, dir), v = dot(P, normalize(cross(n, dir)));
                    float w = 0.055 * sqrt(max(1.0 - u / 0.33, 0.0)) * (1.0 + 0.18 * sin(u * 110.0) * step(0.0, v));
                    if (u > 0.0 && u < 0.33 && abs(v) < w) { best = th; part = 2.0; }
                }
            }
        }
        float tW = best * W;
        if (tW < tHit) {
            vec3 q = ro + rd * tW, wl = lo + ld * best;
            vec3 skin;
            if (part < 0.5) {
                float belly = smoothstep(0.02, -0.12, wl.y);
                float mott = noise3(wl * vec3(9.0, 9.0, 3.0));
                skin = mix(vec3(0.13, 0.16, 0.21) * (0.8 + 0.4 * mott), vec3(0.6, 0.63, 0.64), belly);
                skin *= 1.0 - 0.35 * belly * step(0.5, fract(wl.x * 38.0)) * step(0.1, wl.z);                          // throat grooves
                skin = mix(skin, vec3(0.72, 0.7, 0.66), smoothstep(0.8, 0.86, noise3(wl * vec3(60.0, 60.0, 30.0))) * smoothstep(0.35, 0.7, wl.z) * (1.0 - belly) * 0.7);   // barnacles, mostly on the head
                skin *= 1.0 - 0.25 * smoothstep(0.7, 0.85, noise3(wl * 40.0)) * step(0.55, wl.z) * (1.0 - belly);      // the knobbly head
                vec3 nW = fr * bnl.x + fu * bnl.y + fw * bnl.z;
                skin *= 0.7 + 0.6 * max(dot(nW, L), 0.0);
            } else {
                skin = mix(vec3(0.14, 0.17, 0.22), vec3(0.72, 0.74, 0.74), part > 1.5 ? 0.55 : 0.25) * (0.85 + 0.3 * noise3(wl * 30.0));
            }
            vec3 body = skin * (sunAt(q.y) * 0.9 + 0.2);
            vec3 tr = exp(-ABS * tW * 0.8);
            col = body * tr + bgW * (1.0 - tr);
            tHit = tW;
            gPick = 30.0; gPickT = tW;
        }
    }

    // a manta ray gliding over the reef on slow wingbeats
    if (uRay.w > 0.0) {
        float R = uRay.w;
        vec3 fw = normalize(uRayD.xyz), fr = normalize(cross(vec3(0.0, 1.0, 0.0), fw)), fu = cross(fw, fr);
        vec3 oc = ro - uRay.xyz;
        vec3 lo = vec3(dot(oc, fr), dot(oc, fu), dot(oc, fw)) / R, ld = vec3(dot(rd, fr), dot(rd, fu), dot(rd, fw));
        float best = 1e9, upw = 0.0;
        vec2 mq = vec2(0.0); vec3 mn = vec3(0.0, 1.0, 0.0);
        float flap = sin(uRayD.w) * 0.38;
        for (int s = 0; s < 2; s++) {           // each wing hinges at the body
            float sd = float(s) * 2.0 - 1.0;
            vec3 e = vec3(sd * cos(flap), sin(flap), 0.0), n = vec3(-sin(flap), sd * cos(flap), 0.0);
            float dn = dot(ld, n);
            if (abs(dn) < 1e-4) continue;
            float th = -dot(lo, n) / dn;
            if (th <= 0.0 || th >= best) continue;
            vec3 P = lo + ld * th;
            float xx = dot(P, e);
            if (xx < -0.02) continue;
            vec2 q = vec2(xx, P.z);
            if (mantaMask(q) > 0.5) { best = th; mq = q; mn = n * -sign(dn); upw = dot(ld, n * sd); }
        }
        float tR = best * R;
        if (tR < tHit) {
            vec3 q3 = ro + rd * tR;
            bool topSide = upw < 0.0;                                         // looking down on its back
            float xx = abs(mq.x);
            vec3 skin = topSide ? vec3(0.07, 0.09, 0.12) : vec3(0.85, 0.86, 0.86);
            if (topSide) skin = mix(skin, vec3(0.75, 0.76, 0.75), smoothstep(0.1, 0.0, length(vec2(xx - 0.3, (mq.y - 0.1) * 1.6)) - 0.08) * 0.8);   // pale shoulder marks
            else skin = mix(skin, vec3(0.1), max(smoothstep(0.82, 1.0, xx), smoothstep(0.025, 0.0, length(vec2(xx - 0.1, mq.y + 0.06)) - 0.02) * 0.7));
            skin *= 0.9 + 0.15 * noise3(vec3(mq * 20.0, 1.0));
            vec3 nW = fr * mn.x + fu * mn.y + fw * mn.z;
            vec3 body = skin * (0.45 + 0.7 * max(dot(nW, L), 0.0)) * (sunAt(q3.y) * 0.95 + 0.25);
            vec3 tr = exp(-ABS * tR * 0.8);
            col = body * tr + bgW * (1.0 - tr);
            tHit = tR;
            gPick = 31.0; gPickT = tR;
        }
    }

    // sharks and dolphins: grey reef sharks with black-tipped fins, hammerheads, and bottlenose dolphins near the surface
    for (int i = 0; i < 2; i++) {
        vec4 SH = uShark[i];
        if (SH.w <= 0.0) continue;
        float Ls = SH.w, kindS = uSharkK[i];
        bool hammer = kindS > 0.5 && kindS < 1.5, dolphin = kindS > 1.5;
        vec3 oc = ro - SH.xyz;
        { float b = dot(oc, rd), c = dot(oc, oc) - sq(Ls * 1.2); if (b * b - c < 0.0 || -b - sqrt(max(b * b - c, 0.0)) > tHit) continue; }
        vec3 fw = normalize(uSharkD[i].xyz), fr = normalize(cross(vec3(0.0, 1.0, 0.0), fw)), fu = cross(fw, fr);
        vec3 lo = vec3(dot(oc, fr), dot(oc, fu), dot(oc, fw)) / Ls, ld = vec3(dot(rd, fr), dot(rd, fu), dot(rd, fw));
        float beat = sin(uSharkD[i].w);
        float best = 1e9, part = 0.0, tip = 0.0;
        vec3 bn = vec3(0.0, 1.0, 0.0);
        for (int k = 0; k < 3; k++) {               // a torpedo: a long front body and a tail stock that swings (sharks side to side, dolphins up and down)
            if (k == 2 && !dolphin) break;
            vec3 sz = k == 0 ? (dolphin ? vec3(0.13, 0.14, 0.55) : vec3(0.12, 0.13, 0.6)) : k == 1 ? vec3(0.055, 0.07, 0.42) : vec3(0.03, 0.03, 0.09);
            vec3 c = k == 0 ? vec3(0.0, 0.0, 0.1) : k == 1 ? (dolphin ? vec3(0.0, beat * 0.04, -0.48) : vec3(beat * 0.04, 0.0, -0.5)) : vec3(0.0, -0.03, 0.66);   // (k = 2: the dolphin's beak)
            vec3 a = (lo - c) / sz, b = ld / sz;
            float A2 = dot(b, b), B = dot(a, b), C = dot(a, a) - 1.0, D = B * B - A2 * C;
            if (D > 0.0) { float th = (-B - sqrt(D)) / A2; if (th > 0.0 && th < best) { best = th; bn = normalize((a + b * th) / sz); } }
        }
        {   // fins in its middle plane
            float shr = dolphin ? 0.0 : beat * 0.12, z0 = -0.2;
            float den = ld.x - shr * ld.z;
            if (abs(den) > 1e-4) {
                float th = (shr * (lo.z - z0) - lo.x) / den;
                if (th > 0.0 && th < best) {
                    vec2 q = (lo + ld * th).zy;
                    float m = 0.0, tp = 0.0;
                    if (dolphin) m = inTri(q, vec2(-0.12, 0.11), vec2(0.1, 0.11), vec2(-0.2, 0.3));          // a curved, swept-back dorsal
                    else {
                        m = inTri(q, vec2(-0.08, 0.1), vec2(0.2, 0.1), vec2(-0.07, 0.34));                    // the tall first dorsal
                        tp = m * smoothstep(0.26, 0.31, q.y);
                        m = max(m, inTri(q, vec2(-0.56, 0.05), vec2(-0.47, 0.05), vec2(-0.57, 0.12)));
                        m = max(m, inTri(q, vec2(-0.6, -0.05), vec2(-0.5, -0.05), vec2(-0.6, -0.1)));
                        float up = inTri(q, vec2(-0.86, -0.03), vec2(-0.84, 0.06), vec2(-1.13, 0.3));       // the tail, its upper lobe longer
                        float lw = inTri(q, vec2(-0.86, 0.03), vec2(-0.84, -0.05), vec2(-1.03, -0.18));
                        m = max(m, max(up, lw));
                        tp = max(tp, max(up * smoothstep(-1.04, -1.09, q.x), lw * smoothstep(-0.12, -0.16, q.y)));
                    }
                    if (m > 0.5) { best = th; part = 1.0; tip = tp; }
                }
            }
        }
        for (int sdd = 0; sdd < 2; sdd++) {         // the pectoral fins, swept back and angled down
            float side = float(sdd) * 2.0 - 1.0;
            vec3 root = dolphin ? vec3(0.1 * side, -0.08, 0.3) : vec3(0.1 * side, -0.07, 0.18);
            vec3 dir = normalize(vec3(side, -0.55, -0.5));
            vec3 n = normalize(cross(dir, vec3(0.0, 0.0, 1.0)));
            float dn = dot(ld, n), flen = dolphin ? 0.18 : 0.3;
            if (abs(dn) > 1e-4) {
                float th = dot(root - lo, n) / dn;
                if (th > 0.0 && th < best) {
                    vec3 P = lo + ld * th - root;
                    float u = dot(P, dir), v = dot(P, normalize(cross(n, dir)));
                    if (u > 0.0 && u < flen && abs(v + u * 0.25) < 0.075 * (1.0 - u / flen)) { best = th; part = 2.0; tip = smoothstep(flen * 0.73, flen * 0.9, u); }
                }
            }
        }
        if (hammer) {                               // the hammerhead's wide, flat head with an eye at each end
            float dn = ld.y;
            if (abs(dn) > 1e-4) {
                float th = -lo.y / dn;
                if (th > 0.0 && th < best) {
                    vec3 P = lo + ld * th;
                    float x = abs(P.x) / 0.3;
                    if (x < 1.0 && P.z > 0.6 - 0.05 * x * x && P.z < 0.71 - 0.05 * x * x) { best = th; part = 3.0; tip = smoothstep(0.93, 0.99, x); }
                }
            }
        }
        if (dolphin) {                              // the dolphin's flukes: flat and wide, beating up and down
            float bt = beat * 0.3;
            vec3 n = vec3(0.0, cos(bt), sin(bt)), c = vec3(0.0, beat * 0.07, -0.93);
            float dn = dot(ld, n);
            if (abs(dn) > 1e-4) {
                float th = dot(c - lo, n) / dn;
                if (th > 0.0 && th < best) {
                    vec3 P = lo + ld * th - c;
                    float x = abs(P.x), zz = dot(P, vec3(0.0, -n.z, n.y));
                    float le = 0.03 - 0.25 * x, te = le - 0.12 * (1.0 - sq(x / 0.27)) + 0.03 * smoothstep(0.05, 0.0, x);
                    if (x < 0.27 && zz < le && zz > te) { best = th; part = 4.0; }
                }
            }
        }
        float tS = best * Ls;
        if (tS < tHit) {
            vec3 q3 = ro + rd * tS, wl = lo + ld * best;
            vec3 grey = dolphin ? vec3(0.3, 0.35, 0.4) : vec3(0.34, 0.39, 0.43), belly = dolphin ? vec3(0.72, 0.74, 0.76) : vec3(0.86, 0.87, 0.85);
            vec3 skin;
            if (part < 0.5) {
                skin = mix(grey, belly, smoothstep(0.0, -0.07, wl.y + 0.03 * sin(wl.z * 6.0)));   // countershaded, a wavy line along the flank
                if (!dolphin) {
                    float gz = wl.z - 0.36;                                                      // five gill slits
                    if (abs(wl.y) < 0.06 && gz > -0.09 && gz < 0.02) skin *= 1.0 - 0.55 * step(0.8, fract(gz * 55.0));
                    skin = mix(skin, skin * 0.45, smoothstep(0.012, 0.0, abs(wl.y + 0.07 + 0.25 * sq(wl.z - 0.62))) * step(0.55, wl.z));   // the mouth line
                } else {
                    skin = mix(skin, skin * 0.6, smoothstep(0.01, 0.0, abs(wl.y + 0.035 - 0.15 * (wl.z - 0.6))) * step(0.56, wl.z));      // the smiling mouth line
                    skin = mix(skin, skin * 0.5, smoothstep(0.014, 0.006, length(vec2(wl.x, wl.z - 0.42))) * step(0.1, wl.y));            // the blowhole
                }
                if (!hammer) skin = mix(skin, vec3(0.02), smoothstep(0.016, 0.01, length(vec2(wl.z - (dolphin ? 0.52 : 0.6), wl.y - (dolphin ? 0.015 : 0.035)))));   // the eye
                skin *= 0.92 + 0.08 * noise3(wl * (dolphin ? 40.0 : 90.0));
                vec3 nW = fr * bn.x + fu * bn.y + fw * bn.z;
                skin *= 0.55 + 0.6 * max(dot(nW, L), 0.0);
                skin += vec3(0.6, 0.75, 0.8) * pow(max(dot(reflect(rd, nW), L), 0.0), dolphin ? 30.0 : 18.0) * (dolphin ? 0.3 : 0.12);   // dolphins have glossy skin
            } else {
                skin = mix(grey * 0.9, belly * 0.8, part > 1.5 && part < 2.5 ? 0.35 : 0.0);
                if (part > 2.5 && part < 3.5) skin = mix(grey, vec3(0.02), tip);                  // eyes at the tips of the hammer
                else if (!hammer && !dolphin) skin = mix(skin, vec3(0.03), tip);                  // black tips
                skin *= 0.75 + 0.3 * abs(dot(fu, L));
            }
            vec3 body = skin * (sunAt(q3.y) * 0.95 + 0.22);
            vec3 tr = exp(-ABS * tS * 0.8);
            col = body * tr + bgW * (1.0 - tr);
            tHit = tS;
            gPick = dolphin ? 34.0 : hammer ? 33.0 : 32.0; gPickT = tS;
        }
    }

    // a green sea turtle, rowing slowly over the reef on its long front flippers
    if (uTurtle.w > 0.0) {
        float S = uTurtle.w;
        vec3 oc = ro - uTurtle.xyz;
        float bq = dot(oc, rd), cq = dot(oc, oc) - sq(S * 1.4);
        if (bq * bq - cq > 0.0 && -bq - sqrt(max(bq * bq - cq, 0.0)) < tHit) {
            vec3 fw = normalize(uTurtleD.xyz), fr = normalize(cross(vec3(0.0, 1.0, 0.0), fw)), fu = cross(fw, fr);
            vec3 lo = vec3(dot(oc, fr), dot(oc, fu), dot(oc, fw)) / S, ld = vec3(dot(rd, fr), dot(rd, fu), dot(rd, fw));
            float ph = uTurtleD.w, best = 1e9, part = 0.0;
            vec3 bn = vec3(0.0, 1.0, 0.0);
            for (int k = 0; k < 2; k++) {           // the shell, then the head
                vec3 sz = k == 0 ? vec3(0.42, 0.16, 0.55) : vec3(0.1, 0.085, 0.14);
                vec3 c = k == 0 ? vec3(0.0) : vec3(0.0, 0.01 + 0.02 * sin(ph * 0.5), 0.63);
                vec3 a = (lo - c) / sz, b = ld / sz;
                float A2 = dot(b, b), B = dot(a, b), C = dot(a, a) - 1.0, D = B * B - A2 * C;
                if (D > 0.0) { float th = (-B - sqrt(D)) / A2; if (th > 0.0 && th < best) { best = th; bn = normalize((a + b * th) / sz); part = float(k); } }
            }
            for (int f = 0; f < 4; f++) {           // four flippers: long front ones that row, short back ones that steer
                float side = mod(float(f), 2.0) * 2.0 - 1.0;
                bool front = f < 2;
                float flap = front ? sin(ph) * 0.55 : sin(ph + 1.5) * 0.15;
                vec3 root = front ? vec3(0.32 * side, -0.03, 0.28) : vec3(0.24 * side, -0.04, -0.42);
                vec3 dir = normalize(front ? vec3(side, flap, -0.45) : vec3(side * 0.55, flap * 0.5, -1.0));
                vec3 sx = normalize(cross(vec3(0.0, 1.0, 0.0), dir)), n = cross(dir, sx);
                float dn = dot(ld, n), flen = front ? 0.62 : 0.26, wid = front ? 0.13 : 0.1;
                if (abs(dn) > 1e-4) {
                    float th = dot(root - lo, n) / dn;
                    if (th > 0.0 && th < best) {
                        vec3 P = lo + ld * th - root;
                        float u = dot(P, dir), v = dot(P, sx);
                        if (u > 0.0 && u < flen && abs(v) < wid * (1.0 - u / flen) * smoothstep(0.0, 0.08, u) * 1.3) { best = th; part = 2.0; bn = n * -sign(dn); }
                    }
                }
            }
            float tT = best * S;
            if (tT < tHit) {
                vec3 wl = lo + ld * best, q3 = ro + rd * tT;
                vec3 c3;
                float plates = texture2D(uDetail, wl.xz * 0.36 + 0.4).g;
                if (part < 0.5) {
                    if (bn.y > -0.25) {                 // the shell: big plates with dark seams and warm streaks
                        c3 = mix(vec3(0.62, 0.46, 0.2), vec3(0.38, 0.26, 0.12), smoothstep(0.0, 0.55, plates));
                        c3 *= 1.0 - 0.55 * smoothstep(0.5, 0.64, plates);
                        c3 *= 0.85 + 0.3 * noise3(wl * 30.0);
                    } else c3 = vec3(0.86, 0.8, 0.55);  // the pale underside
                } else {
                    // head and flippers: olive skin edged in pale scales
                    float sc = texture2D(uDetail, wl.xz * 1.4 + wl.y * 0.7).g;
                    c3 = mix(vec3(0.3, 0.32, 0.15), vec3(0.72, 0.7, 0.5), smoothstep(0.42, 0.56, sc));     // olive scales with pale edges
                    if (part < 1.5) c3 = mix(c3, vec3(0.02), smoothstep(0.03, 0.02, length(vec3(abs(wl.x) - 0.075, wl.y - 0.03, wl.z - 0.69))));   // the eye
                }
                vec3 nW = fr * bn.x + fu * bn.y + fw * bn.z;
                vec3 body = c3 * (0.45 + 0.7 * max(dot(nW, L), 0.0)) * (sunAt(q3.y) * 0.95 + 0.25);
                body += vec3(0.8) * pow(max(dot(reflect(rd, nW), L), 0.0), 30.0) * 0.15 * step(part, 0.5);   // a wet sheen on the shell
                vec3 tr = exp(-ABS * tT * 0.8);
                col = body * tr + bgW * (1.0 - tr);
                tHit = tT;
                gPick = 36.0; gPickT = tT;
            }
        }
    }

    // a stingray gliding just over the sand, wings rippling, its barbed tail trailing behind
    if (uSting.w > 0.0) {
        float R = uSting.w;
        vec3 oc = ro - uSting.xyz;
        float bq = dot(oc, rd), cq = dot(oc, oc) - sq(R * 1.1);
        if (bq * bq - cq > 0.0 && -bq - sqrt(max(bq * bq - cq, 0.0)) < tHit) {
            vec3 fw = normalize(uStingD.xyz), fr = normalize(cross(vec3(0.0, 1.0, 0.0), fw)), fu = cross(fw, fr);
            vec3 lo = vec3(dot(oc, fr), dot(oc, fu), dot(oc, fw)) / R, ld = vec3(dot(rd, fr), dot(rd, fu), dot(rd, fw));
            float best = 1e9, upw = 0.0;
            vec2 mq = vec2(0.0); vec3 mn = vec3(0.0, 1.0, 0.0);
            float flap = sin(uStingD.w) * 0.14;
            for (int s = 0; s < 2; s++) {
                float sd = float(s) * 2.0 - 1.0;
                vec3 e = vec3(sd * cos(flap), sin(flap), 0.0), n = vec3(-sin(flap), sd * cos(flap), 0.0);
                float dn = dot(ld, n);
                if (abs(dn) < 1e-4) continue;
                float th = -dot(lo, n) / dn;
                if (th <= 0.0 || th >= best) continue;
                vec3 P = lo + ld * th;
                float xx = dot(P, e);
                if (xx < -0.02) continue;
                float x = xx / 0.5, z = P.z, k = pow(max(1.0 - pow(min(x, 1.0), 1.8), 0.0), 0.65);
                float m = step(x, 1.0) * step(-0.34 * k, z) * step(z, 0.36 * k + 0.04 * (1.0 - x));              // a rounded diamond
                m = max(m, step(xx, 0.012) * step(-1.0, z) * step(z, -0.3));                                        // the tail
                m = max(m, step(xx, 0.03 - (z + 0.55) * 0.3) * step(-0.62, z) * step(z, -0.55));                    // its barb
                if (m > 0.5) { best = th; mq = vec2(xx, z); mn = n * -sign(dn); upw = dot(ld, n * sd); }
            }
            float tR = best * R;
            if (tR < tHit) {
                vec3 q3 = ro + rd * tR;
                bool topSide = upw < 0.0;
                vec3 skin = topSide ? vec3(0.5, 0.43, 0.32) : vec3(0.9, 0.88, 0.84);
                if (topSide) {                              // sandy, mottled, freckled with dark spots
                    skin *= 0.8 + 0.35 * noise3(vec3(mq * 9.0, 2.0));
                    skin = mix(skin, skin * 0.45, smoothstep(0.75, 0.85, noise3(vec3(mq * 26.0, 5.0))));
                    skin = mix(skin, vec3(0.02), smoothstep(0.02, 0.012, length(vec2(abs(mq.x) - 0.06, mq.y - 0.16))));   // eyes on top
                }
                vec3 nW = fr * mn.x + fu * mn.y + fw * mn.z;
                vec3 body = skin * (0.45 + 0.7 * max(dot(nW, L), 0.0)) * (sunAt(q3.y) * 0.95 + 0.25);
                vec3 tr = exp(-ABS * tR * 0.8);
                col = body * tr + bgW * (1.0 - tr);
                tHit = tR;
                gPick = 37.0; gPickT = tR;
            }
        }
    }

    // jellyfish: translucent pulsing bells with glowing rims, frilly arms and long trailing tentacles
    for (int i = 0; i < 4; i++) {
        vec4 J = uJelly[i];
        if (J.w <= 0.0) continue;
        float s = J.w;
        vec3 oc = J.xyz - ro;
        float tc = dot(oc, rd);
        if (tc < 0.0 || tc - s * 5.0 > tHit || length(oc - rd * tc) > s * 5.0) continue;
        float pulse = sin(t * 1.6 + float(i) * 2.0);
        vec3 jc = mix(vec3(0.45, 0.78, 1.0), vec3(1.0, 0.5, 0.85), fract(s * 7.3));
        float fade = exp(-tc * 0.03) * (0.4 + 0.6 * smoothstep(-20.0, -90.0, J.y));
        // the bell: the top half of a squashed sphere that breathes in and out
        vec3 sz = vec3(1.0 - 0.1 * pulse, 0.7 + 0.12 * pulse, 1.0 - 0.1 * pulse) * s;
        vec3 a = (ro - J.xyz) / sz, b = rd / sz;
        float A2 = dot(b, b), B = dot(a, b), C = dot(a, a) - 1.0, D = B * B - A2 * C;
        if (D > 0.0) {
            float r0 = sqrt(D);
            float th = (-B - r0) / A2;
            vec3 pE = a + b * th;
            if (pE.y < -0.05) { th = (-B + r0) / A2; pE = a + b * th; }       // from below: looking up into the bell
            if (th > 0.0 && th < tHit && pE.y > -0.05) {
                vec3 nE = normalize(pE / sz);
                float rim = pow(1.0 - abs(dot(nE, rd)), 2.0);
                float ang = atan(pE.z, pE.x);
                float canals = 0.5 + 0.5 * cos(ang * 8.0);
                float gon = smoothstep(0.6, 1.0, cos(ang * 4.0)) * smoothstep(0.65, 0.25, length(pE.xz)) * step(0.15, pE.y);
                float edge = smoothstep(0.15, -0.05, pE.y);
                col += jc * (0.12 + rim * 0.9 + canals * rim * 0.25 + gon * 0.4 + edge * 0.6) * fade;
                if (th < gPickT) { gPick = 35.0; gPickT = th; }
            }
        }
        // eight tentacles from the rim, two frilly arms from the middle
        float pw = tc * 1.2 / (1.25 * uRes.y);
        for (int k = 0; k < 10; k++) {
            float fk = float(k);
            bool arm = k >= 8;
            float an = arm ? fk * 3.14159 + 0.6 : fk * 0.785;
            vec2 root = J.xz + vec2(cos(an), sin(an)) * (arm ? 0.15 : 0.92 - 0.08 * pulse) * s;
            float lenT = (arm ? 1.6 : 3.0 + 1.5 * fract(fk * 0.37)) * s;
            vec2 off = vec2(0.0);
            float dmin = 1e9, dy = -1.0;
            for (int pass = 0; pass < 2; pass++) {        // closest pass to a hanging line, then again with its sway at that depth
                vec2 q2 = root + off - ro.xz;
                float a2 = dot(rd.xz, rd.xz);
                float t3 = a2 > 1e-6 ? dot(q2, rd.xz) / a2 : 0.0;
                dy = J.y - (ro.y + rd.y * t3);
                off = vec2(sin(dy * 1.6 / s + t * 1.3 + fk), cos(dy * 1.3 / s + t * 1.1 + fk * 1.7)) * 0.18 * s * clamp(dy / lenT, 0.0, 1.0);
                dmin = (t3 < 0.0 || t3 > tHit) ? 1e9 : length(ro.xz + rd.xz * t3 - root - off);
            }
            if (dy < 0.0 || dy > lenT) continue;
            float w = arm ? 0.06 * s : max(0.012 * s, pw);
            col += jc * exp(-sq(dmin / w)) * (1.0 - dy / lenT) * (arm ? 0.35 * (0.9 + 0.3 * sin(dy * 20.0 / s)) : 0.55) * fade;
        }
    }

    // drifting marine snow, which glows in the deep
    {
        const float S = 5.0;
        vec3 sc0 = floor(ro / S - 0.5);
        float glowDeep = smoothstep(-45.0, -110.0, ro.y);
        for (int x = 0; x <= 1; x++)
        for (int y = 0; y <= 1; y++)
        for (int z = 0; z <= 1; z++) {
            vec3 id = sc0 + vec3(float(x), float(y), float(z));
            vec3 h = hash33(id * 1.7 + uSeed * 5.0);
            vec3 op = (id + 0.2 + 0.6 * h) * S - ro;
            bool bubble = h.z < 0.2 && ro.y > -70.0;                      // some are bubbles, wobbling up toward the light
            if (bubble) { op.y += mod(t * 1.1 + h.x * 5.0, S) - S * 0.5; op.x += sin(t * 3.0 + h.y * 20.0) * 0.08; }
            else op.y -= mod(t * 0.15 + h.x * 5.0, S) - S * 0.5;
            float tp = dot(op, rd);
            if (tp < 0.2 || tp > tHit) continue;
            float dm2 = dot(op, op) - tp * tp;
            if (bubble) {
                float rb = 0.035 + 0.04 * h.y, d = sqrt(max(dm2, 0.0)) / rb;
                float ring = smoothstep(1.0, 0.8, d) * (0.25 + 0.75 * smoothstep(0.55, 0.95, d));   // a bright rim, clear in the middle
                col += vec3(0.75, 0.95, 1.0) * ring * 0.45 * (sunAt(ro.y) * 0.6 + 0.4) * (1.0 - smoothstep(5.0, 9.0, tp));
                continue;
            }
            float w = max(0.01, 1.2 / (1.25 * uRes.y));
            vec3 c = mix(vec3(0.75, 0.85, 0.8) * (sunAt(ro.y) + 0.15), vec3(0.3, 0.9, 1.0) * 1.4, glowDeep * step(0.6, h.z));
            col += c * exp(-dm2 / sq(w * tp)) * 0.35 * (0.01 / w) * (1.0 - smoothstep(4.0, 9.0, tp));
        }
    }
    return col;
}

/* ---------------- the flood ---------------- */
vec3 flood(vec2 uv, vec2 A) {
    float t = uTime;
    // the waterline, rolling as it rises
    float line = uLevel + 0.010 * sin(uv.x * 7.0 * A.x + t * 1.9) + 0.006 * sin(uv.x * 19.0 * A.x - t * 2.7) + 0.003 * sin(uv.x * 43.0 - t * 4.1);
    float below = line - uv.y;                                  // how far under water this point is
    vec3 page = texture2D(uFrame, uv).rgb;
    if (below <= 0.0) {
        // dry, but the water's glow climbs the wall just above it
        page += vec3(0.25, 0.55, 0.6) * exp(below * 60.0) * 0.12 * step(0.0, uLevel);
        return page;
    }
    // under water: things lift and bob as the water takes them, then slowly sink into the blue
    float sub = smoothstep(0.0, 0.18, below);
    vec2 q = uv;
    q.y -= 0.05 * sub * (1.0 - uDrown) - 0.12 * uDrown * uDrown;              // float up, then go down
    q.x += sin(t * 1.3 + uv.y * 18.0) * 0.008 * sub + sin(t * 0.7 + uv.y * 7.0) * 0.006 * sub;
    vec2 ref = vec2(noise3(vec3(uv * 9.0 * A, t * 0.7)), noise3(vec3(uv * 9.0 * A + 5.0, t * 0.6))) - 0.5;
    q += ref * (0.012 + 0.02 * uDrown) * sub;
    float blur = (0.002 + 0.012 * uDrown) * sub;
    vec3 seen = (texture2D(uFrame, q).rgb + texture2D(uFrame, q + vec2(blur, 0.0)).rgb + texture2D(uFrame, q - vec2(0.0, blur)).rgb) / 3.0;
    // water colour: absorbing red first, deeper below the line and as the drowning goes on
    float d = below * 6.0 + uDrown * 9.0;
    vec3 tr = exp(-ABS * d * 6.0);
    vec3 water = mix(vec3(0.08, 0.42, 0.52), vec3(0.01, 0.08, 0.16), smoothstep(0.0, 1.0, below * 1.2 + uDrown));
    vec3 col = seen * tr * mix(vec3(0.75, 0.95, 1.0), vec3(1.0), 0.0) + water * (1.0 - tr);
    // caustics dancing over whatever is under water
    float cau = caustic(uv * vec2(A.x, 1.0) * 30.0, t * 1.4);
    col += vec3(0.55, 0.9, 0.95) * cau * 0.18 * (1.0 - uDrown) * exp(-below * 2.0);
    // light rays slanting down from the surface
    float rays = smoothstep(0.55, 0.9, noise3(vec3((uv.x * A.x + uv.y * 0.35) * 6.0, 1.0, t * 0.15)));
    col += vec3(0.5, 0.85, 0.9) * rays * 0.16 * exp(-below * 3.0) * (0.4 + 0.6 * (1.0 - uDrown));
    // the underside of the surface shines like silver, and a bright line where water meets air
    col += vec3(0.7, 0.95, 1.0) * exp(-below * 70.0) * 0.55;
    col += vec3(1.0) * exp(-sq(below * 260.0)) * 0.6;
    // bubbles rising through it
    vec2 bq = vec2(uv.x * A.x * 26.0, uv.y * 26.0 - t * 2.2);
    vec2 bi = floor(bq), bf = fract(bq) - 0.5;
    float bh = hash(bi + floor(uSeed.xy * 50.0));
    bf.x += sin(t * 3.0 + bh * 40.0) * 0.18;
    float br = 0.08 + 0.18 * hash(bi + 3.1);
    float ring = smoothstep(br, br * 0.7, length(bf)) - smoothstep(br * 0.7, br * 0.35, length(bf)) * 0.6;
    col += vec3(0.75, 0.95, 1.0) * ring * step(0.86, bh) * 0.5 * sub * (1.0 - uDrown * 0.6);
    return col;
}

void main() {
    vec2 uv = vUv;
    vec2 A = vec2(uRes.x / uRes.y, 1.0);
    float t = uTime;

    if (uVhs > 0.0) {
        float line = floor(uv.y * uRes.y / 3.0);
        uv.x += (sin(uv.y * 35.0 + t * 50.0) * 0.004 + (hash(vec2(line, floor(t * 24.0))) - 0.5) * 0.01) * uVhs;
        float band = step(0.94, hash(vec2(floor(uv.y * 14.0 - t * 9.0), floor(t * 12.0))));
        uv.x += band * 0.06 * uVhs;
        uv.y = fract(uv.y + uRoll);
        uv.y = 0.5 + (uv.y - 0.5) * (1.0 + 0.35 * uVhs * smoothstep(0.3, 1.0, fract(uRoll)));
    }

    if (uPick > 0.5) {
        // seven points around the middle of the view, one per pixel: the centre, left, right, below, above and two diagonals
        float idx = floor(gl_FragCoord.x);
        vec2 off = idx < 0.5 ? vec2(0.0) : idx < 1.5 ? vec2(-0.2, 0.0) : idx < 2.5 ? vec2(0.2, 0.0) : idx < 3.5 ? vec2(0.0, -0.16)
                 : idx < 4.5 ? vec2(0.0, 0.14) : idx < 5.5 ? vec2(-0.12, -0.1) : vec2(0.12, -0.1);
        vec2 puv = uPickUv + off;
        vec3 prd = normalize(uRot * vec3((puv - 0.5) * A, 1.2));
        vec3 pc = ocean(uCam, prd, puv);
        gl_FragColor = vec4(gPick / 255.0, clamp(gPickT / 100.0, 0.0, 1.0), 0.0, 1.0);
        return;
    }

    vec3 col = vec3(0.0);
    if (uMix < 1.0) col = flood(uv, A);
    if (uMix > 0.0) {
        vec2 sc = (uv - 0.5) * A;
        // a gentle wobble, as if seen through moving water
        sc += vec2(sin(sc.y * 6.0 + t * 0.9), cos(sc.x * 5.0 + t * 0.7)) * 0.0025;
        vec3 rd = normalize(uRot * vec3(sc, 1.2));
        vec3 oc = ocean(uCam, rd, uv);
        col = mix(col, oc, uMix);
    }

    // the visitor's light: a soft shimmer wherever the pointer drifts
    if (uAura.z > 0.0) {
        vec2 ap = (vUv - uAura.xy) * A;
        float ad = length(ap);
        col *= 1.0 + exp(-ad * ad * 18.0) * 0.35 * uAura.z;
        col += vec3(0.5, 0.95, 1.0) * (exp(-ad * ad * 700.0) * 0.35 + exp(-ad * ad * 60.0) * 0.06) * uAura.z;
    }

    // filmic response, vignette, a whisper of grain
    col = 1.0 - exp(-col * 1.3);
    col *= 1.0 - 0.32 * dot((vUv - 0.5) * A, (vUv - 0.5) * A);
    float grain = hash(floor(vUv * uRes) + fract(t * 7.0) * 91.0);
    col += (grain - 0.5) * 0.007;
    if (uVhs > 0.0) {
        float scan = 0.85 + 0.15 * sin(vUv.y * uRes.y * 1.5);
        col = mix(col, vec3(dot(col, vec3(0.33))), 0.25 * uVhs) * mix(1.0, scan, uVhs);
        col += vec3(0.9) * step(0.985, hash(vec2(floor(vUv.y * 90.0), floor(t * 30.0)))) * 0.35 * uVhs;
    }
    col = mix(col, vec3(grain), uStatic);
    gl_FragColor = vec4(col, 1.0);
}`;

    /* Painted once while the site loads: a 512px tile that repeats seamlessly, holding
       R: rolling relief (seven octaves), G: cells (pebbles, coral polyps), B: the caustic web, A: ridges (cracks in rock).
       Reading this is far cheaper than computing noise, so the seabed gets more detail for less work. */
    const DETAIL = `
precision highp float;
varying vec2 vUv;
vec2 hash22(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
// value noise that wraps every 'per' cells, so the tile has no seams
float pnoise(vec2 p, float per) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash22(mod(i, per)).x, b = hash22(mod(i + vec2(1.0, 0.0), per)).x;
    float c = hash22(mod(i + vec2(0.0, 1.0), per)).x, d = hash22(mod(i + vec2(1.0, 1.0), per)).x;
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float pfbm(vec2 p, float per) { float s = 0.0, a = 0.5; for (int i = 0; i < 7; i++) { s += a * pnoise(p, per); p *= 2.0; per *= 2.0; a *= 0.5; } return s / 0.9921875; }
float pridge(vec2 p, float per) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { float n = 1.0 - abs(pnoise(p, per) * 2.0 - 1.0); s += a * n * n; p *= 2.0; per *= 2.0; a *= 0.5; } return s / 0.96875; }
// cell noise that wraps: distance to the nearest and second-nearest point
vec2 pvor(vec2 p, float per) {
    vec2 i = floor(p), f = fract(p);
    float d1 = 8.0, d2 = 8.0;
    for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(float(x), float(y));
        vec2 r = g + hash22(mod(i + g, per)) - f;
        float d = dot(r, r);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    return vec2(sqrt(d1), sqrt(d2));
}
void main() {
    float relief = pfbm(vUv * 8.0, 8.0);
    float cells = clamp(pvor(vUv * 12.0, 12.0).x * 0.85, 0.0, 1.0);
    // the caustic web: the walls between warped cells, bright and soft-edged
    vec2 cq = vUv * 10.0 + (vec2(pnoise(vUv * 5.0, 5.0), pnoise(vUv * 5.0 + 17.0, 5.0)) - 0.5) * 0.9;
    vec2 cv = pvor(cq, 10.0);
    float web = pow(1.0 - smoothstep(0.0, 0.32, cv.y - cv.x), 2.5);
    gl_FragColor = vec4(relief, cells, web, pridge(vUv * 6.0, 6.0));
}`;

    let ready = Promise.resolve(false);
    let canvas, gl, prog, U = {}, frameTex, noiseTex, ok = false, scale = 1;
    let detailProg = null, detailTex = null;
    let S = null;
    const cam = { pos: [0, -12, 0], yaw: 0, pitch: -0.12, yawV: 0, pitchV: 0, boost: 0 };
    const aim = { x: 0.5, y: 0.5, on: false };
    let drag = null;

    const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

    // the same seabed the shader draws (without its fine detail), so the visitor never swims through it
    function sharedFloor(x, z) {
        const s = 0.5 + 0.5 * Math.sin(x * 0.0041 + 1.7) * Math.sin(z * 0.0036 + 0.4);
        const k = Math.min(1, Math.max(0, (s - 0.55) / 0.4)), st = k * k * (3 - 2 * k);
        return -40 + 10 * Math.sin(x * 0.031 + 2 * Math.sin(z * 0.017)) + 8 * Math.sin(z * 0.027 + 1.3)
               + 14 * Math.sin(x * 0.011) * Math.sin(z * 0.013) - 70 * st;
    }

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
        detailProg = compile(VERT, DETAIL);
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
        detailTex = tex(256, 256, nz, true);       // stands in until the real detail is painted
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        const ext = gl.getExtension('KHR_parallel_shader_compile');
        ready = new Promise(res => {
            const done = p => !ext || gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR);
            const poll = () => { if (done(prog) && done(detailProg)) res(); else setTimeout(poll, 25); };
            poll();
        }).then(() => {
            if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
                console.warn('Chaos Matters: ocean shader failed', gl.getProgramInfoLog(prog), prog._sh.map(s => gl.getShaderInfoLog(s)).join(' '));
                return false;
            }
            paintDetail();
            gl.useProgram(prog);
            ['uNoise', 'uFrame', 'uDetail', 'uRes', 'uTime', 'uLevel', 'uDrown', 'uMix', 'uCam', 'uRot', 'uSeed', 'uObj', 'uObjQ', 'uJelly',
             'uWhale', 'uWhaleD', 'uRay', 'uRayD', 'uShark', 'uSharkD', 'uSharkK', 'uTurtle', 'uTurtleD', 'uSting', 'uStingD', 'uPick', 'uPickUv', 'uAura', 'uVhs', 'uRoll', 'uStatic'].forEach(n => U[n] = gl.getUniformLocation(prog, n));
            gl.uniform1i(U.uNoise, 0); gl.uniform1i(U.uFrame, 1); gl.uniform1i(U.uDetail, 2);
            ok = true;
            return true;
        });
        wire();
        return true;
    }

    // paint the detail tile once (if this ever fails, the random stand-in keeps everything working)
    function paintDetail() {
        if (!gl.getProgramParameter(detailProg, gl.LINK_STATUS)) {
            console.warn('Chaos Matters: ocean detail shader failed', detailProg._sh.map(s => gl.getShaderInfoLog(s)).join(' '));
            return;
        }
        const N = 512, t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
        const fb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
            gl.useProgram(detailProg);
            gl.viewport(0, 0, N, N);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            // smaller copies for distant ground: no shimmer, and faster to read
            gl.bindTexture(gl.TEXTURE_2D, t);
            gl.generateMipmap(gl.TEXTURE_2D);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            gl.deleteTexture(detailTex);
            detailTex = t;
        } else gl.deleteTexture(t);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteFramebuffer(fb);
    }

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
        // the flood is cheap; the open ocean is the costliest scene on the site, so it gets a smaller budget
        const dpr = Math.min(devicePixelRatio || 1, 2);
        const base = S && S.under ? 1.05e6 : 1.8e6;
        const budget = base * quality * quality, px = innerWidth * innerHeight * dpr * dpr;
        scale = px > budget ? dpr * Math.sqrt(budget / px) : dpr;
        const w = Math.round(innerWidth * scale), h = Math.round(innerHeight * scale);
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    }

    /* ---------- the show ---------- */
    // seconds from the click
    const K = { calm: 1.8, flood: [0.9, 8.2], drown: [7.4, 10.4], under: [9.6, 11.8], explore: 12.6 };

    function capture(source) {
        gl.bindTexture(gl.TEXTURE_2D, frameTex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }

    function start(opts) {
        S = { t: 0, opts, captured: false, consumed: false, under: false, rewind: null, roll: 0, returned: false,
              seed: [Math.random(), Math.random(), Math.random()] };
        // somewhere over a reef, a little below the surface
        for (let tries = 0; tries < 40; tries++) {
            const x = Math.random() * 4000 - 2000, z = Math.random() * 4000 - 2000;
            const f = sharedFloor(x, z);
            cam.pos = [x, Math.max(f + 16, -14), z];
            if (f > -55 && f < -28) break;
        }
        cam.yaw = Math.random() * Math.PI * 2; cam.pitch = -0.16; cam.yawV = cam.pitchV = 0; cam.boost = 0;
        aim.on = false;
        resize();
    }

    function forward() {
        const cp = Math.cos(cam.pitch);
        return [Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), Math.cos(cam.yaw) * cp];
    }

    /* what's near: stone and wrecks on the seabed, jellyfish in the water, perhaps a whale */
    const bodies = { obj: new Float32Array(24), objQ: new Float32Array(24), jelly: new Float32Array(16), whale: new Float32Array(4), whaleD: new Float32Array(4), ray: new Float32Array(4), rayD: new Float32Array(4), shark: new Float32Array(8), sharkD: new Float32Array(8), sharkK: new Float32Array(2),
                     turtle: new Float32Array(4), turtleD: new Float32Array(4), sting: new Float32Array(4), stingD: new Float32Array(4) };
    function h3(x, y, z, k) {
        let h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + k * 53.3) * 43758.5453;
        const a = h - Math.floor(h);
        h = Math.sin(x * 269.5 + y * 183.3 + z * 246.1 + k * 91.7) * 43758.5453;
        const b = h - Math.floor(h);
        h = Math.sin(x * 113.5 + y * 271.9 + z * 124.6 + k * 17.1) * 43758.5453;
        return [a, b, h - Math.floor(h)];
    }
    function listBodies(t) {
        const B = bodies, P = cam.pos;
        B.obj.fill(0); B.objQ.fill(0); B.jelly.fill(0); B.whale.fill(0); B.ray.fill(0); B.shark.fill(0); B.sharkK.fill(0); B.turtle.fill(0); B.sting.fill(0);
        // the seabed in 34-unit cells: mostly stone, sometimes a temple, rarely a wreck
        const C = 34, cx = Math.floor(P[0] / C), cz = Math.floor(P[2] / C), found = [];
        for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
            const ix = cx + x, iz = cz + z, h = h3(ix, 0, iz, 21);
            let kind;
            if (h[0] < 0.30) kind = 0;          // stone
            else if (h[0] < 0.38) kind = 1;     // ruins
            else if (h[0] < 0.395) kind = 2;    // a ship, rarely
            else if (h[0] < 0.405) kind = 3;    // a plane, more rarely still
            else continue;
            const o = h3(ix, 1, iz, 22);
            const px = (ix + 0.2 + 0.6 * o[0]) * C, pz = (iz + 0.2 + 0.6 * o[1]) * C;
            const size = kind === 0 ? 2.5 + 5 * o[2] : kind === 1 ? 5 + 3 * o[2] : kind === 2 ? 11 + 4 * o[2] : 7 + 2 * o[2];
            const sink = kind === 0 ? 0.35 : kind === 1 ? 0.75 : kind === 2 ? 0.05 : 0.02;
            const py = sharedFloor(px, pz) + size * sink;
            const d = Math.hypot(px - P[0], py - P[1], pz - P[2]);
            if (d > 140) continue;
            found.push({ p: [px, py, pz, size], q: [kind, o[2], o[0] * 6.283, kind >= 2 ? (o[1] - 0.5) * 0.5 : 0], d });
        }
        found.sort((a, b) => a.d - b.d).slice(0, 6).forEach((f, i) => { B.obj.set(f.p, i * 4); B.objQ.set(f.q, i * 4); });
        // jellyfish drift in 26-unit cells, mostly well below the sunlight
        const J = 26, jx = Math.floor(P[0] / J), jy = Math.floor(P[1] / J), jz = Math.floor(P[2] / J), jl = [];
        for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) {
            const h = h3(jx + x, jy + y, jz + z, 31);
            const py = (jy + y + 0.5) * J + Math.sin(t * 0.3 + h[1] * 9) * 2;
            if (h[0] > 0.12 + 0.5 * Math.min(1, Math.max(0, (-py - 30) / 80))) continue;
            if (py > -6 || py < sharedFloor((jx + x) * J, (jz + z) * J) + 4) continue;
            const p = [(jx + x + 0.25 + 0.5 * h[1]) * J + Math.sin(t * 0.1 + h[2] * 7) * 3, py, (jz + z + 0.25 + 0.5 * h[2]) * J];
            jl.push({ p: [...p, 0.6 + 1.4 * h[2]], d: Math.hypot(p[0] - P[0], p[1] - P[1], p[2] - P[2]) });
        }
        jl.sort((a, b) => a.d - b.d).slice(0, 4).forEach((j, i) => B.jelly.set(j.p, i * 4));
        // now and then a whale passes on a long, slow circle
        const W = 420, wx = Math.floor(P[0] / W), wz = Math.floor(P[2] / W);
        let best = null;
        for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) {
            const h = h3(wx + x, 0, wz + z, 41);
            if (h[0] > 0.6) continue;
            const ang = t * 0.012 * (0.6 + h[1]) + h[2] * 6.283, R = 90 + 60 * h[1];
            const c = [(wx + x + 0.5) * W, -22 - 30 * h[2], (wz + z + 0.5) * W];
            const p = [c[0] + Math.cos(ang) * R, c[1] + Math.sin(ang * 0.7) * 4, c[2] + Math.sin(ang) * R];
            const d = Math.hypot(p[0] - P[0], p[1] - P[1], p[2] - P[2]);
            if (!best || d < best.d) best = { p, dir: [-Math.sin(ang), 0, Math.cos(ang)], d };
        }
        if (best && best.d < 170) { B.whale.set([...best.p, 14]); B.whaleD.set([...best.dir, t * 0.9]); }
        // manta rays glide in wide loops over the reefs, a little above the seabed
        const M = 160, mx = Math.floor(P[0] / M), mz = Math.floor(P[2] / M);
        let mBest = null;
        for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) {
            const h = h3(mx + x, 0, mz + z, 51);
            if (h[0] > 0.55) continue;
            const ang = t * 0.03 * (0.7 + h[1]) + h[2] * 6.283, R = 35 + 25 * h[1];
            const c = [(mx + x + 0.5) * M, 0, (mz + z + 0.5) * M];
            const px = c[0] + Math.cos(ang) * R, pz = c[2] + Math.sin(ang) * R;
            const py = Math.min(-6, sharedFloor(px, pz) + 7 + 3 * h[2]) + Math.sin(t * 0.4 + h[1] * 9) * 1.5;
            const d = Math.hypot(px - P[0], py - P[1], pz - P[2]);
            if (!mBest || d < mBest.d) mBest = { p: [px, py, pz], dir: [-Math.sin(ang), 0, Math.cos(ang)], d, span: 4 + 2 * h[2] };
        }
        if (mBest && mBest.d < 120) { B.ray.set([...mBest.p, mBest.span]); B.rayD.set([...mBest.dir, t * 1.3]); }
        // sharks patrol in loops through open water, now and then in pairs; some are hammerheads
        const SC = 130, sx = Math.floor(P[0] / SC), sz = Math.floor(P[2] / SC), sharks = [];
        for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) for (let k = 0; k < 2; k++) {
            const h = h3(sx + x, k, sz + z, 61);
            if (h[0] > (k ? 0.25 : 0.6)) continue;
            const dirn = h[2] > 0.5 ? 1 : -1;
            const ang = (t * 0.045 * (0.8 + h[1] * 0.6) + h[2] * 6.283 + k * 0.5) * dirn, R = 28 + 22 * h[1];
            const c = [(sx + x + 0.5) * SC, 0, (sz + z + 0.5) * SC];
            const px = c[0] + Math.cos(ang) * R, pz = c[2] + Math.sin(ang) * R;
            const py = Math.min(-5, sharedFloor(px, pz) + 10 + 10 * h[1]) + Math.sin(t * 0.3 + h[2] * 7) * 2;
            const d = Math.hypot(px - P[0], py - P[1], pz - P[2]);
            const len = 4.5 + 2.5 * h[1], hammer = h3(sx + x, 9, sz + z, 62)[0] < 0.35;
            sharks.push({ p: [px, py, pz], dir: [-Math.sin(ang) * dirn, 0, Math.cos(ang) * dirn], d, len, kind: hammer ? 1 : 0, ph: t * 2.2 + h[2] * 9 });
        }
        // bottlenose dolphins: pairs racing in wide loops just under the surface
        const DC = 170, dx0 = Math.floor(P[0] / DC), dz0 = Math.floor(P[2] / DC);
        for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) {
            const h = h3(dx0 + x, 3, dz0 + z, 71);
            if (h[0] > 0.5) continue;
            for (let k = 0; k < 2; k++) {
                const ang = t * 0.11 * (0.8 + h[1] * 0.4) + h[2] * 6.283 + k * 0.06, R = 40 + 25 * h[1] + k * 3;
                const c = [(dx0 + x + 0.5) * DC, 0, (dz0 + z + 0.5) * DC];
                const px = c[0] + Math.cos(ang) * R, pz = c[2] + Math.sin(ang) * R;
                const py = -4 - 3 * h[2] - k * 1.2 + Math.sin(t * 1.1 + k + h[1] * 6) * 1.2;
                sharks.push({ p: [px, py, pz], dir: [-Math.sin(ang), 0, Math.cos(ang)], d: Math.hypot(px - P[0], py - P[1], pz - P[2]), len: 2.6 + 0.6 * h[1], kind: 2, ph: t * 3.4 + k * 1.3 });
            }
        }
        sharks.sort((a, b) => a.d - b.d).slice(0, 2).forEach((s, i) => { if (s.d < 130) { B.shark.set([...s.p, s.len], i * 4); B.sharkD.set([...s.dir, s.ph], i * 4); B.sharkK[i] = s.kind; } });
        // a green sea turtle rows slowly in loops over the reef
        const TC = 140, tx0 = Math.floor(P[0] / TC), tz0 = Math.floor(P[2] / TC);
        let tBest = null;
        for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) {
            const h = h3(tx0 + x, 4, tz0 + z, 81);
            if (h[0] > 0.5) continue;
            const ang = t * 0.025 * (0.7 + h[1] * 0.6) + h[2] * 6.283, R = 22 + 18 * h[1];
            const c = [(tx0 + x + 0.5) * TC, 0, (tz0 + z + 0.5) * TC];
            const px = c[0] + Math.cos(ang) * R, pz = c[2] + Math.sin(ang) * R;
            const py = Math.min(-3, sharedFloor(px, pz) + 6 + 3 * h[2]) + Math.sin(t * 0.25 + h[1] * 5);
            const d = Math.hypot(px - P[0], py - P[1], pz - P[2]);
            if (!tBest || d < tBest.d) tBest = { p: [px, py, pz], dir: [-Math.sin(ang), 0.04 * Math.cos(t * 0.25), Math.cos(ang)], d, size: 1.5 + 0.6 * h[2] };
        }
        if (tBest && tBest.d < 100) { B.turtle.set([...tBest.p, tBest.size]); B.turtleD.set([...tBest.dir, t * 1.6]); }
        // stingrays glide low over the sand
        const RC = 90, rx0 = Math.floor(P[0] / RC), rz0 = Math.floor(P[2] / RC);
        let rBest = null;
        for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) {
            const h = h3(rx0 + x, 5, rz0 + z, 91);
            if (h[0] > 0.45) continue;
            const ang = t * 0.04 * (0.7 + h[1] * 0.6) + h[2] * 6.283, R = 14 + 12 * h[1];
            const c = [(rx0 + x + 0.5) * RC, 0, (rz0 + z + 0.5) * RC];
            const px = c[0] + Math.cos(ang) * R, pz = c[2] + Math.sin(ang) * R;
            const py = sharedFloor(px, pz) + 3.4;
            const d = Math.hypot(px - P[0], py - P[1], pz - P[2]);
            if (!rBest || d < rBest.d) rBest = { p: [px, py, pz], dir: [-Math.sin(ang), 0, Math.cos(ang)], d, size: 1.3 + 0.6 * h[2] };
        }
        if (rBest && rBest.d < 80) { B.sting.set([...rBest.p, rBest.size]); B.stingD.set([...rBest.dir, t * 2.0]); }
    }

    function step(dt) {
        if (!S) return null;
        S.t += dt;
        const t = S.t, o = S.opts;
        const out = { t, calm: smooth(0, K.calm, t), swallowed: false, consumed: false, explore: t >= K.explore, music: t >= K.under[1] };

        if (!S.captured && t >= K.flood[0]) {
            S.captured = true;
            capture(typeof o.frameSource === 'function' ? o.frameSource() : o.frameSource);
            canvas.classList.add('on');
            o.onSwallow && o.onSwallow();
        }
        out.swallowed = S.captured;
        if (!S.captured) return out;
        if (!S.consumed && t >= K.drown[0] + 0.6) { S.consumed = true; o.onConsumed && o.onConsumed(); }
        out.consumed = S.consumed;
        const level = -0.04 + 1.12 * Math.pow(smooth(K.flood[0], K.flood[1], t), 1.15);
        const drown = smooth(K.drown[0], K.drown[1], t);
        const mixU = smooth(K.under[0], K.under[1], t);
        if (!S.under && mixU > 0) { S.under = true; resize(); o.onUnder && o.onUnder(); }

        // swimming: always gently forward, steered by where the pointer rests or by a swipe
        if (mixU > 0) {
            if (aim.on && !drag) {
                const ax = (aim.x - 0.5) * 2, ay = (aim.y - 0.5) * 2;
                const dz = v => Math.sign(v) * Math.max(0, Math.abs(v) - 0.12);
                cam.yawV += (dz(ax) * 0.3 - cam.yawV) * Math.min(1, dt * 1.5);
                cam.pitchV += (dz(ay) * 0.22 - cam.pitchV) * Math.min(1, dt * 1.5);
            } else if (!drag) {
                cam.yawV *= 1 - Math.min(1, dt * 0.8);
                cam.pitchV *= 1 - Math.min(1, dt * 0.8);
            }
            cam.yaw += cam.yawV * dt;
            cam.pitch = Math.max(-1.25, Math.min(1.1, cam.pitch + cam.pitchV * dt));
            cam.boost *= 1 - Math.min(1, dt * 0.7);
            const speed = (1.1 + cam.boost) * mixU;
            const f = forward();
            for (let i = 0; i < 3; i++) cam.pos[i] += f[i] * speed * dt;
            // stay under the surface and above the seabed, easing off rather than bumping
            const fl = sharedFloor(cam.pos[0], cam.pos[2]) + 5;
            if (cam.pos[1] < fl) { cam.pos[1] += (fl - cam.pos[1]) * Math.min(1, dt * 3); if (cam.pitch < 0) cam.pitch *= 1 - Math.min(1, dt * 2); }
            if (cam.pos[1] > -1.5) { cam.pos[1] += (-1.5 - cam.pos[1]) * Math.min(1, dt * 3); if (cam.pitch > 0) cam.pitch *= 1 - Math.min(1, dt * 2); }
            cam.pos[1] = Math.max(cam.pos[1], -260);
        }

        let vhs = 0, stat = 0;
        if (S.rewind != null) {
            const r = t - S.rewind;
            vhs = smooth(0, 0.25, r);
            S.roll += dt * (0.35 + 7 * Math.pow(smooth(0.5, 1.5, r), 2));
            stat = smooth(1.35, 1.75, r);
            out.rew = r;
            if (r >= 1.85 && !S.returned) {
                S.returned = true;
                o.onReturn && o.onReturn();
                return out;
            }
        }
        if (mixU > 0) listBodies(t);
        render({ t, level, drown, mixU, vhs, roll: S.roll, stat });
        return out;
    }

    function render(u) {
        if (!ok) return;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(prog);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, noiseTex);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, frameTex);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, detailTex);
        gl.uniform1i(U.uNoise, 0);
        gl.uniform1i(U.uFrame, 1);
        gl.uniform1i(U.uDetail, 2);
        gl.uniform2f(U.uRes, canvas.width, canvas.height);
        gl.uniform1f(U.uTime, u.t);
        gl.uniform1f(U.uLevel, u.level);
        gl.uniform1f(U.uDrown, u.drown);
        gl.uniform1f(U.uMix, u.mixU);
        gl.uniform3f(U.uCam, cam.pos[0], cam.pos[1], cam.pos[2]);
        const f = forward(), right = [Math.cos(cam.yaw), 0, -Math.sin(cam.yaw)];
        const up = [f[1] * right[2] - f[2] * right[1], f[2] * right[0] - f[0] * right[2], f[0] * right[1] - f[1] * right[0]];
        gl.uniformMatrix3fv(U.uRot, false, [right[0], right[1], right[2], up[0], up[1], up[2], f[0], f[1], f[2]]);
        gl.uniform3f(U.uSeed, S.seed[0], S.seed[1], S.seed[2]);
        const B = bodies;
        gl.uniform4fv(U.uObj, B.obj); gl.uniform4fv(U.uObjQ, B.objQ); gl.uniform4fv(U.uJelly, B.jelly);
        gl.uniform4fv(U.uWhale, B.whale); gl.uniform4fv(U.uWhaleD, B.whaleD);
        gl.uniform4fv(U.uRay, B.ray); gl.uniform4fv(U.uRayD, B.rayD);
        gl.uniform4fv(U.uShark, B.shark); gl.uniform4fv(U.uSharkD, B.sharkD); gl.uniform1fv(U.uSharkK, B.sharkK);
        gl.uniform4fv(U.uTurtle, B.turtle); gl.uniform4fv(U.uTurtleD, B.turtleD); gl.uniform4fv(U.uSting, B.sting); gl.uniform4fv(U.uStingD, B.stingD);
        gl.uniform3f(U.uAura, aim.x, aim.y, aim.on && u.mixU > 0.5 ? u.mixU : 0);
        gl.uniform1f(U.uVhs, u.vhs);
        gl.uniform1f(U.uRoll, u.roll);
        gl.uniform1f(U.uStatic, u.stat);
        // twice a second, ask what's in the middle of the view: one pixel drawn in the pick mode, read straight back
        gl.uniform1f(U.uPick, 0);
        if (u.mixU >= 1 && S.rewind == null && S.t >= K.explore && performance.now() - pick.at > 400) {
            pick.at = performance.now();
            gl.uniform1f(U.uPick, 1); gl.uniform2f(U.uPickUv, 0.5, 0.5);
            gl.viewport(0, 0, 7, 1);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            gl.readPixels(0, 0, 7, 1, gl.RGBA, gl.UNSIGNED_BYTE, pick.px);
            gl.uniform1f(U.uPick, 0);
            gl.viewport(0, 0, canvas.width, canvas.height);
            seen(pick.px);
        }
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    function rewind() { if (S && S.rewind == null) { S.rewind = S.t; tag.show(null); } }
    function stop() { S = null; canvas.classList.remove('on'); tag.show(null); }

    /* ---------- the name tag: what you're looking at, and one thing worth knowing about it ---------- */
    const INFO = {
        3: ['Coral reef', 'Reefs cover under 1% of the ocean floor, yet shelter about a quarter of all sea life.', 45],
        4: ['Brain coral', 'A single colony of tiny polyps, grooved like a brain, that can live for centuries.', 40],
        5: ['Staghorn coral', 'One of the fastest-growing reef builders, and now critically endangered.', 40],
        6: ['Sea star', 'No brain and no blood. Many can regrow a lost arm.', 22],
        7: ['Sea urchin', 'It walks on hundreds of tiny tube feet, its spines tilting as it goes.', 22],
        8: ['Seagrass meadow', 'A flowering plant, not seaweed, that locks away carbon faster than a rainforest.', 45],
        9: ['Sea anemone', 'An animal, not a flower. Its tentacles sting everything except the clownfish that live among them.', 25],
        10: ['Giant kelp', 'It can grow 60 cm in a single day, held upright by gas-filled bladders.', 55],
        11: ['Sea fan', 'A colony of tiny polyps, spread across the current like a net to catch food.', 35],
        12: ['Stone', 'Worn smooth by currents over thousands of years, and home to sponges and algae.', 35],
        13: ['Sunken ruins', 'Atlantis is a legend, first told by Plato around 360 BC.', 70],
        14: ['Shipwreck', 'Wrecks become artificial reefs; corals and fish move in within a few years.', 80],
        15: ['Sunken plane', 'Planes lost at sea turn into reefs too, crusted in coral and alive with fish.', 70],
        20: ['Sardines', 'They school by the thousands, turning together to dazzle predators.', 35],
        21: ['Yellow tang', 'A reef grazer that keeps algae in check. That white spike by its tail is as sharp as a scalpel.', 35],
        22: ['Blue tang', 'A surgeonfish that grazes algae off the reef, armed with a blade-like spine at its tail.', 35],
        23: ['Clownfish', 'It lives among stinging anemones, protected by a coat of mucus.', 35],
        24: ['Moorish idol', 'A reef fish named for the Moors of Africa, said to bring luck. Its dorsal fin trails like a pennant.', 35],
        30: ['Humpback whale', 'Humpbacks sing complex songs that can last for hours and carry for miles.', 100],
        31: ['Manta ray', 'Mantas have one of the largest brains for their size of any fish.', 70],
        32: ['Grey reef shark', 'A curious, fast hunter of coral reefs, most active at night.', 70],
        33: ['Hammerhead shark', 'Its wide head spreads out its senses, helping it find prey hiding in the sand.', 70],
        34: ['Bottlenose dolphin', 'Dolphins call one another by signature whistles, and sleep with half their brain at a time.', 70],
        35: ['Jellyfish', 'Drifting through the seas for over 500 million years, with no brain, heart or bones.', 50],
        36: ['Green sea turtle', 'Turtles have swum the seas for over 100 million years. Females return to the beach where they hatched to nest.', 55],
        37: ['Stingray', 'It hides under the sand and finds its prey by sensing their faint electric fields.', 45],
    };
    const pick = { at: 0, px: new Uint8Array(28), cand: 0, candN: 0, shown: 0 };
    const tag = (() => {
        let el = null, nameEl, factEl, shown = 0, until = 0;
        const GLYPHS = '!<>-_\\/[]{}=+*^?#ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        function scramble(node, text, dur) {
            const t0 = performance.now();
            clearInterval(node._scr);
            const step = () => {
                const k = Math.min(1, (performance.now() - t0) / dur), n = Math.floor(k * text.length);
                node.textContent = text.slice(0, n) + [...text.slice(n)].map(c => c === ' ' ? ' ' : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]).join('');
                if (k >= 1) clearInterval(node._scr);
            };
            step();                                    // straight away, so the old name never sits over the new fact
            node._scr = setInterval(step, 40);
        }
        function build() {
            el = document.createElement('div');
            el.className = 'sp-label oc-label';
            el.setAttribute('aria-live', 'polite');
            el.innerHTML = '<b class="sp-name"></b><span class="sp-fact"></span>';
            document.body.appendChild(el);
            nameEl = el.querySelector('.sp-name'); factEl = el.querySelector('.sp-fact');
        }
        return {
            show(code) {
                if (!el) build();
                if (!code) { shown = 0; el.classList.remove('on'); return; }
                until = performance.now() + 2600;
                if (code === shown) return;
                shown = code;
                const [name, fact] = INFO[code];
                el.classList.add('on');
                scramble(nameEl, name, 450);
                factEl.textContent = fact;
            },
            tick() { if (el && shown && performance.now() > until) { shown = 0; el.classList.remove('on'); } },
            on() { return !!shown; },
        };
    })();
    // Of the seven points, animals win over plants and wrecks, which win over the seabed; then the nearest.
    // A new name needs to be seen twice in a row before it appears (so a fish darting past doesn't flash a label),
    // and a name that's showing stays while any of the points still sees it.
    function seen(px) {
        let best = 0, bestScore = Infinity, still = false;
        for (let i = 0; i < 7; i++) {
            const code = px[i * 4], dist = px[i * 4 + 1] / 255 * 100, info = INFO[code];
            if (!info || dist > info[2]) continue;
            if (code === pick.shown) still = true;
            const tier = code >= 20 ? 0 : code >= 10 ? 1 : 2;
            const score = tier * 10 + dist / info[2];
            if (score < bestScore) { bestScore = score; best = code; }
        }
        if (still && (best === pick.shown || best < 20 || pick.shown >= 20)) best = pick.shown;   // keep what's showing unless an animal appears
        if (best && best === pick.cand) { if (++pick.candN >= 2) { tag.show(best); pick.shown = best; } }
        else { pick.cand = best; pick.candN = 1; }
        if (best && best === pick.shown) tag.show(best);
        tag.tick();
        if (!tag.on()) pick.shown = 0;
    }

    function wire() {
        addEventListener('pointermove', e => {
            aim.x = e.clientX / innerWidth; aim.y = 1 - e.clientY / innerHeight; aim.on = true;
            if (drag && S && S.under) {
                const dx = e.clientX - drag.x, dy = e.clientY - drag.y, now = performance.now();
                const dtm = Math.max(16, now - drag.at) / 1000;
                cam.yaw -= dx * 0.004;
                cam.pitch = Math.max(-1.25, Math.min(1.1, cam.pitch + dy * 0.003));
                cam.boost = Math.min(6, cam.boost + Math.hypot(dx, dy) / dtm * 0.002);   // a quick swipe swims you forward
                drag.x = e.clientX; drag.y = e.clientY; drag.at = now;
            }
        });
        addEventListener('pointerdown', e => {
            if (!S || !S.under || e.pointerType === 'mouse' || e.target.closest('button')) return;
            drag = { x: e.clientX, y: e.clientY, at: performance.now() };
            cam.yawV = cam.pitchV = 0;
        });
        const end = () => { drag = null; };
        addEventListener('pointerup', end);
        addEventListener('pointercancel', end);
        addEventListener('pointerleave', () => { aim.on = false; });
        addEventListener('resize', () => { if (S) resize(); });
    }

    if (/[?&]debug/.test(location.search)) window.OceanDebug = { cam, aim, sharedFloor, bodies, listBodies, pick, get S() { return S; } };   // for testing only
    return { _cam: cam, init, warm, setQuality, get ready() { return ready; }, start, step, rewind, stop, K, get active() { return !!S; }, get ok() { return ok; } };
})();
