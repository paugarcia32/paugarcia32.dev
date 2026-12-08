// Stylised Raspberry Pi 5 in a case with a top-mounted fan, drawn with three.js primitives.
// Loaded on demand by /setup/homelab so three.js never ships with any other page.
// Units are centimetres (the board is 8.5 × 5.6 cm).

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const CASE = { w: 9.4, h: 3, d: 6.4 };
const INTRO_MS = 1400;

function box(w: number, h: number, d: number, material: THREE.Material) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
}

function buildPi() {
  const pi = new THREE.Group();

  const shell = new THREE.MeshStandardMaterial({
    color: 0x3d3d44,
    roughness: 0.55,
  });
  const metal = new THREE.MeshStandardMaterial({
    color: 0xc9ccd1,
    metalness: 0.35,
    roughness: 0.3,
  });
  const dark = new THREE.MeshStandardMaterial({
    color: 0x111114,
    roughness: 0.8,
  });
  const usb3 = new THREE.MeshStandardMaterial({
    color: 0x2f6fde,
    roughness: 0.5,
  });
  const led = new THREE.MeshStandardMaterial({
    color: 0x29d36a,
    emissive: 0x29d36a,
    emissiveIntensity: 2,
  });

  pi.add(
    new THREE.Mesh(
      new RoundedBoxGeometry(CASE.w, CASE.h, CASE.d, 4, 0.45),
      shell,
    ),
  );

  // Fan recess on the lid, slightly off-centre like the Pi 5 active cooler.
  const top = CASE.h / 2;
  const recess = new THREE.Mesh(
    new THREE.CylinderGeometry(2.05, 2.05, 0.02, 48),
    dark,
  );
  recess.position.set(-0.6, top + 0.005, 0);
  pi.add(recess);

  const fan = new THREE.Group();
  fan.position.set(-0.6, top + 0.03, 0);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.05, 0.07, 8, 48),
    shell,
  );
  ring.rotation.x = Math.PI / 2;
  fan.add(ring);
  const rotor = new THREE.Group();
  rotor.add(
    new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 32), shell),
  );
  for (let i = 0; i < 9; i++) {
    const blade = box(1.35, 0.04, 0.42, shell);
    blade.position.x = 1.15;
    blade.rotation.x = 0.35; // pitch
    const arm = new THREE.Group();
    arm.rotation.y = (i / 9) * Math.PI * 2;
    arm.add(blade);
    rotor.add(arm);
  }
  fan.add(rotor);
  pi.add(fan);

  // Short end (+x): two USB stacks and Ethernet.
  const end = CASE.w / 2;
  const usbA = (z: number, inner: THREE.Material) => {
    const stack = new THREE.Group();
    const shellBox = box(0.3, 1.45, 1.35, metal);
    stack.add(shellBox);
    for (const y of [-0.35, 0.35]) {
      const tongue = box(0.31, 0.12, 0.85, inner);
      tongue.position.y = y;
      stack.add(tongue);
    }
    stack.position.set(end + 0.02, -0.35, z);
    return stack;
  };
  pi.add(usbA(-2.2, dark), usbA(-0.55, usb3));
  const eth = box(0.3, 1.3, 1.6, metal);
  eth.position.set(end + 0.02, -0.42, 1.55);
  const ethHole = box(0.31, 0.75, 1.1, dark);
  ethHole.position.copy(eth.position);
  pi.add(eth, ethHole);

  // Long side (-z): USB-C power and two micro-HDMI.
  const side = -CASE.d / 2 - 0.02;
  for (const [x, w] of [
    [-3, 0.9],
    [-1.4, 0.75],
    [0, 0.75],
  ]) {
    const port = box(w, 0.32, 0.3, metal);
    port.position.set(x, -0.7, side);
    pi.add(port);
  }

  // Status LED on the opposite end.
  const statusLed = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 12), led);
  statusLed.position.set(-end - 0.01, -0.9, -2.4);
  pi.add(statusLed);

  return { pi, rotor, led };
}

// Soft contact shadow: a radial gradient on a plane, cheaper than real shadows.
function groundShadow() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(0,0,0,0.35)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 10),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
    }),
  );
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = -CASE.h / 2 - 0.01;
  return plane;
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** Mounts the scene into `container`; returns a cleanup function. */
export function mountHomelabScene(container: HTMLElement): () => void {
  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(6, 12, 8);
  scene.add(sun);

  const { pi, rotor, led } = buildPi();
  const model = new THREE.Group();
  model.add(pi, groundShadow());
  scene.add(model);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(10.5, 7.5, 12);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableZoom = false; // keep page scroll working over the canvas
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.minPolarAngle = 0.3;
  controls.maxPolarAngle = Math.PI / 2 - 0.05;
  controls.autoRotateSpeed = 0.8;

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = container;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);
  resize();

  // Stop the user's drag from fighting the auto-rotation; resume it a few seconds later.
  let resumeTimer: ReturnType<typeof setTimeout> | undefined;
  controls.addEventListener("start", () => {
    controls.autoRotate = false;
    clearTimeout(resumeTimer);
  });
  controls.addEventListener("end", () => {
    if (!reducedMotion)
      resumeTimer = setTimeout(() => (controls.autoRotate = true), 3000);
  });

  const start = performance.now();
  let fanSpeed = 0;
  let introDone = false;
  const tick = (now: number) => {
    const t = reducedMotion ? 1 : Math.min((now - start) / INTRO_MS, 1);
    const e = easeOut(t);
    // Intro: the board rises and swings into place while the fan spins up.
    pi.position.y = (1 - e) * -1.5;
    model.rotation.y = (1 - e) * -0.9;
    if (t === 1 && !introDone) {
      introDone = true;
      controls.autoRotate = !reducedMotion;
    }
    if (!reducedMotion) {
      fanSpeed = Math.min(fanSpeed + 0.004, 0.25);
      rotor.rotation.y -= fanSpeed;
      led.emissiveIntensity = 1.5 + Math.sin(now / 400);
    }
    controls.update();
    renderer.render(scene, camera);
  };

  // Only render while the canvas is on screen.
  const visibility = new IntersectionObserver(([entry]) => {
    renderer.setAnimationLoop(entry.isIntersecting ? tick : null);
  });
  visibility.observe(container);

  return () => {
    visibility.disconnect();
    resizeObserver.disconnect();
    clearTimeout(resumeTimer);
    renderer.setAnimationLoop(null);
    controls.dispose();
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material)
          ? obj.material
          : [obj.material];
        for (const m of mats) {
          (m as THREE.MeshBasicMaterial).map?.dispose();
          m.dispose();
        }
      }
    });
    renderer.dispose();
    renderer.domElement.remove();
  };
}
