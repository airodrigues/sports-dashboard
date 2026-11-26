import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { PulseController } from './types';

/**
 * "Pulso": a heart of particles in heart-rate-zone colours that beats at the owner's resting HR,
 * with drifting dust and an ECG trace. Keystrokes ripple through it, a wrong password flashes it red,
 * a correct one bursts it outwards. Pauses when hidden; one static frame under reduced motion;
 * a plain gradient when WebGL is unavailable.
 */

const ZONE_TOKENS = ['--color-z2', '--color-z3', '--color-zone-amber', '--color-z5'];
let zones: THREE.Color[] | null = null;

/** The four stops of the zone gradient, read once from the page's tokens. */
function zoneColors(): THREE.Color[] {
  if (zones === null) {
    const style = getComputedStyle(document.documentElement);
    zones = ZONE_TOKENS.map((name) => new THREE.Color(style.getPropertyValue(name).trim() || 'white'));
  }
  return zones;
}

function zoneColor(t: number, out: THREE.Color): THREE.Color {
  const z = zoneColors();
  const x = Math.min(0.999, Math.max(0, t)) * (z.length - 1);
  const i = Math.floor(x);
  return out.copy(z[i]!).lerp(z[i + 1]!, x - i);
}

/** Implicit 3D heart (z is up): (x²+9/4y²+z²−1)³ − x²z³ − 9/80·y²z³. Negative inside. */
function heartF(x: number, y: number, z: number): number {
  const a = x * x + 2.25 * y * y + z * z - 1;
  return a * a * a - x * x * z * z * z - 0.1125 * y * y * z * z * z;
}

/** Points in a thin shell just inside the surface, by rejection sampling. */
function heartPoints(count: number): { pos: Float32Array; col: Float32Array; rnd: Float32Array } {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const rnd = new Float32Array(count);
  const c = new THREE.Color();
  let n = 0;
  let guard = 0;
  while (n < count && guard++ < count * 400) {
    const x = (Math.random() * 2 - 1) * 1.4;
    const y = (Math.random() * 2 - 1) * 0.9;
    const z = Math.random() * 2.6 - 1.4;
    const f = heartF(x, y, z);
    if (f > 0 || f < -0.045) continue;
    // three.js is y-up: (x, z, y). Scale to ~2.4 units tall.
    pos.set([x * 1.35, z * 1.35 + 0.1, y * 1.35], n * 3);
    zoneColor((z + 1.25) / 2.4, c);
    col.set([c.r, c.g, c.b], n * 3);
    rnd[n] = Math.random();
    n++;
  }
  return { pos: pos.subarray(0, n * 3), col: col.subarray(0, n * 3), rnd: rnd.subarray(0, n) };
}

/** Lub-dub envelope for one beat, phase in [0, 1). */
function beat(phase: number): number {
  const bump = (p: number, c: number, w: number) => Math.exp(-(((p - c) / w) ** 2));
  return bump(phase, 0.06, 0.035) + 0.6 * bump(phase, 0.2, 0.04);
}

/** One ECG period, phase in [0, 1): P wave, QRS spike, T wave. */
function ecg(phase: number): number {
  const g = (c: number, w: number, a: number) => a * Math.exp(-(((phase - c) / w) ** 2));
  return g(0.12, 0.025, 0.12) + g(0.2, 0.006, -0.15) + g(0.22, 0.008, 1) + g(0.24, 0.007, -0.3) + g(0.42, 0.045, 0.25);
}

const VERT = /* glsl */ `
  attribute float aRand;
  uniform float uTime, uScale, uRipple, uReject, uExplode, uSize, uPixelRatio;
  varying vec3 vColor;
  varying float vAlpha, vGlow;
  void main() {
    vec3 p = position * uScale;
    float r = length(position);
    float front = uRipple * 3.2;
    float rip = exp(-pow((r - front) * 5.0, 2.0)) * (1.0 - clamp(uRipple / 1.2, 0.0, 1.0));
    vec3 dir = normalize(position + vec3(0.0001));
    p += dir * rip * 0.14;
    p += vec3(sin(uTime * 0.9 + aRand * 40.0), cos(uTime * 0.7 + aRand * 30.0), sin(uTime * 0.8 + aRand * 20.0)) * 0.012;
    p.x += uReject * sin(uTime * 70.0 + aRand * 6.0) * 0.07;
    p += normalize(dir + vec3(aRand - 0.5) * 0.6) * pow(uExplode, 1.6) * (6.0 + aRand * 10.0);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * uPixelRatio * (0.6 + aRand * 0.8) * (1.0 + rip * 1.6) / -mv.z;
    vColor = mix(color, vec3(1.0, 0.24, 0.36), uReject * 0.85);
    vGlow = rip + (uScale - 1.0) * 6.0;
    vAlpha = (1.0 - uExplode) * (0.55 + aRand * 0.45);
  }
`;

const FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha, vGlow;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d) * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor * (1.0 + vGlow * 0.8), a);
  }
`;

function hasWebGL(): boolean {
  if (typeof WebGLRenderingContext === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function Fallback() {
  return (
    <div
      aria-hidden
      className="absolute inset-0"
      style={{
        background:
          'radial-gradient(40% 35% at 50% 38%, rgb(224 69 123 / 0.35), transparent 70%), radial-gradient(35% 30% at 42% 46%, rgb(76 141 246 / 0.3), transparent 70%), var(--color-bg)',
      }}
    />
  );
}

export default function PulseScene({ bpm, onReady }: { bpm: number; onReady: (c: PulseController) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [supported] = useState(hasWebGL);
  // The parent passes a fresh callback each render; keep the latest without rebuilding the scene.
  const ready = useRef(onReady);
  ready.current = onReady;

  useEffect(() => {
    const el = host.current;
    if (!el || !supported) {
      ready.current({ keystroke() {}, reject() {}, enter: () => Promise.resolve() });
      return;
    }
    const still = reducedMotion();
    const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance' });
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x000000, 0);
    el.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 0.2, 6.2);

    // Heart particles — fewer on small screens.
    const area = Math.min(1, (window.innerWidth * window.innerHeight) / (1440 * 900));
    const { pos, col, rnd } = heartPoints(Math.round(3500 + 4000 * Math.sqrt(area)));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));
    const uniforms = {
      uTime: { value: 0 },
      uScale: { value: 1 },
      uRipple: { value: 9 },
      uReject: { value: 0 },
      uExplode: { value: 0 },
      uSize: { value: 26 },
      uPixelRatio: { value: dpr },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const heart = new THREE.Points(geo, mat);
    heart.position.y = 0.55;
    scene.add(heart);

    // Dust.
    const dustN = 900;
    const dustPos = new Float32Array(dustN * 3);
    for (let i = 0; i < dustN; i++) {
      const r = 4 + Math.random() * 10;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(Math.random() * 2 - 1);
      dustPos.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.6, r * Math.sin(ph) * Math.sin(th) - 4], i * 3);
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({ color: 0xc2b8cf, size: 1.4 * dpr, sizeAttenuation: false, transparent: true, opacity: 0.4, depthWrite: false });
    const dust = new THREE.Points(dustGeo, dustMat);
    scene.add(dust);

    // ECG trace below the heart.
    const ecgN = 240;
    const ecgPos = new Float32Array(ecgN * 3);
    const ecgGeo = new THREE.BufferGeometry();
    ecgGeo.setAttribute('position', new THREE.BufferAttribute(ecgPos, 3));
    const ecgCol = new Float32Array(ecgN * 3);
    const tmp = new THREE.Color();
    for (let i = 0; i < ecgN; i++) {
      zoneColor(i / (ecgN - 1), tmp);
      ecgCol.set([tmp.r, tmp.g, tmp.b], i * 3);
    }
    ecgGeo.setAttribute('color', new THREE.BufferAttribute(ecgCol, 3));
    const ecgMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending });
    const ecgLine = new THREE.Line(ecgGeo, ecgMat);
    ecgLine.position.set(0, -1.9, -0.5);
    scene.add(ecgLine);

    const period = 60 / bpm;
    let baseZ = 6.2;
    let rippleAt = -10;
    let rejectAt = -10;
    let explodeAt = -1;
    let explodeDone: (() => void) | null = null;
    const pointer = { x: 0, y: 0 };
    const clock = new THREE.Clock();

    function frame() {
      const t = clock.getElapsedTime();
      const phase = (t % period) / period;
      const b = still ? 0 : beat(phase);
      uniforms.uTime.value = t;
      uniforms.uScale.value = 1 + b * 0.055;
      uniforms.uRipple.value = t - rippleAt;
      uniforms.uReject.value = Math.max(0, 1 - (t - rejectAt) / 0.6);
      if (explodeAt >= 0) {
        const p = Math.min(1, (t - explodeAt) / 1.1);
        uniforms.uExplode.value = p;
        camera.position.z = baseZ - p * p * 3.5;
        if (p >= 1 && explodeDone) {
          explodeDone();
          explodeDone = null;
        }
      }
      heart.rotation.y = still ? 0.35 : t * 0.22;
      dust.rotation.y = t * 0.012;
      camera.position.x += (pointer.x * 0.45 - camera.position.x) * 0.04;
      camera.position.y += (0.2 + pointer.y * 0.3 - camera.position.y) * 0.04;
      camera.lookAt(0, 0.3, 0);

      // ECG scrolls one period per beat across the screen width.
      const span = 9;
      for (let i = 0; i < ecgN; i++) {
        const u = i / (ecgN - 1);
        const ph = (((u * 2.2 - t / period) % 1) + 1) % 1;
        ecgPos.set([(u - 0.5) * span, ecg(ph) * 0.55, 0], i * 3);
      }
      ecgGeo.attributes.position!.needsUpdate = true;
      ecgMat.opacity = 0.35 + b * 0.35;

      renderer.render(scene, camera);
    }

    function resize() {
      const w = el!.clientWidth || window.innerWidth;
      const h = el!.clientHeight || window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // Pull back on narrow screens so the heart's full width (~4.6 units) fits the horizontal field of view.
      baseZ = Math.max(6.2, 2.5 / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect));
      camera.position.z = baseZ;
      camera.updateProjectionMatrix();
      if (still) frame();
    }

    const onPointer = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    const onVisibility = () => renderer.setAnimationLoop(document.hidden || still ? null : frame);

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointer);
    document.addEventListener('visibilitychange', onVisibility);
    onVisibility();

    ready.current({
      keystroke() {
        rippleAt = clock.getElapsedTime();
      },
      reject() {
        rejectAt = clock.getElapsedTime();
      },
      enter() {
        if (still) return Promise.resolve();
        return new Promise<void>((resolve) => {
          explodeAt = clock.getElapsedTime();
          explodeDone = resolve;
        });
      },
    });

    return () => {
      renderer.setAnimationLoop(null);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVisibility);
      for (const o of [geo, mat, dustGeo, dustMat, ecgGeo, ecgMat]) o.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [bpm, supported]);

  return (
    <div ref={host} aria-hidden className="absolute inset-0">
      {!supported && <Fallback />}
    </div>
  );
}
