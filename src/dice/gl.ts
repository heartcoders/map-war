import { DREH_MS, augen, boniText, haltMs, paarSieg, verlustText } from './boni.ts';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { DICE_STYLES, diceCount } from '../game/rules.ts';
import { S, opt } from '../state.ts';
import type { Roll } from '../types.ts';
import { $, sleep } from '../util.ts';
import { DSTY, FV, drawFace, type Side } from './faces.ts';

/* ---------- Echte 3D-Würfel mit Physik (wird bei Bedarf nachgeladen) ---------- */

// Farben und Licht wie ohne Farbmanagement: Texturen werden unverändert ausgegeben.
THREE.ColorManagement.enabled = false;
const LIGHT = Math.PI;

interface GLState {
  ren: THREE.WebGLRenderer;
  scene: THREE.Scene;
  cam: THREE.PerspectiveCamera;
  geo: THREE.BufferGeometry;
  inner: THREE.BoxGeometry;
  tex: Record<string, { map: THREE.CanvasTexture; bump: THREE.CanvasTexture | null }[]>;
  meshes: THREE.Mesh[];
  tok: number;
}
let GL: GLState | null = null;

export function initGL() {
  const ren = new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('gl'), alpha: true, antialias: true });
  ren.outputColorSpace = THREE.LinearSRGBColorSpace;
  ren.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  ren.shadowMap.enabled = true;
  ren.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  scene.add(new THREE.AmbientLight(0xffffff, 0.6 * LIGHT));
  const sun = new THREE.DirectionalLight(0xffffff, 0.9 * LIGHT);
  sun.position.set(-5, 14, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera;
  sc.left = -9;
  sc.right = 9;
  sc.top = 9;
  sc.bottom = -9;
  sc.far = 45;
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.55 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  // Würfel mit abgerundeten Kanten
  const geo = new THREE.BoxGeometry(1, 1, 1, 7, 7, 7), p = geo.attributes.position!, r = 0.13, h = 0.5 - r, v = new THREE.Vector3(), c = new THREE.Vector3(), cl = (x: number) => Math.max(-h, Math.min(h, x));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(cl(v.x), cl(v.y), cl(v.z));
    v.sub(c);
    if (v.lengthSq() > 1e-9) v.normalize().multiplyScalar(r);
    v.add(c);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  // Umgebung für Spiegelungen
  const es = new THREE.Scene();
  es.add(new THREE.Mesh(new THREE.SphereGeometry(30, 16, 8), new THREE.MeshBasicMaterial({ color: 0x39404e, side: THREE.BackSide })));
  const pan = (x: number, y: number, z: number, col: number, sz: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    es.add(m);
  };
  pan(-9, 13, 7, 0xfff3dc, 11);
  pan(11, 7, -7, 0xa9c4ff, 8);
  pan(0, -12, 0, 0x4a3624, 40);
  pan(4, 10, 12, 0xffffff, 5);
  try {
    scene.environment = new THREE.PMREMGenerator(ren).fromScene(es, 0.04).texture;
  } catch {
    /* ohne Umgebung */
  }
  GL = { ren, scene, cam, geo, inner: new THREE.BoxGeometry(0.9, 0.9, 0.9), tex: {}, meshes: [], tok: 0 };
}

const VOL_V = 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  VOL_F = `precision highp float;varying vec3 vP;uniform vec3 uCam,uUp,uC1,uC2;uniform float uTime,uGain,uMode;
float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return n(p)*.55+n(p*2.1)*.3+n(p*4.3)*.15;}
void main(){vec3 rd=normalize(vP-uCam),p=vP+rd*.02,col=vec3(0.);float a=0.;
 for(int i=0;i<24;i++){if(max(abs(p.x),max(abs(p.y),abs(p.z)))>.455)break;float d;vec3 c;
  if(uMode<.5){float hg=dot(p,uUp)+.45;vec3 r=p-uUp*dot(p,uUp),q=p-uUp*uTime*1.7;d=fbm(q*4.6)*1.3-hg*.9-length(r)*1.15+.34;d=max(d,0.)*3.4;c=mix(uC1,uC2,clamp(d*1.1,0.,1.));c=mix(c,vec3(1.,.97,.85),clamp(d-1.1,0.,1.));d+=max(0.,.16-hg)*2.5;}
  else{float sw=atan(p.z,p.x)+length(p)*5.-uTime*1.1;d=fbm(p*3.6+vec3(sin(sw),uTime*.25,cos(sw))*.7)-.4-length(p)*.3;d=max(d,0.)*4.2;c=mix(uC1,uC2,clamp(d,0.,1.));float sp=pow(n(p*24.+uTime*.4),20.)*5.;c+=vec3(sp);d+=sp*.3;}
  col+=c*d*.085*(1.-a);a=min(1.,a+d*.05);p+=rd*.042;}
 gl_FragColor=vec4(col*uGain,1.);}`;

type DieMat = THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
const mats = (m: THREE.Mesh) => m.material as DieMat[];

function makeDie(sty: string, side: Side) {
  const gl = GL!, att = side === 'a', k = sty + side;
  let T = gl.tex[k];
  if (!T)
    T = gl.tex[k] = FV.map((_, fi) => {
      const f = drawFace(sty, side, fi), m = new THREE.CanvasTexture(f.c);
      m.anisotropy = 4;
      return { map: m, bump: f.bc ? new THREE.CanvasTexture(f.bc) : null };
    });
  const vol = sty === 'feuer' || sty === 'magie',
    list = T.map((t): DieMat => {
      const o = { map: t.map, transparent: true };
      if (sty === 'lack') return new THREE.MeshPhysicalMaterial({ ...o, roughness: att ? 0.22 : 0.34, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08 });
      if (sty === 'holz') return new THREE.MeshStandardMaterial({ ...o, bumpMap: t.bump, bumpScale: 0.035, roughness: 0.68, metalness: 0 });
      if (sty === 'knochen') return new THREE.MeshStandardMaterial({ ...o, bumpMap: t.bump, bumpScale: 0.03, roughness: 0.46, metalness: 0 });
      if (vol) return new THREE.MeshPhysicalMaterial({ ...o, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, depthWrite: false });
      return new THREE.MeshStandardMaterial({ ...o, roughness: 0.3, metalness: 0.1 });
    }),
    m = new THREE.Mesh(gl.geo, list);
  m.castShadow = true;
  if (vol) {
    const fire = sty === 'feuer',
      C = fire ? (att ? [[1, 0.16, 0.02], [1, 0.72, 0.12]] : [[0.04, 0.2, 1], [0.45, 0.85, 1]]) : att ? [[0.5, 0.18, 1], [0.92, 0.7, 1]] : [[0.05, 0.75, 0.75], [0.7, 1, 0.95]],
      v = new THREE.Mesh(
        gl.inner,
        new THREE.ShaderMaterial({
          vertexShader: VOL_V,
          fragmentShader: VOL_F,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uCam: { value: new THREE.Vector3() },
            uUp: { value: new THREE.Vector3(0, 1, 0) },
            uC1: { value: new THREE.Vector3(...(C[0] as [number, number, number])) },
            uC2: { value: new THREE.Vector3(...(C[1] as [number, number, number])) },
            uTime: { value: Math.random() * 9 },
            uGain: { value: fire ? 1.05 : 1 },
            uMode: { value: fire ? 0 : 1 },
          },
        }),
      );
    v.renderOrder = 1;
    m.renderOrder = 2;
    m.add(v);
    m.userData.vol = v;
    m.userData.gain = (v.material as THREE.ShaderMaterial).uniforms.uGain!.value;
  }
  return m;
}

const volOf = (m: THREE.Mesh) => m.userData.vol as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | undefined;

function glRender() {
  const { ren, scene, cam, meshes } = GL!, t = performance.now() / 1000;
  for (const m of meshes) {
    const v = volOf(m);
    if (!v) continue;
    const u = v.material.uniforms;
    u.uTime!.value = t + m.id;
    m.updateMatrixWorld();
    (u.uCam!.value as THREE.Vector3).copy(cam.position);
    m.worldToLocal(u.uCam!.value);
    const e = m.matrixWorld.elements, sx = Math.hypot(e[0]!, e[1]!, e[2]!) || 1;
    (u.uUp!.value as THREE.Vector3).set(e[1]! / sx, e[5]! / sx, e[9]! / sx).normalize();
  }
  ren.render(scene, cam);
}

function styleOf(p: number) {
  const G = S.G!;
  if (!G.dsty) G.dsty = G.players.map((pl) => (pl.ai ? DICE_STYLES[(Math.random() * 5) | 0]! : null));
  return G.dsty[p] || (DSTY[opt.dstyle] ? opt.dstyle : 'lack');
}

/** Würfel physikalisch simulieren; Bahn wird aufgezeichnet und später abgespielt. */
function simDice(n: number, an: number, hx: number, hz: number) {
  const W = new CANNON.World();
  W.gravity.set(0, -80, 0);
  (W.solver as CANNON.GSSolver).iterations = 14;
  const m = new CANNON.Material();
  W.addContactMaterial(new CANNON.ContactMaterial(m, m, { friction: 0.42, restitution: 0.3 }));
  const wall = (x: number, y: number, z: number, ax: number, ay: number, ang: number) => {
    const b = new CANNON.Body({ mass: 0, material: m });
    b.addShape(new CANNON.Plane());
    b.position.set(x, y, z);
    if (ang) b.quaternion.setFromAxisAngle(new CANNON.Vec3(ax, ay, 0), ang);
    W.addBody(b);
  };
  wall(0, 0, 0, 1, 0, -Math.PI / 2);
  wall(-hx, 0, 0, 0, 1, Math.PI / 2);
  wall(hx, 0, 0, 0, 1, -Math.PI / 2);
  wall(0, 0, -hz, 0, 0, 0);
  wall(0, 0, hz, 0, 1, Math.PI);
  const B: CANNON.Body[] = [], R = Math.random;
  for (let i = 0; i < n; i++) {
    const att = i < an, k = att ? i : i - an,
      b = new CANNON.Body({ mass: 1, material: m, shape: new CANNON.Box(new CANNON.Vec3(0.5, 0.5, 0.5)), linearDamping: 0.2, angularDamping: 0.3 });
    b.position.set((att ? -1 : 1) * (hx * 0.22 + k * 1.15) + (R() - 0.5) * 0.4, 1.3 + R() * 1.8 + k * 0.35, hz - 0.8 - R() * 0.7);
    b.quaternion.setFromEuler(R() * 6.3, R() * 6.3, R() * 6.3);
    b.velocity.set((att ? 1 : -1) * (0.5 + R() * 4), 1 + R() * 3, -(11 + R() * 9));
    b.angularVelocity.set((R() - 0.5) * 36, (R() - 0.5) * 36, (R() - 0.5) * 36);
    W.addBody(b);
    B.push(b);
  }
  const rec: Float32Array[] = [];
  let still = 0;
  for (let st = 0; st < 460; st++) {
    W.step(1 / 60);
    const f = new Float32Array(n * 7);
    let mv = 0;
    B.forEach((b, i) => {
      f.set([b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w], i * 7);
      mv = Math.max(mv, b.velocity.length() + b.angularVelocity.length());
    });
    rec.push(f);
    if (mv < 0.1) {
      if (++still > 10) break;
    } else still = 0;
  }
  const AX = [[1, 0, 0, 1], [-1, 0, 0, 6], [0, 1, 0, 2], [0, -1, 0, 5], [0, 0, 1, 3], [0, 0, -1, 4]] as const;
  let ok = still > 10;
  const vals = B.map((b) => {
    let best = -2, val = 1;
    for (const [x, y, z, vv] of AX) {
      const w = b.quaternion.vmult(new CANNON.Vec3(x, y, z));
      if (w.y > best) {
        best = w.y;
        val = vv;
      }
    }
    if (best < 0.97 || b.position.y > 0.62) ok = false;
    return val;
  });
  return { rec, vals, ok };
}

export interface Vis {
  x: number;
  y: number;
  w: number;
  h: number;
}

export async function roll3D(a: number, d: number, dur: number, v: Vis, werte: (r: Roll) => Roll = (r) => r): Promise<Roll> {
  const G = S.G!, [an, dn] = diceCount(a, d), n = an + dn, gl = GL!, { ren, scene, cam } = gl, tok = ++gl.tok, cv3 = $<HTMLCanvasElement>('gl');
  $('table').hidden = true;
  cv3.hidden = false;
  cv3.style.left = v.x + 'px';
  cv3.style.top = v.y + 'px';
  ren.setSize(v.w, v.h, true);
  const ppu = Math.max(27, Math.min(38, v.w / 13)), fov = (32 * Math.PI) / 180, D = v.h / (ppu * 2 * Math.tan(fov / 2)), th = 0.34;
  cam.aspect = v.w / v.h;
  cam.updateProjectionMatrix();
  cam.position.set(0, D * Math.cos(th), D * Math.sin(th) + 0.6);
  cam.lookAt(0, 0, 0.6);
  const hx = Math.min(4.6, v.w / ppu / 2 - 0.8), hz = Math.min(3.3, (v.h / ppu / 2) * 0.8 - 0.8);
  let sim = simDice(n, an, hx, hz);
  for (let k = 1; k < 8 && !sim.ok; k++) sim = simDice(n, an, hx, hz);
  const { rec, vals } = sim, stA = styleOf(G.owner[a]!), stD = styleOf(G.owner[d]!);
  gl.meshes.forEach((m) => {
    scene.remove(m);
    mats(m).forEach((x) => x.dispose());
    volOf(m)?.material.dispose();
  });
  const meshes = (gl.meshes = vals.map((_, i) => {
    const m = makeDie(i < an ? stA : stD, i < an ? 'a' : 'd');
    scene.add(m);
    return m;
  }));
  const speed = dur >= 800 ? 1.5 : dur >= 500 ? 2.2 : 3;
  await new Promise<void>((res) => {
    const t0 = performance.now();
    const step = (now: number) => {
      if (gl.tok !== tok) return res();
      const fi = Math.min(rec.length - 1, Math.max(0, Math.floor(((now - t0) / 1000) * 60 * speed))), f = rec[fi]!;
      meshes.forEach((m, i) => {
        m.position.set(f[i * 7]!, f[i * 7 + 1]!, f[i * 7 + 2]!);
        m.quaternion.set(f[i * 7 + 3]!, f[i * 7 + 4]!, f[i * 7 + 5]!, f[i * 7 + 6]!);
      });
      glRender();
      if (fi < rec.length - 1) requestAnimationFrame(step);
      else res();
    };
    step(t0);
  });
  const oa = [...Array(an).keys()].sort((x, y) => vals[y]! - vals[x]!), od = [...Array(dn).keys()].map((i) => i + an).sort((x, y) => vals[y]! - vals[x]!),
    ad = oa.map((i) => vals[i]!), dd = od.map((i) => vals[i]!);
  let ld = 0;
  for (let i = 0; i < Math.min(an, dn); i++) if (ad[i]! > dd[i]!) ld++;
  // Gewertet wird mit allen Boni, damit die Sieger leuchten, die wirklich gewinnen
  const erg = werte({ ad, dd, la: Math.min(an, dn) - ld, ld, an }), W = augen(erg), reihe = [...oa, ...od];
  const win = new Set<number>(), lose = new Set<number>();
  for (let i = 0; i < Math.min(an, dn); i++) {
    const s = paarSieg(erg, i);
    win.add(s ? oa[i]! : od[i]!);
    lose.add(s ? od[i]! : oa[i]!);
  }
  // Würfel ordentlich nebeneinander legen, Augenzahl nach oben
  const UP: Record<number, number[]> = { 1: [0, 0, 1, Math.PI / 2], 6: [0, 0, 1, -Math.PI / 2], 2: [1, 0, 0, 0], 5: [1, 0, 0, Math.PI], 3: [1, 0, 0, -Math.PI / 2], 4: [1, 0, 0, Math.PI / 2] },
    tg = meshes.map((m, i) => {
      const att = i < an, rank = (att ? oa : od).indexOf(i), u = UP[W[reihe.indexOf(i)]![0]]!;
      return {
        p0: m.position.clone(),
        q0: m.quaternion.clone(),
        p1: new THREE.Vector3((rank - (Math.max(an, dn) - 1) / 2) * 1.45, 0.5, att ? -0.2 : 1.35),
        q1: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(u[0], u[1], u[2]), u[3]!),
      };
    });
  if (gl.tok === tok) {
    await sleep(50);
    await new Promise<void>((res) => {
      const t0 = performance.now();
      const step = (now: number) => {
        if (gl.tok !== tok) return res();
        const t = Math.min(1, (now - t0) / 230), e = t * t * (3 - 2 * t);
        meshes.forEach((m, i) => {
          m.position.lerpVectors(tg[i]!.p0, tg[i]!.p1, e);
          m.position.y += Math.sin(t * Math.PI) * 0.5;
          m.quaternion.copy(tg[i]!.q0).slerp(tg[i]!.q1, e);
        });
        glRender();
        if (t < 1) requestAnimationFrame(step);
        else res();
      };
      step(t0);
    });
  }
  const tb = $('table');
  tb.hidden = false;
  tb.replaceChildren();
  const tr = document.createElement('p');
  tr.id = 'tres';
  tr.style.left = v.x + v.w / 2 + 'px';
  tr.style.top = v.y + v.h / 2 + ppu * 2.6 + 'px';
  tb.append(tr);
  // Boni: kurz die gewürfelte Zahl, dann dreht der Würfel auf die gewertete
  if (gl.tok === tok && boniText(erg)) {
    await sleep(haltMs(dur));
    const neu = W.map(([von, bis], k) => ({ von, bis, i: reihe[k]! })).filter((x) => x.von !== x.bis);
    if (gl.tok === tok) {
      tr.textContent = boniText(erg);
      for (const { von, bis, i } of neu) {
        const p = tg[i]!.p1.clone().project(cam), m = document.createElement('span');
        m.className = 'wmark';
        m.textContent = `${von} → ${bis}`;
        m.style.left = v.x + ((p.x + 1) / 2) * v.w + 'px';
        m.style.top = v.y + ((1 - p.y) / 2) * v.h + (i < an ? -ppu * 1.35 : ppu * 0.85) + 'px';
        tb.append(m);
      }
    }
    const dreh = neu.map(({ bis, i }) => ({ m: meshes[i]!, q0: tg[i]!.q1, q1: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(UP[bis]![0], UP[bis]![1], UP[bis]![2]), UP[bis]![3]!) }));
    await new Promise<void>((res) => {
      const t0 = performance.now();
      const step = (now: number) => {
        if (gl.tok !== tok) return res();
        const t = Math.max(0, Math.min(1, (now - t0) / DREH_MS)), e = t * t * (3 - 2 * t);
        for (const x of dreh) {
          x.m.quaternion.copy(x.q0).slerp(x.q1, e);
          x.m.position.y = 0.5 + Math.sin(t * Math.PI) * 0.5;
        }
        glRender();
        if (t < 1) requestAnimationFrame(step);
        else res();
      };
      step(t0);
    });
  }
  meshes.forEach((m, i) => {
    const v = volOf(m);
    if (v && !win.has(i)) v.material.uniforms.uGain!.value = m.userData.gain * (lose.has(i) ? 0.18 : 0.5);
    mats(m).forEach((x) => {
      if (win.has(i)) {
        x.emissive.setHex(0xffc44d);
        x.emissiveMap = x.map;
      } else x.opacity = lose.has(i) ? 0.3 : 0.6;
      x.needsUpdate = true;
    });
  });
  const t1 = performance.now();
  const pulse = (now: number) => {
    if (gl.tok !== tok || cv3.hidden) return;
    const q = Math.min(1, (now - t1) / 260), w = 0.5 + 0.5 * Math.sin((now - t1) / 230);
    meshes.forEach((m, i) => {
      const v = volOf(m);
      if (win.has(i)) {
        m.scale.setScalar(1 + 0.24 * q + 0.04 * w);
        m.position.y = 0.5 + 0.35 * q;
        mats(m).forEach((x) => (x.emissiveIntensity = v ? 0 : 0.05 + 0.08 * w));
        if (v) v.material.uniforms.uGain!.value = m.userData.gain * (1.15 + 0.3 * w);
      } else if (lose.has(i)) m.scale.setScalar(1 - 0.14 * q);
    });
    glRender();
    requestAnimationFrame(pulse);
  };
  pulse(t1);
  if (gl.tok === tok) tr.textContent = [boniText(erg), verlustText(erg)].filter(Boolean).join('\n');
  return erg;
}

/** Laufende 3D-Animation abbrechen. */
export function stopGL() {
  if (GL) GL.tok++;
}
