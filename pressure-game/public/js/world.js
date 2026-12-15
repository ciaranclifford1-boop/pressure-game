// The ocean: streamed terrain chunks, biome dressing, landmarks, light and life
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { terrainH, rng, fbm, noise, smooth, clamp, lerp, WORLD, OUTPOST, DOCK, OUTPOSTS, LANDMARKS, SITES, ZONES, zoneOf, LEVELS, HAZARDS, HAZ_R, MEGA } from './util.js';
import { T, M } from './assets.js';

export const U = { sub: { value: new THREE.Vector3() }, subI: { value: 0 }, time: { value: 0 }, caus: { value: 1 }, cam: { value: new THREE.Vector3() }, fogC: { value: new THREE.Color() }, fogD: { value: .01 }, ray: { value: 1 }, surf: { value: 1 }, deep: { value: 0 } };
const std = o => new THREE.MeshStandardMaterial(o);
const CS = 240, SEG = 48;
// the sub's lamp-glow, added only to the seabed materials so it never lights the cabin
function withGlow(prev) {
  return (s, r) => {
    if (prev) prev(s, r);
    s.uniforms.uSub = U.sub; s.uniforms.uSubI = U.subI;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSW;').replace('#include <project_vertex>', `#include <project_vertex>
      vec4 sw4 = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        sw4 = instanceMatrix * sw4;
      #endif
      vSW = (modelMatrix * sw4).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSW; uniform vec3 uSub; uniform float uSubI;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float sd = distance(vSW, uSub); float gl = uSubI * 2.6 / (1.0 + sd * sd * .0005) * (1.0 - smoothstep(90., 170., sd)); totalEmissiveRadiance += diffuseColor.rgb * vec3(.5, .68, .95) * gl; }`);
  };
}

const CAUSTIC = `vec2 h22(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
float cau(vec2 p,float t){vec2 i=floor(p),f=fract(p);float d1=8.,d2=8.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);vec2 o=h22(i+g);o=.5+.5*sin(t+6.2831*o);float d=length(g+o-f);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}return d2-d1;}`;

export function buildWorld(scene) {
  const W = { chunks: new Map(), landmarks: [], vents: [] };
  // ---------- shared materials / geometries ----------
  const tmat = std({ vertexColors: true, roughness: .95, metalness: 0 });
  tmat.onBeforeCompile = withGlow(s => {
    s.uniforms.uT = U.time; s.uniforms.uCaus = U.caus;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(transformed,1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uT; uniform float uCaus; varying vec3 vW; ${CAUSTIC}
      float h13(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 P=vW*.22; float e=.35; float n0=vn(P)+.5*vn(P*2.7); vec3 gr=vec3(vn(P+vec3(e,0,0))+.5*vn((P+vec3(e,0,0))*2.7)-n0, vn(P+vec3(0,e,0))+.5*vn((P+vec3(0,e,0))*2.7)-n0, vn(P+vec3(0,0,e))+.5*vn((P+vec3(0,0,e))*2.7)-n0)/e;
        vec3 gv=(viewMatrix*vec4(gr,0.)).xyz; normal=normalize(normal-gv*.55); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float n3=vn(vW*.09)*.55+vn(vW*.37)*.3+vn(vW*1.3)*.15; diffuseColor.rgb*=.62+.7*n3; diffuseColor.rgb*=.88+.14*sin(vW.y*.55+n3*5.); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float dep=-vW.y; float cf=uCaus*(1.0-smoothstep(8.,130.,dep));
      if(cf>0.001){ float c1=cau(vW.xz*.16,uT*.7), c2=cau(vW.xz*.29+3.,uT*1.05);
        float cc=pow(1.0-smoothstep(0.,.22,c1),3.)+pow(1.0-smoothstep(0.,.25,c2),3.)*.55;
        totalEmissiveRadiance += vec3(.55,.85,.95)*cc*cf*diffuseColor.rgb*1.1; }
      float bio=smoothstep(900.,2000.,dep); if(bio>0.0){ vec2 cl=floor(vW.xz*1.1); float hs=fract(sin(dot(cl,vec2(12.9898,78.233)))*43758.5453);
        if(hs>.978){ float dd=length(fract(vW.xz*1.1)-.5); totalEmissiveRadiance += mix(vec3(.2,1.,.9),vec3(.8,.3,1.),step(.99,hs))*(1.-smoothstep(.04,.18,dd))*bio*(.6+.4*sin(uT*2.+hs*90.))*4.; } }
      float lava=smoothstep(2650.,2800.,dep)*(1.-smoothstep(3050.,3200.,dep)); if(lava>0.){ float n=cau(vW.xz*.05,0.); totalEmissiveRadiance += vec3(1.,.25,.05)*pow(1.-smoothstep(0.,.05,n),2.)*lava*1.1; }`);
  });
  const G = {};
  G.rock = (() => { const g = new THREE.IcosahedronGeometry(1, 2); const p = g.attributes.position; const v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + noise(v.x * 2.1 + 5, v.y * 2.1 + v.z * 1.3) * .45; p.setXYZ(i, v.x * k, v.y * k * .75, v.z * k); } g.computeVertexNormals(); return g; })();
  G.kelp = new THREE.PlaneGeometry(1.4, 1, 1, 14); G.kelp.translate(0, .5, 0);
  G.brain = new THREE.SphereGeometry(1, 14, 10).scale(1, .55, 1);
  G.tube = mergeGeometries([0, 1, 2, 3, 4].map(i => { const c = new THREE.CylinderGeometry(.12, .2, 1.4 + i * .2, 7, 1, true); c.translate(Math.cos(i * 1.3) * .3, .7, Math.sin(i * 1.3) * .3); return c; }));
  G.fan = new THREE.CircleGeometry(1.2, 18, 0, Math.PI);
  G.anem = mergeGeometries([0, 1, 2, 3, 4, 5, 6].map(i => { const c = new THREE.ConeGeometry(.08, 1.1, 5); c.translate(0, .55, 0); c.rotateZ((i - 3) * .22); c.rotateY(i * .9); return c; }));
  G.col = new THREE.CylinderGeometry(1, 1.1, 1, 12); G.col.translate(0, .5, 0);
  G.box = new THREE.BoxGeometry(1, 1, 1);
  G.barrel = new THREE.CylinderGeometry(.6, .6, 1.4, 10);
  G.rib = new THREE.TorusGeometry(1, .06, 6, 16, Math.PI);
  G.worm = mergeGeometries([new THREE.CylinderGeometry(.12, .15, 1, 6).translate(0, .5, 0)]);
  G.wormTip = new THREE.SphereGeometry(.2, 8, 6);
  G.crystal = new THREE.OctahedronGeometry(1, 0);
  const nonIdx = g => g.index ? g.toNonIndexed() : g;
  G.stag = mergeGeometries([[0, 0, 0, 1.6], [.35, .9, .5, .9], [-.4, .8, .7, .8], [.1, 1.1, -.6, .7], [-.2, .5, -.4, .6]].map(([x, y, a, h], i) => { const c = new THREE.CylinderGeometry(.06, .12, h, 6); c.translate(0, h / 2, 0); c.rotateZ(a * (i % 2 ? 1 : -1)); c.translate(x, i ? y : 0, 0); return c; }));
  G.table = mergeGeometries([new THREE.CylinderGeometry(.12, .18, .8, 7).translate(0, .4, 0), new THREE.CylinderGeometry(1.3, 1.1, .18, 16).translate(0, .85, 0)]);
  G.sponge = new THREE.CylinderGeometry(.45, .3, 1.3, 12, 1, true).translate(0, .65, 0);
  G.urchin = mergeGeometries([nonIdx(new THREE.IcosahedronGeometry(.25, 1)), ...[...Array(18)].map((_, i) => { const c = nonIdx(new THREE.ConeGeometry(.03, .5, 4)); c.translate(0, .35, 0); c.rotateX((i * 2.4) % 3.1); c.rotateY(i * 1.7); return c; })]);
  G.star = mergeGeometries([0, 1, 2, 3, 4].map(i => { const c = new THREE.ConeGeometry(.12, .6, 5); c.rotateZ(-Math.PI / 2); c.translate(.3, 0, 0); c.scale(1, .35, 1); c.rotateY(i * Math.PI * 2 / 5); return c; }));
  G.clam = mergeGeometries([new THREE.SphereGeometry(.7, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .45, .8), new THREE.SphereGeometry(.7, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .45, .8).rotateX(-.9).translate(0, .05, -.2)]);
  G.vase = (() => { const pr = [[0, 0], [.3, .05], [.25, .6], [.4, 1.4], [.55, 2.0], [.5, 2.05]].map(([r, y]) => new THREE.Vector2(r, y)); return new THREE.LatheGeometry(pr, 14); })();
  G.pen = mergeGeometries([new THREE.CylinderGeometry(.03, .05, 1.2, 5).translate(0, .6, 0), ...[...Array(8)].map((_, i) => new THREE.BoxGeometry(.5 - i * .04, .02, .1).translate(0, .5 + i * .1, 0).rotateY(i * .4))]);
  G.lily = mergeGeometries([new THREE.CylinderGeometry(.03, .05, 1.6, 5).translate(0, .8, 0), ...[0, 1, 2, 3, 4].map(i => new THREE.TorusGeometry(.35, .03, 4, 10, Math.PI).rotateX(Math.PI / 2).rotateZ(.8).translate(.3, 1.6, 0).rotateY(i * 1.26))]);
  const kc = document.createElement('canvas'); kc.width = 64; kc.height = 512; { const g = kc.getContext('2d'); g.fillStyle = '#5a7a2a'; g.fillRect(29, 0, 6, 512); for (let y = 20; y < 500; y += 26) for (const s of [-1, 1]) { g.fillStyle = y % 52 ? '#6f9a33' : '#8bb33f'; g.beginPath(); g.ellipse(32 + s * 14, y, 14, 9, s * .5, 0, 7); g.fill(); } }
  const kt = new THREE.CanvasTexture(kc); kt.colorSpace = THREE.SRGBColorSpace;
  const MT = {};
  MT.rock = std({ color: 0xffffff, roughness: .95, flatShading: true });
  MT.kelp = std({ map: kt, alphaTest: .5, side: THREE.DoubleSide, roughness: .8, color: 0xd0e0b0 });
  MT.kelp.onBeforeCompile = s => { s.uniforms.uT = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 ip=instanceMatrix[3]; float hh=position.y; transformed.x+=sin(uT*1.1+ip.x*.3+ip.z*.2+hh*2.4)*hh*hh*1.6; transformed.z+=cos(uT*.8+ip.x*.2+hh*2.)*hh*hh*1.0;`); };
  MT.coral = std({ roughness: .75, emissive: 0x111111 });
  MT.fan = std({ roughness: .75, side: THREE.DoubleSide });
  MT.glow = new THREE.MeshBasicMaterial({ color: 0xffffff });
  MT.stone = M.stone;
  MT.wood = std({ color: 0x4a3a2a, roughness: .95, side: THREE.DoubleSide });
  MT.rust = std({ color: 0x6a3d28, roughness: .85, metalness: .5, side: THREE.DoubleSide });
  MT.bone = std({ color: 0xd8d0bc, roughness: .7 });
  MT.worm = std({ color: 0xe8e0e8, roughness: .6 });
  MT.cr1 = std({ color: 0x6a3cff, emissive: 0x5a20ff, emissiveIntensity: 1.6, roughness: .2, flatShading: true });
  MT.cr2 = std({ color: 0x40d0ff, emissive: 0x1090ff, emissiveIntensity: 1.4, roughness: .2, flatShading: true });
  MT.vent = std({ color: 0x1a1414, roughness: 1 });
  MT.lava = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.2, .2) });
  MT.rune = new THREE.MeshBasicMaterial({ color: new THREE.Color(.4, 3, 3.6) });
  MT.reef = std({ roughness: .7, emissive: 0x0c0c0c });
  MT.sponge = std({ roughness: .9, side: THREE.DoubleSide });
  MT.glass = std({ color: 0xe8f4ff, roughness: .2, transparent: true, opacity: .55, emissive: 0x4a90b0, emissiveIntensity: .8, side: THREE.DoubleSide, depthWrite: false });
  MT.megaS = std({ map: T.stone, color: 0xc8bfae, roughness: .95, emissive: 0x0d0f12 }); MT.megaD = std({ map: T.stone, color: 0x4a4858, roughness: .6, metalness: .3, emissive: 0x0b0d16 }); MT.megaB = std({ color: 0xd8d0bc, roughness: .75, emissive: 0x15130f }); MT.megaO = std({ color: 0x08080d, roughness: .15, metalness: .9 });
  MT.mine = std({ color: 0x2a2e30, roughness: .5, metalness: .8 }); MT.chain = std({ color: 0x3a3632, roughness: .8, metalness: .6 });
  for (const k of ['rock', 'coral', 'fan', 'wood', 'rust', 'bone', 'worm', 'vent', 'reef', 'sponge', 'mine', 'chain', 'megaS', 'megaD', 'megaB', 'megaO']) MT[k].onBeforeCompile = withGlow(null);
  M.stone.onBeforeCompile = withGlow(null);
  const corPal = [0xff6f91, 0xff9a3c, 0xc86bfa, 0x2ec4b6, 0xf2d24b, 0xe84a5f, 0x7bdff2].map(h => new THREE.Color(h));
  const glowPal = [new THREE.Color(.3, 3, 2.4), new THREE.Color(2.6, .6, 3.2), new THREE.Color(.5, 1.6, 3.6), new THREE.Color(3.4, 1.4, .4)];
  const rockPal = [[0x6b665c, 0x5a5f55, 0x7a6f5c], [0x55604f, 0x4a5544, 0x6b6a52], [0x4a4d52, 0x55575c, 0x3f4247], [0x3a4446, 0x48514f, 0x2f3638], [0x2a2628, 0x342c2c, 0x1f1c20], [0x2a2235, 0x231c2c, 0x352a40]].map(a => a.map(h => new THREE.Color(h)));
  // vent smoke material
  const smokeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, uniforms: { uT: U.time, uTex: { value: T.glow } },
    vertexShader: `attribute float aS; uniform float uT; varying float vA; void main(){ float t=fract(uT*.07+aS); vec3 p=position+vec3(sin(aS*40.+t*6.)*(1.+t*5.),t*70.,cos(aS*31.+t*5.)*(1.+t*5.)); vA=(1.-t)*smoothstep(0.,.05,t); vec4 mv=modelViewMatrix*vec4(p,1.); gl_PointSize=(2.+t*16.)*(80./max(-mv.z,1.)); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D uTex; varying float vA; void main(){ float a=texture2D(uTex,gl_PointCoord).a; gl_FragColor=vec4(vec3(1.,.45,.2)*a*vA*.45,1.); }`
  });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const place = (im, i, x, y, z, ry, sx, sy = sx, sz = sx, rx = 0, rz = 0) => { e.set(rx, ry, rz); q.setFromEuler(e); m4.compose(v.set(x, y, z), q, sc.set(sx, sy, sz)); im.setMatrixAt(i, m4); };
  function vent(group, x, y, z, h, list) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(.8, 3, h, 9), MT.vent); c.position.set(x, y + h / 2 - 1, z); group.add(c);
    const gl = new THREE.Mesh(new THREE.CylinderGeometry(.75, .75, .4, 9), MT.lava); gl.position.set(x, y + h - .9, z); group.add(gl);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xff6a20, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); sp.scale.setScalar(10); sp.position.set(x, y + h, z); group.add(sp);
    list.push([x, y + h, z]);
  }
  function smokeFor(group, list, per = 70) {
    if (!list.length) return; const N = list.length * per, p = new Float32Array(N * 3), s = new Float32Array(N);
    for (let i = 0; i < N; i++) { p.set(list[i % list.length], i * 3); s[i] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    const pts = new THREE.Points(g, smokeMat); pts.frustumCulled = false; group.add(pts);
  }

  // ---------- terrain chunk ----------
  const tcol = [[0, 0xb3a274], [60, 0x9a8c68], [150, 0x667052], [320, 0x5d6a58], [460, 0x5a5e62], [860, 0x4b5b5c], [1450, 0x4a5254], [1840, 0x4a4650], [2350, 0x3a2e30], [2990, 0x483c58], [3890, 0x4a4558], [5200, 0x44404e], [11000, 0x6a6a72]].map(([d, c]) => [d, new THREE.Color(c)]);
  const tmpC = new THREE.Color(), rockC = new THREE.Color(0x3c3f45), mossC = new THREE.Color(0x5f8f6a);
  function depthColor(d, out) { let i = 0; while (i < tcol.length - 2 && d > tcol[i + 1][0]) i++; return out.copy(tcol[i][1]).lerp(tcol[i + 1][1], clamp((d - tcol[i][0]) / (tcol[i + 1][0] - tcol[i][0]), 0, 1)); }
  function buildChunk(cx, cz) {
    const x0 = cx * CS, z0 = cz * CS; const g = new THREE.Group(); g.userData.cx = cx; g.userData.cz = cz;
    const geo = new THREE.PlaneGeometry(CS, CS, SEG, SEG); geo.rotateX(-Math.PI / 2); geo.translate(x0 + CS / 2, 0, z0 + CS / 2);
    const pos = geo.attributes.position, nrm = geo.attributes.normal, col = new Float32Array(pos.count * 3), st = CS / SEG, e2 = st;
    // sample the height grid once (with a one-cell border) and take normals from neighbours — ~5x fewer terrain lookups
    const NG = SEG + 3, HG = new Float32Array(NG * NG); let dMin = 1e9, dMax = -1e9;
    for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) { const h = terrainH(x0 + (i - 1) * st, z0 + (j - 1) * st); HG[j * NG + i] = h; if (-h < dMin) dMin = -h; if (-h > dMax) dMax = -h; }
    g.userData.dr = [dMin, dMax];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i); const gi = Math.round((x - x0) / st) + 1, gj = Math.round((z - z0) / st) + 1; const h = HG[gj * NG + gi]; pos.setY(i, h);
      const nx = HG[gj * NG + gi - 1] - HG[gj * NG + gi + 1], nz = HG[(gj - 1) * NG + gi] - HG[(gj + 1) * NG + gi]; const l = Math.hypot(nx, 2 * e2, nz); nrm.setXYZ(i, nx / l, 2 * e2 / l, nz / l);
      const d = -h; depthColor(d, tmpC); const n = fbm(x * .03, z * .03, 3);
      tmpC.multiplyScalar((.85 + n * .4) * (1 + Math.sin(d * .045) * .12)); if (n > .15 && d < 250) tmpC.lerp(mossC, smooth(.15, .4, n) * .5);
      const slope = 1 - 2 * e2 / l; tmpC.lerp(rockC.setHex(d > 1500 ? 0x34303a : 0x3c3f45).multiplyScalar(1 + Math.sin(d * .03) * .25), smooth(.15, .45, slope) * .85);
      col[i * 3] = tmpC.r; col[i * 3 + 1] = tmpC.g; col[i * 3 + 2] = tmpC.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.add(new THREE.Mesh(geo, tmat));
    // dressing — chosen per spot by its depth and slope
    const R = rng((cx * 73856093) ^ (cz * 19349663));
    const spot = () => { const x = x0 + R() * CS, z = z0 + R() * CS; const h = terrainH(x, z); const sl = Math.abs(terrainH(x + 3, z) - h) + Math.abs(terrainH(x, z + 3) - h); return [x, h, z, -h, sl]; };
    const inst = (geoK, mat, n, d0, d1, maxSlope, fn, colors) => { if (g.userData.dr && (g.userData.dr[1] < d0 || g.userData.dr[0] > d1)) return null; const im = new THREE.InstancedMesh(G[geoK], mat, n); let k = 0; for (let i = 0; i < n * 1.6 && k < n; i++) { const s = spot(); if (s[3] < d0 || s[3] > d1 || s[4] > maxSlope) continue; if (Math.hypot(s[0] - OUTPOST.x, s[2] - OUTPOST.z) < 30) continue; if (fn(im, k, s) === false) continue; if (colors) im.setColorAt(k, colors[(R() * colors.length) | 0]); k++; } im.count = k; if (k) g.add(im); else im.dispose(); return im; };
    const cd = -terrainH(x0 + CS / 2, z0 + CS / 2); const zone = zoneOf(cd);
    const LV = (a2, b2) => [LEVELS[a2].top - 25, LEVELS[b2].d + 40];
    const [K0, K1] = LV(0, 3), [W0, W1] = LV(4, 5), [R0a, R1a] = LV(6, 8), [B0, B1] = LV(9, 10), [C0] = LV(11, 11), [D0] = LV(12, 12);
    g.userData.decor = () => {
      inst('rock', MT.rock, 70, 0, 99999, 99, (im, k, s) => { const z = zoneOf(s[3]); const sz = 1 + Math.pow(R(), 3) * (8 + z * 3); place(im, k, s[0], s[1] - sz * .3, s[2], R() * 6, sz, sz * (.6 + R() * .6), sz * (.8 + R() * .5), R() * .4, R() * .4); }, rockPal[Math.min(5, zone >> 1)]);
      inst('kelp', MT.kelp, 160, K0, K1 - 60, 3, (im, k, s) => { place(im, k, s[0], s[1] - .3, s[2], R() * 6.28, 1 + R() * .6, 10 + R() * 30, 1); });
      // coral reefs: dense colourful patches on the upper levels
      if (cd > K0 - 30 && cd < K1) {
        const reefs = []; for (let i = 0; i < 6; i++) { const s = spot(); if (s[4] < 4) reefs.push(s); }
        const near = () => { const c = reefs[(R() * reefs.length) | 0]; const a = R() * 6.28, d = Math.pow(R(), .7) * (14 + R() * 18); const x = c[0] + Math.cos(a) * d, z = c[2] + Math.sin(a) * d; return [x, terrainH(x, z), z]; };
        const reefInst = (geoK, mat, n, fn, cols) => { if (!reefs.length) return; const im = new THREE.InstancedMesh(G[geoK], mat, n); for (let k = 0; k < n; k++) { const p = near(); fn(im, k, p); if (cols) im.setColorAt(k, cols[(R() * cols.length) | 0]); } g.add(im); };
        reefInst('brain', MT.reef, 40, (im, k, p) => { const z = 1 + R() * 2.6; place(im, k, p[0], p[1] - .2, p[2], R() * 6, z, z, z); }, corPal);
        reefInst('stag', MT.reef, 70, (im, k, p) => { const z = 1.4 + R() * 2.4; place(im, k, p[0], p[1] - .1, p[2], R() * 6, z, z, z); }, corPal);
        reefInst('table', MT.reef, 18, (im, k, p) => { const z = 1.3 + R() * 2; place(im, k, p[0], p[1], p[2], R() * 6, z, z * (.7 + R() * .5), z); }, corPal);
        reefInst('tube', MT.reef, 30, (im, k, p) => { const z = .7 + R() * 1.4; place(im, k, p[0], p[1] - .1, p[2], R() * 6, z, z * 1.5, z); }, corPal);
        reefInst('fan', MT.fan, 26, (im, k, p) => { const z = 1 + R() * 2; place(im, k, p[0], p[1] + z * .9, p[2], R() * 6, z, z, z); }, corPal);
        reefInst('sponge', MT.sponge, 16, (im, k, p) => { const z = .8 + R() * 1.4; place(im, k, p[0], p[1] - .1, p[2], R() * 6, z, z, z); }, [new THREE.Color(0xd46a2a), new THREE.Color(0x9a3a7a), new THREE.Color(0xe0b040)]);
        reefInst('anem', MT.glow, 30, (im, k, p) => { place(im, k, p[0], p[1], p[2], R() * 6, .6 + R()); }, corPal.map(c => c.clone().multiplyScalar(1.3)));
        reefInst('clam', MT.reef, 6, (im, k, p) => { const z = .8 + R() * 1.2; place(im, k, p[0], p[1] + .1, p[2], R() * 6, z); }, [new THREE.Color(0x6a9ab0), new THREE.Color(0x8a6ab0)]);
      }
      inst('urchin', MT.reef, 30, K0, W1, 3, (im, k, s) => { place(im, k, s[0], s[1] + .1, s[2], R() * 6, .6 + R() * .6); }, [new THREE.Color(0x2a1a3a), new THREE.Color(0x5a1a2a), new THREE.Color(0x1a1a1a)]);
      inst('star', MT.reef, 30, K0, R1a, 3, (im, k, s) => { place(im, k, s[0], s[1] + .05, s[2], R() * 6, .7 + R() * .8); }, [new THREE.Color(0xe0602a), new THREE.Color(0xd04060), new THREE.Color(0xe0b040), new THREE.Color(0x8050c0)]);
      inst('barrel', MT.wood, 25, W0, W1, 3, (im, k, s) => { place(im, k, s[0], s[1] + .5, s[2], R() * 3, 1, 1, 1, R() * 2, R() * 2); });
      inst('box', MT.wood, 25, W0, W1, 3, (im, k, s) => { place(im, k, s[0], s[1] + .3, s[2], R() * 3, .3 + R() * .4, .2, 4 + R() * 6, R() * .3, R() * .3); });
      inst('sponge', MT.sponge, 30, W0, B1, 3, (im, k, s) => { const z = 1 + R() * 2; place(im, k, s[0], s[1] - .1, s[2], R() * 6, z, z * 1.4, z); }, [new THREE.Color(0xa05a3a), new THREE.Color(0x7a6a4a), new THREE.Color(0xb08a5a)]);
      inst('fan', MT.fan, 26, W0, R1a, 2.5, (im, k, s) => { const z = 2 + R() * 3; place(im, k, s[0], s[1] + z * .9, s[2], R() * 6, z, z, z); }, [new THREE.Color(0xc04030), new THREE.Color(0xe09030), new THREE.Color(0xd0d0c0)]);
      if (R() < .55) { const s = spot(); if (s[3] > W0 && s[3] < W1 && s[4] < 3) { const w = smallWreck(R); w.position.set(s[0], s[1] + 1.4, s[2]); w.rotation.set(0, R() * 6, (R() - .5) * .8); g.add(w); } }
      inst('col', MT.stone, 22, R0a, R1a, 3, (im, k, s) => { const br = R() < .4; place(im, k, s[0], s[1] - .5, s[2], 0, 1.1, br ? 3 + R() * 6 : 10 + R() * 10, 1.1, br ? (R() - .5) * .6 : 0, br ? (R() - .5) * .6 : 0); });
      inst('box', MT.stone, 40, R0a, R1a, 4, (im, k, s) => { const z = 1.5 + R() * 3.5; place(im, k, s[0], s[1] + z * .2, s[2], R() * 3, z * 1.6, z, z, R() * .5, R() * .5); });
      { const s = spot(); if (s[3] > R0a && s[3] < R1a && R() < .6) { const r = new THREE.Mesh(G.box, MT.rune); r.scale.set(14, .4, .25); r.position.set(s[0], s[1] + 1.5, s[2]); r.rotation.y = R() * 3; g.add(r); } }
      inst('lily', MT.bone, 40, R0a, 99999, 3, (im, k, s) => { place(im, k, s[0], s[1], s[2], R() * 6, .8 + R() * 1.2); }, [new THREE.Color(0xd8c0a0), new THREE.Color(0xc06080), new THREE.Color(0xe0e0d0)]);
      inst('rib', MT.bone, 12, B0, B1, 3, (im, k, s) => { const z = 4 + R() * 7; place(im, k, s[0], s[1] - .5, s[2], R() * 6, z, z * 1.3, z); });
      { const vl = []; const [V0, V1] = LV(10, 10); for (let i = 0; i < 2; i++) { const s = spot(); if (s[3] > V0 && s[3] < V1 && s[4] < 3 && R() < .5) vent(g, s[0], s[1], s[2], 6 + R() * 10, vl); } smokeFor(g, vl, 50); }
      inst('vase', MT.glass, 26, B0, 99999, 3, (im, k, s) => { const z = .8 + R() * 1.6; place(im, k, s[0], s[1] - .1, s[2], R() * 6, z); });
      inst('pen', MT.glow, 40, B0, 99999, 3, (im, k, s) => { place(im, k, s[0], s[1], s[2], R() * 6, 1 + R() * 1.5); }, glowPal);
      inst('crystal', MT.cr1, 12, C0, 99999, 6, (im, k, s) => { const z = 1.5 + R() * 4; place(im, k, s[0], s[1] + z, s[2], R() * 3, z * .5, z * 2.6, z * .5, (R() - .5) * .8, (R() - .5) * .8); });
      inst('worm', MT.worm, 160, D0, 99999, 3, (im, k, s) => { place(im, k, s[0], s[1] - .2, s[2], R() * 6, .7, 1 + R() * 3, .7, (R() - .5) * .3, (R() - .5) * .3); });
      inst('anem', MT.glow, 50, D0, 99999, 3, (im, k, s) => { place(im, k, s[0], s[1], s[2], R() * 6, 1.5 + R() * 2); }, [new THREE.Color(3.6, .3, 1.2), new THREE.Color(.3, 3.4, 2.6)]);
      inst('anem', MT.glow, 40, R0a, 99999, 999, (im, k, s) => { if (s[4] < 6) return false; place(im, k, s[0], s[1], s[2], R() * 6, 1 + R() * 2, 1 + R() * 2, 1 + R() * 2, (R() - .5) * 2, (R() - .5) * 2); }, glowPal);
    };
    scene.add(g); return g;
  }
  function smallWreck(R) {
    const w = new THREE.Group(); const hullG = new THREE.CylinderGeometry(3, 2.2, 16, 12, 2, true, Math.PI / 2, Math.PI); hullG.rotateX(Math.PI / 2);
    w.add(new THREE.Mesh(hullG, R() < .5 ? MT.wood : MT.rust)); const m = new THREE.Mesh(new THREE.CylinderGeometry(.25, .3, 10, 6), MT.wood); m.position.set(0, 4, -2); m.rotation.x = .4; w.add(m);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(3, 2, 4), MT.rust); cab.position.set(0, .6, 3); w.add(cab); return w;
  }
  W.updateChunks = (cam, budget = 1) => {
    const ccx = Math.floor(cam.x / CS), ccz = Math.floor(cam.z / CS); const want = new Set(); const R2 = 3;
    const todo = [];
    for (let dz = -R2; dz <= R2; dz++) for (let dx = -R2; dx <= R2; dx++) {
      const cx = ccx + dx, cz = ccz + dz; if ((cx + 1) * CS < WORLD.x0 || cx * CS > WORLD.x1 || (cz + 1) * CS < WORLD.z0 || cz * CS > WORLD.z1) continue;
      const mx = (cx + .5) * CS, mz = (cz + .5) * CS; const d = Math.hypot(mx - cam.x, mz - cam.z); if (d > 780) continue;
      const k = cx + ',' + cz; want.add(k); if (!W.chunks.has(k)) todo.push([d, cx, cz, k]);
    }
    todo.sort((a, b) => a[0] - b[0]);
    // dress one chunk per frame first (cheap), then build at most `budget` new terrain chunks
    let dressed = 0; for (const g of W.chunks.values()) { if (g.userData.decor && dressed < budget && Math.hypot((g.userData.cx + .5) * CS - cam.x, (g.userData.cz + .5) * CS - cam.z) < 600) { g.userData.decor(); g.userData.decor = null; dressed++; } }
    if (budget > 50 || !dressed) for (const [, cx, cz, k] of todo.slice(0, budget)) W.chunks.set(k, buildChunk(cx, cz));
    for (const [k, g] of W.chunks) if (!want.has(k)) { const ccx2 = g.userData.cx, ccz2 = g.userData.cz; const d = Math.hypot((ccx2 + .5) * CS - cam.x, (ccz2 + .5) * CS - cam.z); if (d > 1000) { scene.remove(g); g.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh && o.geometry && !Object.values(G).includes(o.geometry)) o.geometry.dispose(); else if (o.isPoints) o.geometry.dispose(); }); W.chunks.delete(k); } }
    return todo.length;
  };

  // ---------- sky dome ----------
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: new THREE.Color() }, uBot: { value: new THREE.Color() }, uFog: U.fogC, uSun: { value: 1 } },
    vertexShader: `varying vec3 vD; void main(){ vD=normalize(position); vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader: `varying vec3 vD; uniform vec3 uTop,uBot,uFog; uniform float uSun; void main(){ float y=vD.y; vec3 c = y>0. ? mix(uFog,uTop,pow(y,.7)) : mix(uFog,uBot,pow(-y,.6));
      c += uSun*pow(max(0.,dot(vD,normalize(vec3(.25,1.,.15)))),40.)*vec3(.7,.95,1.)*.45; gl_FragColor=vec4(c,1.); }`
  }));
  sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky); W.sky = sky;
  // ---------- surface ----------
  const surf = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    uniforms: { uT: U.time, uCam: U.cam, uFog: U.fogC, uD: U.fogD, uA: U.surf },
    vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vW; uniform float uT,uD,uA; uniform vec3 uCam,uFog; ${CAUSTIC}
      void main(){ vec3 v=vW-uCam; float dist=length(v); float ct=abs(v.y)/dist; float win=smoothstep(.55,.8,ct); float c=cau(vW.xz*.05,uT*.6);
        vec3 col=mix(vec3(.08,.35,.45),vec3(.7,.92,1.0)*.95,win); col+=pow(1.-smoothstep(0.,.3,c),4.)*vec3(.6,.9,1.)*(.4+win);
        float f=1.-exp(-dist*uD*.55); col=mix(col,uFog,clamp(f,0.,1.)); gl_FragColor=vec4(col,uA*(.55+.45*win)); }`
  }));
  surf.rotation.x = Math.PI / 2; surf.position.y = -.5; scene.add(surf);
  // ---------- god rays ----------
  const rayMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uT: U.time, uI: U.ray, uCam: U.cam },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vW; uniform float uT,uI; uniform vec3 uCam;
      void main(){ float x=abs(vUv.x-.5)*2.; float a=pow(1.-x,2.)*pow(vUv.y,1.6); float d=length(vW.xz-uCam.xz);
        a*=1.-smoothstep(70.,120.,d); a*=smoothstep(4.,22.,d); a*=.55+.45*sin(uT*.6+vW.x*.05+vW.z*.07);
        gl_FragColor=vec4(vec3(.55,.85,1.)*a*uI*.32,1.); }`
  });
  const R0 = rng(99); const rays = []; for (let i = 0; i < 34; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), rayMat); m.userData = { ox: R0() * 240, oz: R0() * 240, w: 4 + R0() * 12, tilt: (R0() - .5) * .3 }; m.scale.set(m.userData.w, 130, 1); m.rotation.order = 'YXZ'; m.frustumCulled = false; scene.add(m); rays.push(m); }
  // ---------- marine snow + deep plankton (camera-wrapped) ----------
  function wrapPoints(N, box, colorFn, vsize, alphaMul, uniformsExtra = {}) {
    const p = new Float32Array(N * 3), c = new Float32Array(N * 3), s = new Float32Array(N);
    for (let i = 0; i < N; i++) { p[i * 3] = (R0() - .5) * box; p[i * 3 + 1] = (R0() - .5) * box; p[i * 3 + 2] = (R0() - .5) * box; c.set(colorFn(i), i * 3); s[i] = R0(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, vertexColors: true, uniforms: { uT: U.time, uCam: U.cam, uTex: { value: T.glow }, uB: { value: 1 }, ...uniformsExtra },
      vertexShader: `attribute float aS; uniform float uT; uniform vec3 uCam; varying vec3 vC; varying float vA; void main(){ vC=color; float H=${(box / 2).toFixed(1)};
        vec3 p=position+vec3(sin(uT*.3+aS*20.)*1.2,-uT*(.15+aS*.3)*${alphaMul.fall.toFixed(2)},cos(uT*.25+aS*13.)*1.2);
        p=mod(p-uCam+H,2.*H)-H+uCam; vec4 mv=modelViewMatrix*vec4(p,1.); float d=-mv.z; vA=(1.-smoothstep(H*.45,H*.95,d))*smoothstep(2.,7.,d)*${alphaMul.pulse ? '(.4+.6*pow(.5+.5*sin(uT*(1.+aS*2.)+aS*40.),3.))' : '1.'};
        gl_PointSize=${vsize}*(45./max(d,.5)); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D uTex; uniform float uB; varying vec3 vC; varying float vA; void main(){ float a=texture2D(uTex,gl_PointCoord).a; gl_FragColor=vec4(vC*a*vA*uB,1.); }`
    });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); return m;
  }
  W.snow = wrapPoints(3000, 120, () => [.34, .4, .43], '(1.0+aS*2.0)', { fall: 1 });
  const pal = [[.2, 1, .85], [.3, .7, 1], [.8, .35, 1], [.2, 1, .45], [1, .5, .2]];
  W.plankton = wrapPoints(1800, 220, i => pal[i % 5].map(x => x * 2.2), '(2.0+aS*3.5)', { fall: .1, pulse: true });

  // ---------- fish & jellies (wrapped around camera) ----------
  {
    const fg = mergeGeometries([new THREE.ConeGeometry(.16, .7, 6).rotateX(-Math.PI / 2), new THREE.ConeGeometry(.14, .25, 3).rotateX(Math.PI / 2).scale(.3, 1.2, 1).translate(0, 0, .45)]);
    const NS = 9, PER = 44; const im = new THREE.InstancedMesh(fg, std({ color: 0xa8c8dc, metalness: .8, roughness: .3, envMapIntensity: 1.5 }), NS * PER); im.frustumCulled = false;
    const cc = [new THREE.Color(0xb8d8f0), new THREE.Color(0xffd27a), new THREE.Color(0x8fe3d0)]; for (let i = 0; i < NS * PER; i++) im.setColorAt(i, cc[Math.floor(i / PER) % 3]);
    W.schools = [...Array(NS)].map(() => ({ ox: R0() * 260, oz: R0() * 260, oy: (R0() - .5) * 40, r: 14 + R0() * 20, sp: .08 + R0() * .1, ph: R0() * 6, fish: [...Array(PER)].map(() => ({ a: R0() * 6.28, r: 1 + R0() * 5, h: (R0() - .5) * 4, sp: .9 + R0() * .3 })) }));
    scene.add(im); W.fishIM = im;
    const bellG = new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    const jcols = [new THREE.Color(1.2, .45, 1.4), new THREE.Color(.4, 1.1, 1.6), new THREE.Color(1.5, .7, .4)];
    W.jellies = [];
    for (let i = 0; i < 16; i++) {
      const col = jcols[i % 3]; const g = new THREE.Group(); const s = 1 + R0() * 2.2; g.scale.setScalar(s);
      const bell = new THREE.Mesh(bellG, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true })); g.add(bell);
      const core = new THREE.Mesh(new THREE.SphereGeometry(.35, 10, 8), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(2.2) })); core.position.y = .3; g.add(core);
      const lp = []; for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; const px = Math.cos(a) * .7, pz = Math.sin(a) * .7; for (let j = 0; j < 12; j++) lp.push(px + Math.sin(j * .8 + k) * .12, -j * .45, pz, px + Math.sin((j + 1) * .8 + k) * .12, -(j + 1) * .45, pz); }
      const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
      g.add(new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: .45, blending: THREE.AdditiveBlending, depthWrite: false })));
      g.userData = { ox: R0() * 240, oz: R0() * 240, oy: (R0() - .5) * 80, ph: R0() * 6, bell }; scene.add(g); W.jellies.push(g);
    }
  }

  function buildOutposts() {
    if (W.outpost) scene.remove(W.outpost); for (const h of W.habitats || []) scene.remove(h);
  // ---------- outpost ----------
  {
    const O = new THREE.Group(); O.position.set(OUTPOST.x, 0, OUTPOST.z); scene.add(O);
    const steel = std({ color: 0x8a949c, metalness: .7, roughness: .45 }), yel = std({ color: 0xf2b705, roughness: .5, metalness: .3 });
    const wc = document.createElement('canvas'); wc.width = 512; wc.height = 64; const g = wc.getContext('2d'); g.fillStyle = '#20262c'; g.fillRect(0, 0, 512, 64);
    for (let x = 8; x < 512; x += 32) { g.fillStyle = Math.random() < .8 ? '#ffd890' : '#3a4048'; g.fillRect(x, 18, 20, 28); }
    const wt = new THREE.CanvasTexture(wc); wt.colorSpace = THREE.SRGBColorSpace; wt.wrapS = THREE.RepeatWrapping; wt.repeat.x = 3;
    const winM = std({ map: wt, emissiveMap: wt, emissive: 0xffc080, emissiveIntensity: 2.2, roughness: .4, metalness: .5 });
    const ground = terrainH(OUTPOST.x, OUTPOST.z);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(6, 7, -ground, 24), steel); tower.position.y = ground / 2; O.add(tower);
    for (const y of [-8, -20, -30]) { const ring = new THREE.Mesh(new THREE.CylinderGeometry(10, 10, 4, 32, 1, true), winM); ring.position.y = y; O.add(ring); for (const dy of [2.2, -2.2]) { const lip = new THREE.Mesh(new THREE.CylinderGeometry(10.2, 10.2, .6, 32), steel); lip.position.y = y + dy; O.add(lip); } }
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .6; const leg = new THREE.Mesh(new THREE.CylinderGeometry(.8, 1.2, 40, 8), yel); leg.position.set(Math.cos(a) * 16, ground + 14, Math.sin(a) * 16); leg.rotation.set(Math.sin(a) * .3, 0, -Math.cos(a) * .3); O.add(leg); }
    const pont = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, 3, 32), yel); pont.position.y = -2.5; O.add(pont);
    const dz = DOCK.z - OUTPOST.z;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(3, 2.4, dz - 8), steel); arm.position.set(0, DOCK.y + 6.5, dz / 2 + 2); O.add(arm);
    const clampR = new THREE.Mesh(new THREE.TorusGeometry(4.6, .5, 10, 30), yel); clampR.position.set(0, DOCK.y + 1.5, dz - 9); O.add(clampR);
    const dockLights = new THREE.MeshBasicMaterial({ color: new THREE.Color(.5, 3.5, 1.5) });
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; const b = new THREE.Mesh(new THREE.SphereGeometry(.22, 8, 6), dockLights); b.position.set(Math.cos(a) * 4.6, DOCK.y + 1.5 + Math.sin(a) * 4.6, dz - 9); O.add(b); }
    const sc2 = document.createElement('canvas'); sc2.width = 512; sc2.height = 128; const sg = sc2.getContext('2d'); sg.fillStyle = '#0c1418'; sg.fillRect(0, 0, 512, 128); sg.fillStyle = '#ffc21a'; sg.font = 'bold 64px sans-serif'; sg.textAlign = 'center'; sg.fillText('OUTPOST 7', 256, 86);
    const st = new THREE.CanvasTexture(sc2); st.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.5), new THREE.MeshBasicMaterial({ map: st, color: new THREE.Color(1.8, 1.8, 1.8) })); sign.position.set(0, -14, 10.4); O.add(sign);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(.6, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, .4, .3) })); beacon.position.set(0, -1, 0); O.add(beacon); W.beacon = beacon;
    const ol = new THREE.PointLight(0xffc890, 160, 60, 1.5); ol.position.set(0, -10, 14); O.add(ol);
    W.outpost = O;
  }
  W.habitats = [];
  for (const o of OUTPOSTS) {
    if (!o.k) continue;
    const G = new THREE.Group(); const gy = terrainH(o.x, o.z); G.position.set(o.x, gy, o.z); scene.add(G); W.habitats.push(G);
    const steel = std({ color: 0x8a949c, metalness: .7, roughness: .45 }), yel = std({ color: 0xf2b705, roughness: .5, metalness: .3 });
    const wc = document.createElement('canvas'); wc.width = 512; wc.height = 64; const g = wc.getContext('2d'); g.fillStyle = '#20262c'; g.fillRect(0, 0, 512, 64); for (let x = 8; x < 512; x += 32) { g.fillStyle = Math.random() < .85 ? '#ffd890' : '#3a4048'; g.fillRect(x, 18, 20, 28); }
    const wt = new THREE.CanvasTexture(wc); wt.colorSpace = THREE.SRGBColorSpace; wt.wrapS = THREE.RepeatWrapping; wt.repeat.x = 3;
    const winM = std({ map: wt, emissiveMap: wt, emissive: 0xffc080, emissiveIntensity: 2.2, roughness: .4, metalness: .5 });
    for (const [dx, dz, r] of [[0, 0, 14], [-24, -6, 9], [22, -8, 10]]) {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), steel); dome.position.set(dx, 0, dz); G.add(dome);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.01, r * 1.01, 2.2, 28, 1, true), winM); band.position.set(dx, r * .35, dz); G.add(band);
      const top = new THREE.Mesh(new THREE.SphereGeometry(.7, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, .4, .3) })); top.position.set(dx, r + .4, dz); G.add(top);
    }
    for (const [dx, dz] of [[-12, -3], [12, -4]]) { const tb = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 12, 12), yel); tb.rotation.z = Math.PI / 2; tb.position.set(dx, 3, dz); G.add(tb); }
    // tube to the dock and the docking ring
    const dy = o.dock.y - gy, dz0 = o.dock.z - o.z;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, dz0 - 26 - 10, 14), steel); tube.rotation.x = Math.PI / 2; tube.position.set(0, dy + 1.2, 10 + (dz0 - 26 - 10) / 2); G.add(tube);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(.9, 1.4, dy, 8), yel); leg.position.set(0, dy / 2, dz0 - 30); G.add(leg);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.8, .5, 10, 30), yel); ring.position.set(0, dy + 1.5, dz0 - 6); G.add(ring);
    const dl = new THREE.MeshBasicMaterial({ color: new THREE.Color(.5, 3.5, 1.5) }); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; const b = new THREE.Mesh(new THREE.SphereGeometry(.22, 8, 6), dl); b.position.set(Math.cos(a) * 4.8, dy + 1.5 + Math.sin(a) * 4.8, dz0 - 6); G.add(b); }
    const sc = document.createElement('canvas'); sc.width = 512; sc.height = 128; const sg = sc.getContext('2d'); sg.fillStyle = '#0c1418'; sg.fillRect(0, 0, 512, 128); sg.fillStyle = '#ffc21a'; sg.font = 'bold 54px sans-serif'; sg.textAlign = 'center'; sg.fillText(o.name.toUpperCase(), 256, 84);
    const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace; const sign = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.5), new THREE.MeshBasicMaterial({ map: st, color: new THREE.Color(1.8, 1.8, 1.8) })); sign.position.set(0, 16, 6); G.add(sign);
  }

  }
  buildOutposts();
  // ---------- landmarks ----------
  const at = (o, x, y, z, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
  const mesh = (geo, mat) => new THREE.Mesh(geo, mat);
  const B = {
    // ---------- seabed sites (wrecks, ruins, colosseums…) — built when you get close ----------
    boat(g) { const w = smallWreck(Math.random); w.rotation.z = .3; w.position.y = 1; g.add(w); for (let i = 0; i < 4; i++) g.add(at(mesh(new THREE.BoxGeometry(1.2, 1, 1.2), MT.wood), (Math.random() - .5) * 18, .4, (Math.random() - .5) * 18, 0, Math.random() * 3)); },
    anchor(g) {
      const iron = MT.rust; g.add(at(mesh(new THREE.CylinderGeometry(.6, .6, 14, 10), iron), 0, 5, 0, 0, 0, .5));
      const arm = mesh(new THREE.TorusGeometry(4, .6, 8, 20, Math.PI), iron); arm.position.set(3.4, -.5, 0); arm.rotation.z = Math.PI + .5; g.add(arm);
      g.add(at(mesh(new THREE.TorusGeometry(1.4, .35, 8, 16), iron), -3.4, 11, 0, 0, 0, .5));
      for (let i = 0; i < 14; i++) g.add(at(mesh(new THREE.TorusGeometry(.7, .2, 6, 10), iron), -4 - i * 1.1, .3, Math.sin(i * .7) * 2, Math.PI / 2, i % 2 ? 0 : Math.PI / 2));
    },
    containers(g) {
      const cols = [0x8a3a22, 0x2a5a7a, 0x6a7a2a, 0x8a6a20, 0x3a3a44];
      for (let i = 0; i < 9; i++) { const c = mesh(new THREE.BoxGeometry(2.6, 2.6, 12), std({ color: cols[i % 5], roughness: .8, metalness: .5 })); const st = i % 3; c.position.set((Math.floor(i / 3) - 1) * 3.2 + (Math.random() - .5), 1.3 + st * 2.6 - (st === 2 ? 0 : 0), (Math.random() - .5) * 4); c.rotation.set((Math.random() - .5) * .2, (Math.random() - .5) * .5, (Math.random() - .5) * (st ? .4 : .1)); if (st < 2 || Math.random() < .6) g.add(c); }
    },
    trawler(g) {
      const hullG = new THREE.CylinderGeometry(5, 3.6, 30, 14, 2, true, Math.PI / 2, Math.PI); hullG.rotateX(Math.PI / 2); g.add(mesh(hullG, MT.rust));
      g.add(at(mesh(new THREE.BoxGeometry(9, .4, 28), MT.rust), 0, 0, 0)); g.add(at(mesh(new THREE.BoxGeometry(7, 5, 7), MT.rust), 0, 2.6, 5));
      g.add(at(mesh(new THREE.BoxGeometry(6, 1.6, 6.4), std({ color: 0xb8b0a0, roughness: .9 })), 0, 5.8, 5)); g.add(at(mesh(new THREE.CylinderGeometry(.3, .3, 14, 6), MT.rust), 0, 9, -4, .3));
      for (let k = 0; k < 2; k++) g.add(at(mesh(new THREE.CylinderGeometry(.2, .2, 12, 6), MT.rust), 0, 6, -9, 0, 0, .9 + k * .4));
      g.rotation.z = .45;
    },
    freighter(g) {
      // broken in two, the halves lying apart on the bed
      for (const [z, ry, rz, len] of [[-22, .15, .5, 46], [30, -.35, -.3, 34]]) {
        const s = new THREE.Group(); s.position.set(0, 4, z); s.rotation.set(0, ry, rz); g.add(s);
        s.add(mesh(new THREE.BoxGeometry(14, 9, len), MT.rust)); s.add(at(mesh(new THREE.BoxGeometry(13, .5, len - 2), std({ color: 0x3a2a22, roughness: .9 })), 0, 4.6, 0));
        for (let i = 0; i < len / 5 - 1; i++) s.add(at(mesh(new THREE.BoxGeometry(11, .8, 3.4), MT.rust), 0, 5.2, -len / 2 + 4 + i * 5));
        if (z > 0) { s.add(at(mesh(new THREE.BoxGeometry(12, 10, 9), std({ color: 0xc8c0b0, roughness: .9 })), 0, 9.5, len / 2 - 6)); for (let r = 0; r < 4; r++) s.add(at(mesh(new THREE.BoxGeometry(12.2, .9, .2), MT.glow.clone()), 0, 6.5 + r * 2.2, len / 2 - 10.6)); s.add(at(mesh(new THREE.CylinderGeometry(1.6, 1.8, 7, 12), MT.rust), 0, 17, len / 2 - 5)); }
        else s.add(at(mesh(new THREE.CylinderGeometry(7, 7, 14, 3), MT.rust), 0, 0, -len / 2 - 3, Math.PI / 2, 0, Math.PI / 2));
      }
      for (let i = 0; i < 6; i++) g.add(at(mesh(new THREE.BoxGeometry(2.6, 2.6, 12), std({ color: [0x8a3a22, 0x2a5a7a, 0x6a7a2a][i % 3], roughness: .8, metalness: .5 })), (Math.random() - .5) * 40, 1.3, (Math.random() - .5) * 30, Math.random() * .3, Math.random() * 3, Math.random() * .3));
    },
    colosseum(g) {
      // a ring of two-tier arcades, broken open on one side, glowing glyphs on the deep ones
      const st = std({ color: 0xb8b2a2, roughness: .95, map: T.stone || null }), R = 34, N = 28, rune = MT.rune;
      g.add(at(mesh(new THREE.CylinderGeometry(R + 4, R + 6, 2, 48), st), 0, 0, 0));
      g.add(at(mesh(new THREE.CylinderGeometry(R - 10, R - 10, .6, 40), std({ color: 0x8f8a7c, roughness: 1 })), 0, 1.2, 0));
      for (let i = 0; i < N; i++) {
        const a = i / N * Math.PI * 2; if (a > 4.2 && a < 5.0) continue; const tiers = (a > 3.4 && a < 5.8) ? 1 : 2;
        for (let t = 0; t < tiers; t++) {
          const pil = mesh(new THREE.BoxGeometry(2.2, 9, 2.6), st); pil.position.set(Math.cos(a) * R, 5.5 + t * 10, Math.sin(a) * R); pil.rotation.y = -a; g.add(pil);
          const ar = mesh(new THREE.TorusGeometry(3.1, .8, 6, 10, Math.PI), st); ar.position.set(Math.cos(a + Math.PI / N) * R, 9.6 + t * 10, Math.sin(a + Math.PI / N) * R); ar.rotation.y = -a - Math.PI / N + Math.PI / 2; g.add(ar);
          const lint = mesh(new THREE.BoxGeometry(2.4, 1.2, 7.6), st); lint.position.set(Math.cos(a + Math.PI / N) * R, 10.6 + t * 10, Math.sin(a + Math.PI / N) * R); lint.rotation.y = -a - Math.PI / N; g.add(lint);
        }
      }
      for (let k = 0; k < 4; k++) { const r = mesh(new THREE.TorusGeometry(R - 6 - k * 3, .9, 6, 48), st); r.rotation.x = Math.PI / 2; r.position.y = 2 + k * 1.6; g.add(r); }
      const ring = mesh(new THREE.TorusGeometry(R + .2, .25, 6, 64), rune); ring.rotation.x = Math.PI / 2; ring.position.y = 1.2; g.add(ring);
      const st2 = std({ color: 0xc8c0aa, roughness: .9 }); const statue = new THREE.Group(); statue.add(at(mesh(new THREE.CylinderGeometry(2.4, 3, 3, 10), st2), 0, 1.5, 0)); statue.add(at(mesh(new THREE.CylinderGeometry(1.4, 1.8, 9, 10), st2), 0, 7.5, 0)); statue.add(at(mesh(new THREE.SphereGeometry(1.4, 12, 10), st2), 0, 13, 0)); statue.add(at(mesh(new THREE.CylinderGeometry(.25, .25, 12, 6), st2), 1.9, 9, 0, 0, 0, .2)); g.add(statue);
      for (let i = 0; i < 12; i++) g.add(at(mesh(new THREE.BoxGeometry(2 + Math.random() * 3, 1.5 + Math.random() * 2, 2 + Math.random() * 3), st), Math.cos(4.6 + (Math.random() - .5) * .8) * (R + (Math.random() - .5) * 12), 1, Math.sin(4.6 + (Math.random() - .5) * .8) * (R + (Math.random() - .5) * 12), Math.random(), Math.random(), Math.random()));
    },
    columns(g) {
      const st = std({ color: 0xc0b8a6, roughness: .95 });
      for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) {
        const h = Math.random() < .3 ? 4 + Math.random() * 6 : 16; const c = mesh(new THREE.CylinderGeometry(1.1, 1.3, h, 14), st); c.position.set(-28 + i * 7, h / 2, r * 16 - 8); g.add(c);
        g.add(at(mesh(new THREE.BoxGeometry(3, 1, 3), st), -28 + i * 7, .5, r * 16 - 8));
        if (h > 10) g.add(at(mesh(new THREE.BoxGeometry(3, 1, 3), st), -28 + i * 7, h + .5, r * 16 - 8)); else g.add(at(mesh(new THREE.CylinderGeometry(1.1, 1.1, 6, 14), st), -28 + i * 7 + 3, 1, r * 16 - 8 + (Math.random() - .5) * 4, 0, Math.random() * 3, Math.PI / 2));
      }
      g.add(at(mesh(new THREE.BoxGeometry(30, 2, 4), st), -10, 17.6, -8)); g.add(at(mesh(new THREE.BoxGeometry(62, .8, 22), st), 0, .2, 0));
      g.add(at(mesh(new THREE.BoxGeometry(18, .3, .3), MT.rune), -10, 17.6, -10.05));
    },
    statue(g) {
      // a colossal toppled king — head on the seabed, trident lying beside
      const st = std({ color: 0xa8b0a4, roughness: .9 });
      g.add(at(mesh(new THREE.BoxGeometry(10, 6, 10), st), 0, 3, 0)); g.add(at(mesh(new THREE.BoxGeometry(14, 1.5, 14), st), 0, .7, 0));
      const legs = new THREE.Group(); legs.position.set(0, 6, 0); for (const s of [-1, 1]) legs.add(at(mesh(new THREE.CylinderGeometry(1.4, 1.8, 10, 10), st), s * 2, 5, 0)); g.add(legs);
      const body = new THREE.Group(); body.position.set(14, 2.5, 4); body.rotation.set(0, .5, Math.PI / 2 - .1); g.add(body);
      body.add(mesh(new THREE.CylinderGeometry(3.2, 2.6, 12, 12), st)); body.add(at(mesh(new THREE.SphereGeometry(2.8, 14, 12), st), 0, 9, 0));
      for (const s of [-1, 1]) body.add(at(mesh(new THREE.CylinderGeometry(.9, 1, 9, 8), st), s * 3.6, 1, 0, 0, 0, s * .3));
      const crown = mesh(new THREE.CylinderGeometry(2.4, 2.8, 1.6, 10, 1, true), std({ color: 0xc8a84a, roughness: .4, metalness: .8, side: THREE.DoubleSide })); crown.position.y = 11.2; body.add(crown);
      const tri = new THREE.Group(); tri.position.set(-6, .6, 10); tri.rotation.set(Math.PI / 2, 0, .4); tri.add(mesh(new THREE.CylinderGeometry(.3, .3, 22, 6), st)); for (const x of [-1.4, 0, 1.4]) tri.add(at(mesh(new THREE.ConeGeometry(.4, 3, 6), st), x, 12, 0)); g.add(tri);
      g.add(at(mesh(new THREE.BoxGeometry(5, .3, .3), MT.rune), 0, 5, 5.05));
    },
    ziggurat(g) {
      const st = std({ color: 0x9a948a, roughness: .95 });
      for (let k = 0; k < 6; k++) { const w = 46 - k * 7; g.add(at(mesh(new THREE.BoxGeometry(w, 5, w), st), 0, 2.5 + k * 5, 0)); g.add(at(mesh(new THREE.BoxGeometry(w + .2, .3, .3), MT.rune), 0, 4.6 + k * 5, w / 2 + .05)); }
      g.add(at(mesh(new THREE.BoxGeometry(6, 30, 26), st), 0, 7, 22, -.75));
      const top = new THREE.Group(); top.position.y = 32; for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + .78; top.add(at(mesh(new THREE.CylinderGeometry(.8, .9, 8, 8), st), Math.cos(a) * 4, 4, Math.sin(a) * 4)); } top.add(at(mesh(new THREE.BoxGeometry(11, 1.2, 11), st), 0, 8.6, 0));
      const orb = mesh(new THREE.IcosahedronGeometry(1.8, 1), std({ color: 0x40e0ff, emissive: 0x20c0ff, emissiveIntensity: 2.5, flatShading: true })); orb.position.y = 4; top.add(orb); g.userData.spin = orb; g.add(top);
    },
    cathedral(g) {
      // crystal-grown nave: tall pointed arches with glowing crystal clusters
      const st = std({ color: 0x5a5a6e, roughness: .8 }), cr = [MT.cr1, MT.cr2];
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
        const z = -30 + i * 12; g.add(at(mesh(new THREE.BoxGeometry(3, 34, 3), st), s * 14, 17, z));
        const ar = mesh(new THREE.TorusGeometry(14, 1.2, 6, 16, Math.PI / 2), st); ar.position.set(s * 0, 34, z); ar.rotation.z = s > 0 ? 0 : Math.PI / 2; g.add(ar);
        const c = mesh(G.crystal, cr[(i + (s > 0 ? 1 : 0)) % 2]); const sc = 3 + Math.random() * 4; c.scale.set(sc, sc * 2.2, sc); c.position.set(s * 11, sc, z + 6); c.rotation.set((Math.random() - .5) * .6, Math.random() * 3, s * .3); g.add(c);
      }
      g.add(at(mesh(new THREE.BoxGeometry(30, 1, 76), st), 0, .5, 0));
      const rose = mesh(new THREE.TorusGeometry(8, .8, 8, 40), MT.rune); rose.position.set(0, 26, -36); g.add(rose); g.userData.spin = rose;
    },
    obelisks(g) {
      const blk = std({ color: 0x07070c, roughness: .15, metalness: .9 }), glow = [new THREE.MeshBasicMaterial({ color: new THREE.Color(.3, 3, 3.6) }), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, .4, 2.4) })];
      for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, h = 26 + (i % 3) * 10; const o = mesh(new THREE.BoxGeometry(3.5, h, 3.5), blk); o.position.set(Math.cos(a) * 24, h / 2, Math.sin(a) * 24); o.rotation.y = a; g.add(o); const strip = mesh(new THREE.BoxGeometry(.3, h * .8, .3), glow[i % 2]); strip.position.set(Math.cos(a) * 22.2, h / 2, Math.sin(a) * 22.2); g.add(strip); }
      const ring = mesh(new THREE.TorusGeometry(10, .4, 8, 48), glow[0]); ring.position.y = 14; g.add(ring); g.userData.spin = ring;
      g.add(at(mesh(new THREE.CylinderGeometry(6, 8, 2, 12), blk), 0, 1, 0));
    },
    ringgate(g) {
      // an impossible ring standing on edge, far bigger than anything that should be down here
      const blk = std({ color: 0x0c0c14, roughness: .2, metalness: .9 });
      const ring = mesh(new THREE.TorusGeometry(30, 4, 12, 64), blk); ring.position.y = 32; g.add(ring);
      const inner = mesh(new THREE.TorusGeometry(26, .5, 8, 64), MT.rune); inner.position.y = 32; g.add(inner); g.userData.spin = inner;
      for (const s of [-1, 1]) g.add(at(mesh(new THREE.BoxGeometry(10, 8, 14), blk), s * 18, 3, 0));
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; g.add(at(mesh(new THREE.BoxGeometry(2, 5, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, .4, 2.4) })), Math.cos(a) * 30, 32 + Math.sin(a) * 30, 3.8, 0, 0, a)); }
    },
    arch(g) { const a = mesh(new THREE.TorusGeometry(16, 5, 10, 28, Math.PI), std({ color: 0x6b5f52, roughness: 1, flatShading: true })); a.position.y = -2; g.add(a); for (let i = 0; i < 40; i++) { const t = i / 40 * Math.PI; const c = mesh(G.brain, MT.coral.clone()); c.material.color = corPal[i % 7]; const r = 16 + (Math.random() - .5) * 4; c.position.set(Math.cos(t) * r, Math.sin(t) * r + 2.5, (Math.random() - .5) * 6); c.scale.setScalar(1 + Math.random() * 1.6); g.add(c); } },
    plane(g) {
      const white = std({ color: 0xc8c2b4, roughness: .7, metalness: .4 }), red = std({ color: 0x8a2a20, roughness: .7 });
      const f = mesh(new THREE.CylinderGeometry(1.4, .6, 14, 14), white); f.rotation.x = Math.PI / 2; f.position.y = 3; g.add(f);
      g.add(at(mesh(new THREE.BoxGeometry(22, .3, 3), white), 0, 4.2, -1, 0, 0, .08)); g.add(at(mesh(new THREE.BoxGeometry(7, .2, 1.6), red), 0, 3.6, 6.4)); g.add(at(mesh(new THREE.BoxGeometry(.2, 3, 2), red), 0, 5, 6.5));
      for (const s of [-1, 1]) { g.add(at(mesh(new THREE.CylinderGeometry(.6, .6, 7, 10), white), s * 4, .8, -1, Math.PI / 2)); g.add(at(mesh(new THREE.CylinderGeometry(.1, .1, 3, 6), white), s * 4, 2.4, -1)); }
      const pr = new THREE.Group(); pr.position.set(0, 3, -7.2); for (let k = 0; k < 3; k++) { const b = mesh(new THREE.BoxGeometry(.3, 3.4, .1), red); b.rotation.z = k * 2.1; pr.add(b); } g.add(pr); g.rotation.z = .2;
    },
    kelpring(g) { const im = new THREE.InstancedMesh(G.kelp, MT.kelp, 40); for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2, r = 38 + Math.random() * 6; place(im, i, Math.cos(a) * r, -1, Math.sin(a) * r, a, 2.2, 55 + Math.random() * 20, 2.2); } g.add(im); const alt = mesh(new THREE.CylinderGeometry(4, 6, 3, 10), M.stone); alt.position.y = 1; g.add(alt); const orb = mesh(new THREE.SphereGeometry(1.4, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 3, 1.6) })); orb.position.y = 4; g.add(orb); g.userData.spin = orb; },
    galleon(g) {
      const hullG = new THREE.CylinderGeometry(8, 5.5, 46, 20, 4, true, Math.PI / 2, Math.PI); hullG.rotateX(Math.PI / 2); g.add(mesh(hullG, MT.wood));
      for (let k = -20; k <= 20; k += 4) { const rb = mesh(new THREE.TorusGeometry(7.6, .35, 6, 14, Math.PI), MT.wood); rb.rotation.z = Math.PI; rb.position.z = k; g.add(rb); }
      g.add(at(mesh(new THREE.BoxGeometry(13, 7, 10), MT.wood), 0, 2, 18)); g.add(at(mesh(new THREE.BoxGeometry(12, .5, 30), MT.wood), 0, 0, -4));
      const sail = new THREE.MeshStandardMaterial({ color: 0xcfc4a8, roughness: 1, side: THREE.DoubleSide, transparent: true, opacity: .75 });
      [[-12, 26], [2, 32], [14, 22]].forEach(([z, h]) => { const m = mesh(new THREE.CylinderGeometry(.5, .7, h, 8), MT.wood); m.position.set(0, h / 2, z); g.add(m); const s = mesh(new THREE.PlaneGeometry(14, h * .45, 6, 4), sail); const p = s.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * .3) * 1.2 + Math.random() * .4); s.position.set(0, h * .6, z + .8); g.add(s); });
      for (let k = 0; k < 6; k++) g.add(at(mesh(new THREE.CylinderGeometry(.35, .45, 3, 8), std({ color: 0x2a2a2a, metalness: .8, roughness: .5 })), 7.5, 1, -14 + k * 5, 0, 0, Math.PI / 2));
      const lan = mesh(new THREE.SphereGeometry(.6, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.6, .8) })); lan.position.set(0, 7, 23.5); g.add(lan);
      g.rotation.z = .35; g.rotation.x = -.06;
    },
    ironclad(g) {
      for (const [ox, oz, rz, ry] of [[0, 0, .5, .3], [32, 26, -.7, 2.4]]) {
        const s = new THREE.Group(); s.position.set(ox, 2, oz); s.rotation.set(0, ry, rz);
        s.add(mesh(new THREE.BoxGeometry(9, 6, 44), MT.rust)); s.add(at(mesh(new THREE.CylinderGeometry(4.5, 4.5, 9, 3), MT.rust), 0, 0, -24, Math.PI / 2, 0, Math.PI / 2));
        s.add(at(mesh(new THREE.BoxGeometry(6, 5, 10), MT.rust), 0, 5, 4)); for (const z of [0, 6]) s.add(at(mesh(new THREE.CylinderGeometry(1.2, 1.4, 8, 10), MT.rust), 0, 10, z));
        const tur = new THREE.Group(); tur.position.set(0, 4.5, -12); tur.add(mesh(new THREE.CylinderGeometry(3, 3, 2.2, 14), MT.rust)); for (const x of [-.8, .8]) tur.add(at(mesh(new THREE.CylinderGeometry(.35, .35, 9, 8), MT.rust), x, .2, -5, Math.PI / 2)); s.add(tur);
        g.add(s);
      }
    },
    gate(g) {
      const st = M.stone; for (const s of [-1, 1]) { g.add(at(mesh(new THREE.BoxGeometry(10, 48, 10), st), s * 26, 22, 0)); const statue = new THREE.Group(); statue.position.set(s * 44, 0, 6); statue.add(at(mesh(new THREE.CylinderGeometry(4, 6, 26, 10), st), 0, 13, 0)); statue.add(at(mesh(new THREE.SphereGeometry(4.5, 14, 10), st), 0, 30, 0)); statue.add(at(mesh(new THREE.BoxGeometry(14, 2, 3), st), 0, 22, 0)); for (const e of [-1, 1]) statue.add(at(mesh(new THREE.SphereGeometry(.7, 8, 6), MT.rune), e * 1.6, 31, -4)); g.add(statue); }
      g.add(at(mesh(new THREE.BoxGeometry(66, 8, 12), st), 0, 50, 0));
      for (let i = 0; i < 5; i++) g.add(at(mesh(new THREE.BoxGeometry(40 - i * 4, .6, .3), MT.rune), 0, 47 - i * 1.6, -6.2));
      for (const s of [-1, 1]) for (let k = 0; k < 6; k++) g.add(at(mesh(new THREE.BoxGeometry(.4, 4, .3), MT.rune), s * 26, 6 + k * 7, -5.2));
      const ring = mesh(new THREE.TorusGeometry(8, .5, 8, 40), MT.rune); ring.position.set(0, 28, 0); g.add(ring); g.userData.spin = ring;
    },
    temple(g) {
      for (let k = 0; k < 5; k++) g.add(at(mesh(new THREE.BoxGeometry(70 - k * 12, 6, 70 - k * 12), M.stone), 0, 3 + k * 6, 0));
      for (let s = 0; s < 4; s++) { const st = mesh(new THREE.BoxGeometry(8, 30, 1), M.stone); st.position.set(Math.sin(s * Math.PI / 2) * 30, 14, Math.cos(s * Math.PI / 2) * 30); st.rotation.set(s % 2 ? 0 : (s === 0 ? -.8 : .8), s * Math.PI / 2, s % 2 ? (s === 1 ? .8 : -.8) : 0); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.add(at(mesh(new THREE.CylinderGeometry(1, 1.1, 12, 10), M.stone), Math.cos(a) * 9, 36, Math.sin(a) * 9)); }
      g.add(at(mesh(new THREE.BoxGeometry(22, 1.5, 22), M.stone), 0, 42.5, 0));
      const core = mesh(new THREE.OctahedronGeometry(3, 0), std({ color: 0x40e0ff, emissive: 0x20c0ff, emissiveIntensity: 3, flatShading: true })); core.position.y = 36; g.add(core); g.userData.spin = core;
      for (let k = 0; k < 5; k++) for (let s = 0; s < 4; s++) { const r = mesh(new THREE.BoxGeometry(56 - k * 12, .4, .3), MT.rune); r.position.set(Math.sin(s * Math.PI / 2) * (35 - k * 6 + .2), 5.8 + k * 6, Math.cos(s * Math.PI / 2) * (35 - k * 6 + .2)); r.rotation.y = s * Math.PI / 2; g.add(r); }
    },
    whale(g) {
      const pts = []; for (let i = 0; i < 34; i++) { const t = i / 33; pts.push(new THREE.Vector3(Math.sin(t * 3) * 6, 3 + Math.sin(t * Math.PI) * 4, -40 + t * 80)); }
      pts.forEach((p, i) => { const s = 1.6 * (1 - Math.abs(i / 33 - .35) * .9); const v = mesh(new THREE.SphereGeometry(s, 10, 8), MT.bone); v.position.copy(p); v.scale.z = .6; g.add(v); if (i > 4 && i < 26 && i % 2 === 0) { const r = mesh(G.rib, MT.bone); const k = 7 * (1 - Math.abs(i / 33 - .4)); r.scale.set(k, k * 1.2, k); r.position.copy(p); r.rotation.set(0, Math.PI / 2, Math.PI); g.add(r); } });
      const sk = mesh(new THREE.SphereGeometry(6, 14, 10), MT.bone); sk.scale.set(1, .6, 1.8); sk.position.set(pts[0].x, 3, -48); g.add(sk);
      g.add(at(mesh(new THREE.BoxGeometry(2, 1.4, 16), MT.bone), -4, 1, -52, 0, .3)); g.add(at(mesh(new THREE.BoxGeometry(2, 1.4, 16), MT.bone), 4, 1, -52, 0, -.3));
      const glow = mesh(G.anem, MT.glow); for (let i = 0; i < 30; i++) { const c = glow.clone(); c.material = new THREE.MeshBasicMaterial({ color: glowPal[i % 4] }); c.position.set((Math.random() - .5) * 20, 0, (Math.random() - .5) * 90); g.add(c); }
    },
    vents(g) { const l = []; for (let i = 0; i < 9; i++) { const a = Math.random() * 6.28, r = Math.random() * 45; const x = Math.cos(a) * r, z = Math.sin(a) * r; vent(g, x, terrainH(g.position.x + x, g.position.z + z) - g.position.y, z, 8 + Math.random() * 16, l); } smokeFor(g, l, 90); },
    crystals(g) { for (let i = 0; i < 22; i++) { const a = Math.random() * 6.28, r = 6 + Math.random() * 45; const x = Math.cos(a) * r, z = Math.sin(a) * r; const s = 3 + Math.random() * 7; const o = mesh(G.crystal, i % 3 ? MT.cr1 : MT.cr2); o.scale.set(s * .45, s * 3, s * .45); o.position.set(x, terrainH(g.position.x + x, g.position.z + z) - g.position.y + s * 1.5, z); o.rotation.set((Math.random() - .5) * .7, Math.random() * 3, (Math.random() - .5) * .7); g.add(o); } },
    monolith(g) {
      const m = mesh(new THREE.BoxGeometry(8, 70, 3), std({ color: 0x050508, roughness: .15, metalness: .9 })); m.position.y = 35; g.add(m);
      const rings = new THREE.Group(); for (let k = 0; k < 4; k++) { const r = mesh(new THREE.TorusGeometry(10 + k * 3, .35, 8, 48), new THREE.MeshBasicMaterial({ color: k % 2 ? new THREE.Color(.3, 3, 3.6) : new THREE.Color(3.4, .4, 2.4) })); r.position.y = 20 + k * 12; r.rotation.x = Math.PI / 2 + k * .2; rings.add(r); } g.add(rings); g.userData.rings = rings;
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.add(at(mesh(new THREE.BoxGeometry(2.5, 10 + (i % 3) * 4, 1.5), std({ color: 0x0a0a10, roughness: .3, metalness: .8 })), Math.cos(a) * 30, 5, Math.sin(a) * 30, 0, -a)); }
    },
    heartsite(g) {
      for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; const s = 4 + (i % 3) * 3; const o = mesh(G.crystal, i % 2 ? MT.cr1 : std({ color: 0xff2050, emissive: 0xff1040, emissiveIntensity: 1.8, flatShading: true })); o.scale.set(s * .5, s * 3, s * .5); o.position.set(Math.cos(a) * 34, s * 1.4, Math.sin(a) * 34); o.rotation.set(Math.cos(a) * .5, 0, -Math.sin(a) * .5); g.add(o); }
      g.add(at(mesh(new THREE.CylinderGeometry(5, 7, 3, 12), std({ color: 0x0a0a10, metalness: .8, roughness: .3 })), 0, 1, 6));
    },
  };
  function buildLandmarks() {
    for (const g of W.landmarks) scene.remove(g); W.landmarks.length = 0;
    for (const L of LANDMARKS) {
      const g = new THREE.Group(); g.position.set(L.x, L.y, L.z); g.rotation.y = (L.id * 1.7) % 6.28;
      if (L.kind === 'vents' || L.kind === 'crystals') g.rotation.y = 0;
      B[L.kind](g); scene.add(g); W.landmarks.push(g); g.userData.L = L;
    }
  }
  buildLandmarks();
  // a new expedition seed: throw away everything generated and rebuild from the new world data
  W.reset = () => {
    const drop = g => { scene.remove(g); g.traverse(o => { if (o.geometry && !Object.values(G).includes(o.geometry)) o.geometry.dispose(); }); };
    for (const g of W.chunks.values()) drop(g); W.chunks.clear();
    for (const g of W.sites.values()) drop(g); W.sites.clear();
    for (const g of W.mega.values()) drop(g); W.mega.clear();
    for (const g of W.hz.values()) scene.remove(g); W.hz.clear();
    buildOutposts(); buildLandmarks();
  };

  // merge a built group's static meshes by material — hundreds of draw calls become a handful
  const ZV = new THREE.Vector3(), mtmp = new THREE.Matrix4();
  function mergeGroup(g) {
    g.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(); const by = new Map(), drop = [];
    g.traverse(o => { if (!o.isMesh || o.isInstancedMesh || o === g.userData.spin || (g.userData.spin && isChildOf(o, g.userData.spin))) return; const m = o.material; if (Array.isArray(m)) return; let gg = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const k of Object.keys(gg.attributes)) if (!['position', 'normal', 'uv'].includes(k)) gg.deleteAttribute(k); if (!gg.attributes.uv) return; gg.applyMatrix4(mtmp.multiplyMatrices(inv, o.matrixWorld)); if (!by.has(m)) by.set(m, []); by.get(m).push(gg); drop.push(o); });
    for (const o of drop) o.parent.remove(o);
    for (const [m, list] of by) { const merged = mergeGeometries(list); for (const l of list) l.dispose(); if (merged) g.add(new THREE.Mesh(merged, m)); }
  }
  function isChildOf(o, p) { while (o) { if (o === p) return true; o = o.parent; } return false; }
  // stream the seabed sites in and out around the camera
  W.sites = new Map();
  W.updateSites = (cam) => {
    let built = 0;
    for (const q of SITES) {
      const d = Math.hypot(q.x - cam.x, q.z - cam.z); let g = W.sites.get(q.id);
      if (!g && d < 620 && built < 1 && B[q.kind]) { g = new THREE.Group(); g.position.set(q.x, q.y - .8, q.z); g.rotation.y = q.rot; B[q.kind](g, q); g.scale.setScalar(q.s); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.scale.setScalar(1); mergeGroup(g); g.position.set(q.x, q.y - .8, q.z); g.rotation.y = q.rot; g.scale.setScalar(q.s); scene.add(g); W.sites.set(q.id, g); built++; }
      else if (g && d > 800) { scene.remove(g); g.traverse(o => { if (o.geometry && o.geometry !== G.crystal && o.geometry !== G.kelp && o.geometry !== G.anem) o.geometry.dispose(); }); W.sites.delete(q.id); }
      else if (g && g.userData.spin) g.userData.spin.rotation.z += .004;
    }
  };
  // ---------- megastructures: colossal ruins you can sail between ----------
  W.mega = new Map();
  function buildMega(m) {
    const g = new THREE.Group(); g.position.set(m.x, m.base, m.z); const solid = [], glow = [];
    const mat = m.kind === 'ribcage' ? MT.megaB : m.kind === 'obelisks' ? MT.megaO : m.lv >= 9 ? MT.megaD : MT.megaS;
    // deep ruins get glowing glyph bands so their silhouettes read in the dark
    if (m.lv >= 5) for (const p of m.parts) { const rib = m.kind === 'ribcage'; if (p.glow || p.y1 - p.y0 < (rib ? 4 : 20) || (p.y0 > m.base && !rib)) continue; for (let k = 1; k <= (rib ? 1 : 3); k++) { const yy = p.y0 + (p.y1 - p.y0) * k / ((m.kind === 'ribcage') ? 2 : 4); const b = new THREE.BoxGeometry(p.w + .3, .7, p.d + .3); b.rotateY(p.ry); b.translate(p.x - m.x, yy - m.base, p.z - m.z); glow.push(b); } }
    for (const p of m.parts) { const h = p.y1 - p.y0; if (h < .5) continue; const b = new THREE.BoxGeometry(p.w, h, p.d, 1, Math.max(1, Math.round(h / 20)), 1); const uv = b.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(p.w, p.d) / 12, uv.getY(i) * h / 12); b.rotateY(p.ry); b.translate(p.x - m.x, (p.y0 + p.y1) / 2 - m.base, p.z - m.z); (p.glow ? glow : solid).push(b); }
    // decorative arches under aqueduct decks and between colonnade pillars (purely visual)
    if (m.kind === 'aqueduct' || m.kind === 'arches') { const decks = m.parts.filter(p => p.y0 > m.base); for (const p of decks) { if (p.glow) continue; const R2 = p.w / 2 + 4; const a = new THREE.TorusGeometry(R2, 2.2, 6, 14, Math.PI); a.scale(1, .9, 3.2); a.rotateY(p.ry); a.translate(p.x - m.x, p.y0 - m.base - R2 * .9 + 1, p.z - m.z); solid.push(a.toNonIndexed()); } }
    const fix = list => list.map(gg => gg.index ? gg.toNonIndexed() : gg);
    if (solid.length) g.add(new THREE.Mesh(mergeGeometries(fix(solid)), mat));
    if (glow.length) g.add(new THREE.Mesh(mergeGeometries(fix(glow)), MT.rune));
    for (const l of [...solid, ...glow]) l.dispose();
    scene.add(g); return g;
  }
  W.updateMega = cam => {
    let built = 0;
    for (const m of MEGA) { const d = Math.hypot(m.x - cam.x, m.z - cam.z) - m.rad; let g = W.mega.get(m.id);
      if (!g && d < 900 && !built) { W.mega.set(m.id, buildMega(m)); built++; }
      else if (g && d > 1300) { scene.remove(g); g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); W.mega.delete(m.id); } }
  };
  // ---------- floating hazards ----------
  const mineG = mergeGeometries([nonIdx(new THREE.IcosahedronGeometry(HAZ_R.mine * .42, 2)), ...[...Array(14)].map((_, i) => { const c = nonIdx(new THREE.CylinderGeometry(.12, .22, 1.1, 6)); c.translate(0, HAZ_R.mine * .42 + .4, 0); c.rotateX((i * 2.39) % 3.1); c.rotateY(i * 1.9); return c; })]);
  const bandG = new THREE.TorusGeometry(HAZ_R.mine * .43, .12, 6, 24);
  const mineLight = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, .5, .3) });
  const jellyBell = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const debrisG = [new THREE.BoxGeometry(6, .5, 2.4), new THREE.CylinderGeometry(.6, .6, 7, 8), G.rock, new THREE.BoxGeometry(2.6, 2.6, 2.6)];
  W.hz = new Map(); W.hzDead = new Set();
  function buildHazard(h) {
    const g = new THREE.Group(); g.position.set(h.x, h.y, h.z); const R2 = rng(h.seed);
    if (h.kind === 'mine') {
      g.add(new THREE.Mesh(mineG, MT.mine)); const band = new THREE.Mesh(bandG, MT.rust); band.rotation.x = Math.PI / 2; g.add(band);
      const len = h.y - h.g; const ch = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, len, 4), MT.chain); ch.position.y = -len / 2; g.add(ch);
      const lt = new THREE.Mesh(new THREE.SphereGeometry(.22, 8, 6), mineLight); lt.position.y = HAZ_R.mine * .42 + .2; g.add(lt); g.userData.blink = lt;
      const blk = new THREE.Mesh(G.box, MT.mine); blk.scale.set(1.6, 1, 1.6); blk.position.y = -len + .5; g.add(blk);
    } else if (h.kind === 'jelly') {
      const cols = [new THREE.Color(1.6, .5, 1.8), new THREE.Color(.5, 1.5, 2), new THREE.Color(2, 1, .4)]; const c = cols[h.seed % 3];
      const bm = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const lm = new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: .4, blending: THREE.AdditiveBlending, depthWrite: false });
      g.userData.jel = [];
      for (let i = 0; i < 12; i++) { const j = new THREE.Group(); const sz = 1 + R2() * 2.4; j.scale.setScalar(sz); j.position.set((R2() - .5) * HAZ_R.jelly * 1.4, (R2() - .5) * 10, (R2() - .5) * HAZ_R.jelly * 1.4); j.add(new THREE.Mesh(jellyBell, bm));
        const lp = []; for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28; for (let q2 = 0; q2 < 8; q2++) lp.push(Math.cos(a) * .6, -q2 * .5, Math.sin(a) * .6, Math.cos(a) * .6 + Math.sin(q2) * .1, -(q2 + 1) * .5, Math.sin(a) * .6); }
        const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); j.add(new THREE.LineSegments(tg, lm)); j.userData.ph = R2() * 6; g.add(j); g.userData.jel.push(j); }
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .5 })); sp.scale.setScalar(HAZ_R.jelly * 3); g.add(sp);
    } else {
      for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(debrisG[i % 4], i % 4 === 2 ? MT.rock : i % 2 ? MT.rust : MT.wood); m.position.set((R2() - .5) * 9, (R2() - .5) * 6, (R2() - .5) * 9); m.rotation.set(R2() * 6, R2() * 6, R2() * 6); if (i % 4 === 2) m.scale.setScalar(2 + R2() * 2); g.add(m); }
      g.scale.setScalar(h.s); g.userData.spinD = (R2() - .5) * .15;
    }
    scene.add(g); return g;
  }
  W.updateHazards = (cam, t, dt) => {
    let built = 0;
    for (const h of HAZARDS) {
      if (Math.abs(h.x - cam.x) > 700 || Math.abs(h.z - cam.z) > 700) { const g = W.hz.get(h.id); if (g) { scene.remove(g); W.hz.delete(h.id); } continue; }
      let g = W.hz.get(h.id); const dead = W.hzDead.has(h.id);
      if (!g && !dead && built < 3) { g = buildHazard(h); W.hz.set(h.id, g); built++; }
      if (!g) continue; g.visible = !dead;
      if (dead) continue;
      if (g.userData.blink) { g.userData.blink.visible = Math.sin(t * 3 + h.id) > .2; g.rotation.y += dt * .1; g.position.y = h.y + Math.sin(t * .5 + h.id) * .4; }
      if (g.userData.jel) for (const j of g.userData.jel) { const p = Math.sin(t * 1.6 + j.userData.ph); j.scale.y = j.scale.x * (1 + p * .15); j.position.y += Math.sin(t * .8 + j.userData.ph) * dt * .6; }
      if (g.userData.spinD) { g.rotation.y += g.userData.spinD * dt; g.rotation.x += g.userData.spinD * dt * .5; }
    }
  };
  // compile every shader the world can use, up front, so nothing stalls when you reach a new level
  W.warmup = async (renderer, camera, extras = []) => {
    const warm = new THREE.Group(); warm.position.copy(camera.position).add(new THREE.Vector3(0, -5, -30)); scene.add(warm);
    const add = o => { o.position.set((Math.random() - .5) * 20, 0, (Math.random() - .5) * 20); warm.add(o); };
    for (const k of Object.keys(MT)) if (MT[k] && MT[k].isMaterial) { const im = new THREE.InstancedMesh(G.box, MT[k], 1); im.setMatrixAt(0, new THREE.Matrix4()); im.setColorAt(0, new THREE.Color(1, 1, 1)); add(im); }
    const kinds = [...new Set(SITES.map(q => q.kind))]; for (const k of kinds) if (B[k]) { const gg = new THREE.Group(); B[k](gg, SITES.find(q => q.kind === k)); add(gg); }
    for (const kind of ['mine', 'jelly', 'debris']) add(buildHazard({ kind, x: 0, y: 0, z: 0, g: -10, s: 1, seed: 3, id: -1 }));
    { const vl = []; const gg = new THREE.Group(); vent(gg, 0, 0, 0, 6, vl); smokeFor(gg, vl, 4); add(gg); }
    for (const o of extras) add(o);
    try { if (renderer.compileAsync) await renderer.compileAsync(scene, camera); else renderer.compile(scene, camera); } catch (e) { renderer.compile(scene, camera); }
    scene.remove(warm);
  };
  const LCOL = { arch: 0xffd0a0, plane: 0xfff0d0, kelpring: 0x9fffb0, galleon: 0xffb060, ironclad: 0xffa070, gate: 0x60f0ff, temple: 0x60e0ff, whale: 0xb0ffe0, vents: 0xff6020, crystals: 0xa070ff, monolith: 0xff50c0, heartsite: 0xff3060 };
  const LH = { arch: 20, plane: 10, kelpring: 30, galleon: 20, ironclad: 18, gate: 35, temple: 45, whale: 12, vents: 20, crystals: 25, monolith: 45, heartsite: 16 };
  const lml = new THREE.PointLight(0xffffff, 0, 140, 1.5); scene.add(lml); W.lml = lml;
  W.update = (t, dt, cam, depth) => {
    U.time.value = t; U.cam.value.copy(cam.position);
    sky.position.copy(cam.position); surf.position.x = cam.position.x; surf.position.z = cam.position.z;
    surf.visible = depth < 200;
    for (const r of rays) { r.visible = depth < 130; if (!r.visible) continue; const u = r.userData; const x = cam.position.x + (((u.ox - cam.position.x) % 240) + 360) % 240 - 120; const z = cam.position.z + (((u.oz - cam.position.z) % 240) + 360) % 240 - 120; r.position.set(x, -65, z); r.rotation.y = Math.atan2(cam.position.x - x, cam.position.z - z); r.rotation.z = u.tilt; }
    const wrap = (o, c, size) => c + (((o - c) % size) + size * 1.5) % size - size / 2;
    // fish
    const im = W.fishIM; im.visible = depth < 560; if (im.visible) {
      let i = 0;
      for (const s of W.schools) {
        const bx = wrap(s.ox, cam.position.x, 260), bz = wrap(s.oz, cam.position.z, 260); const gnd = terrainH(bx, bz);
        const a = t * s.sp + s.ph; const cx = bx + Math.cos(a) * s.r, cz = bz + Math.sin(a * 1.3) * s.r, cy = clamp(cam.position.y + s.oy, gnd + 6, -4) + Math.sin(a * .7) * 3;
        for (const f of s.fish) { const fa = t * f.sp + f.a; const px = cx + Math.cos(fa) * f.r, pz = cz + Math.sin(fa) * f.r, py = cy + f.h + Math.sin(fa * 2) * .4; e.set(0, Math.atan2(Math.sin(fa), -Math.cos(fa)), Math.sin(t * 8 + f.a) * .15); q.setFromEuler(e); m4.compose(v.set(px, py, pz), q, sc.set(1, 1, 1)); im.setMatrixAt(i++, m4); }
      }
      im.instanceMatrix.needsUpdate = true;
    }
    const jv = depth > 70;
    for (const j of W.jellies) { j.visible = jv; if (!jv) continue; const u = j.userData; const x = wrap(u.ox, cam.position.x, 240), z = wrap(u.oz, cam.position.z, 240); const gnd = terrainH(x, z); const p = Math.sin(t * 1.6 + u.ph); j.position.set(x, Math.max(gnd + 8, cam.position.y + u.oy) + Math.sin(t * .3 + u.ph) * 2, z); if (j.position.distanceTo(cam.position) < 18) j.visible = false; u.bell.scale.set(1 + p * .12, 1 - p * .12, 1 + p * .12); }
    W.snow.uniforms.uB.value = 1; W.plankton.uniforms.uB.value = smooth(180, 520, depth);
    for (const g of W.landmarks) { const d = Math.hypot(g.position.x - cam.position.x, g.position.z - cam.position.z); g.visible = d < 650; if (!g.visible) continue; if (g.userData.spin) g.userData.spin.rotation.y += dt * .5; if (g.userData.rings) g.userData.rings.children.forEach((r, k) => r.rotation.z += dt * (.2 + k * .1) * (k % 2 ? 1 : -1)); }
    { let best = null, bd = 220; for (const g of W.landmarks) { const d = g.position.distanceTo(cam.position); if (d < bd) { bd = d; best = g; } }
      if (best) { const L = best.userData.L; lml.color.setHex(LCOL[L.kind]); lml.position.set(L.x, L.y + LH[L.kind], L.z); lml.intensity = (2400 * smooth(60, 900, -L.y) + 300) * (1 - smooth(140, 220, bd)); } else lml.intensity = 0; }
    W.outpost.visible = Math.hypot(OUTPOST.x - cam.position.x, OUTPOST.z - cam.position.z) < 700;
    for (const h of W.habitats) h.visible = h.position.distanceTo(cam.position) < 650;
    W.beacon.visible = Math.sin(t * 4) > 0;
    W.updateSites(cam.position); W.updateHazards(cam.position, t, dt); W.updateMega(cam.position);
  };
  return W;
}
