// Stylised Raspberry Pi 5 in a case with a top-mounted fan, drawn with three.js primitives.
// Loaded on demand by /setup/self-hosting so three.js never ships with any other page.
// Units are centimetres (the board is 8.5 × 5.6 cm).

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const CASE = { w: 9.4, h: 3, d: 6.4, wall: 0.2, corner: 0.5 };
const WALL = { bottom: -1.3, top: 1.12 }; // between the base plate and the lid
const BOARD_TOP = -0.9;
const FAN = { x: -0.6, y: 1.22, r: 1.95 };
const INTRO_MS = 1400;

type Rect = { x: number; y: number; w: number; h: number; r?: number };

function box(w: number, h: number, d: number, material: THREE.Material) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
}

function roundedRect<T extends THREE.Path>(path: T, rect: Rect): T {
  const { x, y, w, h, r = 0.05 } = rect;
  const [cx, cy] = [w / 2 - r, h / 2 - r];
  path.absarc(x + cx, y + cy, r, 0, Math.PI / 2, false);
  path.absarc(x - cx, y + cy, r, Math.PI / 2, Math.PI, false);
  path.absarc(x - cx, y - cy, r, Math.PI, Math.PI * 1.5, false);
  path.absarc(x + cx, y - cy, r, Math.PI * 1.5, Math.PI * 2, false);
  path.closePath();
  return path;
}

/** Rounded plate in the XY plane with holes cut through it; its front face sits at z = 0. */
function plate(
  rect: Rect,
  depth: number,
  // A pair paints the faces and the cut edges (the inside of the holes) separately.
  material: THREE.Material | THREE.Material[],
  holes: (Rect | THREE.Path)[] = [],
  bevel = 0,
) {
  // The bevel grows the outline, so shrink it first to keep the requested size.
  const shape = roundedRect(new THREE.Shape(), {
    ...rect,
    w: rect.w - bevel * 2,
    h: rect.h - bevel * 2,
  });
  shape.holes = holes.map((hole) =>
    hole instanceof THREE.Path ? hole : roundedRect(new THREE.Path(), hole),
  );
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: depth - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 5,
    curveSegments: 16,
  });
  geometry.translate(0, 0, bevel - depth);
  return new THREE.Mesh(geometry, material);
}

function buildMaterials() {
  const standard = (
    color: number,
    roughness: number,
    metalness = 0,
    side: THREE.Side = THREE.FrontSide,
  ) => new THREE.MeshStandardMaterial({ color, roughness, metalness, side });
  const glow = (color: number) =>
    new THREE.MeshStandardMaterial({
      color: 0x000000,
      emissive: color,
      emissiveIntensity: 1,
    });
  return {
    shell: standard(0x1f2024, 0.62),
    fan: standard(0x131417, 0.4, 0, THREE.DoubleSide),
    metal: standard(0xc9ccd1, 0.28, 0.9),
    sleeve: standard(0x3a3c40, 0.5, 0.6),
    aluminium: standard(0x8d9299, 0.4, 0.85),
    gold: standard(0xd9a93f, 0.3, 0.9),
    dark: standard(0x0c0c0e, 0.85),
    usb3: standard(0x2f6fde, 0.5),
    pcb: standard(0x14613a, 0.6),
    led: glow(0x29d36a),
    amber: glow(0xffa928),
  };
}

type Materials = ReturnType<typeof buildMaterials>;

// Connectors: local origin at the centre of the opening, facing +z.

function usbA(m: Materials, inner: THREE.Material) {
  const port = new THREE.Group();
  const openings = [-0.37, 0.37].map((y) => ({ x: 0, y, w: 1.16, h: 0.52 }));
  port.add(
    plate({ x: 0, y: 0, w: 1.32, h: 1.56 }, 1, [m.metal, m.sleeve], openings),
  );
  const back = box(1.25, 1.45, 0.05, m.dark);
  back.position.z = -0.85;
  port.add(back);
  for (const { y } of openings) {
    const tongue = box(0.98, 0.17, 0.8, inner);
    tongue.position.set(0, y + 0.09, -0.48);
    port.add(tongue);
    for (let i = 0; i < 4; i++) {
      const contact = box(0.1, 0.015, 0.6, m.gold);
      contact.position.set(-0.33 + i * 0.22, y, -0.45);
      port.add(contact);
    }
  }
  return port;
}

function ethernet(m: Materials) {
  const port = new THREE.Group();
  // RJ45 opening: wide socket with the stepped latch notch at the bottom.
  const opening = new THREE.Path(
    [
      [-0.6, 0.45],
      [-0.6, -0.25],
      [-0.32, -0.25],
      [-0.32, -0.38],
      [-0.17, -0.38],
      [-0.17, -0.5],
      [0.17, -0.5],
      [0.17, -0.38],
      [0.32, -0.38],
      [0.32, -0.25],
      [0.6, -0.25],
      [0.6, 0.45],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
  );
  port.add(
    plate({ x: 0, y: 0, w: 1.6, h: 1.34 }, 1, [m.metal, m.sleeve], [opening]),
  );
  const back = box(1.5, 1.25, 0.05, m.dark);
  back.position.z = -0.7;
  port.add(back);
  for (let i = 0; i < 8; i++) {
    const pin = box(0.045, 0.03, 0.5, m.gold);
    pin.position.set(-0.36 + i * 0.103, 0.3, -0.42);
    pin.rotation.x = -0.35;
    port.add(pin);
  }
  for (const [x, material] of [
    [-0.57, m.led],
    [0.57, m.amber],
  ] as const) {
    const light = box(0.24, 0.13, 0.03, material);
    light.position.set(x, -0.5, 0);
    port.add(light);
  }
  return port;
}

/** USB-C and micro-HDMI: a thin metal sleeve around a contact tongue. */
function smallPort(m: Materials, w: number, h: number, r: number) {
  const port = new THREE.Group();
  const opening = { x: 0, y: 0, w: w - 0.08, h: h - 0.08, r: r - 0.03 };
  port.add(plate({ x: 0, y: 0, w, h, r }, 0.7, [m.metal, m.sleeve], [opening]));
  const back = box(w - 0.05, h - 0.05, 0.05, m.dark);
  back.position.z = -0.5;
  const tongue = box(w * 0.66, 0.07, 0.4, m.dark);
  tongue.position.z = -0.28;
  port.add(back, tongue);
  return port;
}

function buildCase(m: Materials) {
  const shell = new THREE.Group();
  const { w, d, wall, corner } = CASE;
  const wallHeight = WALL.top - WALL.bottom;
  const wallY = (WALL.top + WALL.bottom) / 2;

  // One group per side, in local coordinates: x runs along the wall, +z points outwards.
  const side = (
    length: number,
    distance: number,
    angle: number,
    holes: Rect[],
  ) => {
    const face = new THREE.Group();
    face.rotation.y = angle;
    face.position.set(
      Math.sin(angle) * distance,
      0,
      Math.cos(angle) * distance,
    );
    const rect = { x: 0, y: wallY, w: length, h: wallHeight, r: 0.001 };
    face.add(plate(rect, wall, m.shell, holes));
    shell.add(face);
    return face;
  };
  const place = (
    face: THREE.Group,
    part: THREE.Object3D,
    x: number,
    y: number,
    z: number,
  ) => {
    part.position.set(x, y, z);
    face.add(part);
  };

  // Port positions follow the Pi 5 board: USB 2, USB 3 and Ethernet on the short end...
  const usbY = BOARD_TOP + 0.78;
  const ethY = BOARD_TOP + 0.67;
  const end = side(d - corner * 2, w / 2, Math.PI / 2, [
    { x: 1.9, y: usbY, w: 1.42, h: 1.66, r: 0.08 },
    { x: 0.11, y: usbY, w: 1.42, h: 1.66, r: 0.08 },
    { x: -1.78, y: ethY, w: 1.7, h: 1.44, r: 0.08 },
  ]);
  place(end, usbA(m, m.dark), 1.9, usbY, -0.06);
  place(end, usbA(m, m.usb3), 0.11, usbY, -0.06);
  place(end, ethernet(m), -1.78, ethY, -0.06);

  // ...USB-C power and two micro-HDMI on the long side...
  const portY = BOARD_TOP + 0.17;
  const front = side(w - corner * 2, d / 2, 0, [
    { x: -3.13, y: portY, w: 1.15, h: 0.56, r: 0.27 },
    { x: -1.67, y: portY, w: 0.95, h: 0.52, r: 0.12 },
    { x: -0.33, y: portY, w: 0.95, h: 0.52, r: 0.12 },
    // Ventilation, clear of the ports.
    ...Array.from({ length: 7 }, (_, i) => ({
      x: 1.5 + i * 0.36,
      y: 0.1,
      w: 0.14,
      h: 1.2,
      r: 0.069,
    })),
  ]);
  place(front, smallPort(m, 0.9, 0.33, 0.16), -3.13, portY, -0.14);
  place(front, smallPort(m, 0.7, 0.32, 0.08), -1.67, portY, -0.14);
  place(front, smallPort(m, 0.7, 0.32, 0.08), -0.33, portY, -0.14);

  // ...and power button, status LED and microSD on the other short end.
  const sdY = BOARD_TOP - 0.23;
  const buttonY = BOARD_TOP + 0.2;
  const start = side(d - corner * 2, w / 2, -Math.PI / 2, [
    { x: 0, y: sdY, w: 1.4, h: 0.2, r: 0.05 },
    { x: 1.2, y: buttonY, w: 0.5, h: 0.3, r: 0.14 },
    { x: 1.75, y: buttonY, w: 0.16, h: 0.16, r: 0.079 },
  ]);
  place(start, box(1.1, 0.08, 1.5, m.dark), 0, sdY, -0.7);
  const button = plate(
    { x: 0, y: 0, w: 0.42, h: 0.22, r: 0.08 },
    0.3,
    m.aluminium,
    [],
    0.025,
  );
  place(start, button, 1.2, buttonY, 0.03);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), m.led);
  place(start, led, 1.75, buttonY, -0.04);

  // GPIO side: a row of ventilation slots.
  side(
    w - corner * 2,
    d / 2,
    Math.PI,
    Array.from({ length: 17 }, (_, i) => ({
      x: -2.88 + i * 0.36,
      y: 0.1,
      w: 0.14,
      h: 1.2,
      r: 0.069,
    })),
  );

  // Rounded corners joining the four sides, plus a lid screw and a rubber foot at each.
  [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ].forEach(([sx, sz], i) => {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(
        corner,
        corner,
        wallHeight,
        16,
        1,
        false,
        (i * Math.PI) / 2,
        Math.PI / 2,
      ),
      m.shell,
    );
    post.position.set(sx * (w / 2 - corner), wallY, sz * (d / 2 - corner));

    const screw = new THREE.Group();
    const seat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 0.01, 24),
      m.dark,
    );
    const head = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.165, 0.05, 24),
      m.aluminium,
    );
    head.position.y = 0.02;
    const socket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 0.01, 6),
      m.dark,
    );
    socket.position.y = 0.046;
    screw.add(seat, head, socket);
    screw.position.set(
      sx * (w / 2 - 0.55),
      CASE.h / 2 + 0.002,
      sz * (d / 2 - 0.55),
    );

    const foot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.36, 0.12, 24),
      m.dark,
    );
    foot.position.set(
      sx * (w / 2 - 0.9),
      -CASE.h / 2 + 0.06,
      sz * (d / 2 - 0.9),
    );
    shell.add(post, screw, foot);
  });

  // Lid (with the fan opening) and base; the gap below the lid reads as the case seam.
  const outline = { x: 0, y: 0, w, h: d, r: corner };
  const fanHole = new THREE.Path().absarc(
    FAN.x,
    0,
    FAN.r + 0.12,
    0,
    Math.PI * 2,
  );
  const lid = plate(outline, 0.35, m.shell, [fanHole], 0.12);
  lid.rotation.x = -Math.PI / 2;
  lid.position.y = CASE.h / 2;
  const base = plate(outline, 0.12, m.shell, [], 0.04);
  base.rotation.x = -Math.PI / 2;
  base.position.y = WALL.bottom + 0.02;
  // Slightly inset liner so the seam is dark instead of see-through.
  const liner = plate(
    { ...outline, w: w - 0.12, h: d - 0.12, r: corner - 0.06 },
    0.08,
    m.dark,
    [fanHole.clone()],
  );
  liner.rotation.x = -Math.PI / 2;
  liner.position.y = WALL.top + 0.05;
  shell.add(lid, base, liner);

  return shell;
}

/** What shows through the fan and the vents: the board and the finned heatsink. */
function buildBoard(m: Materials) {
  const board = new THREE.Group();
  const pcb = box(8.5, 0.14, 5.6, m.pcb);
  pcb.position.y = BOARD_TOP - 0.07;
  const gpio = box(5.1, 0.85, 0.5, m.dark);
  gpio.position.set(-1, BOARD_TOP + 0.42, -2.45);
  const sink = box(4.4, 0.2, 4, m.aluminium);
  sink.position.set(FAN.x, BOARD_TOP + 0.35, 0);
  board.add(pcb, gpio, sink);
  for (let i = 0; i < 15; i++) {
    const fin = box(0.07, 0.9, 4, m.aluminium);
    fin.position.set(FAN.x - 2.1 + i * 0.3, BOARD_TOP + 0.85, 0);
    board.add(fin);
  }
  return board;
}

/** Swept, pitched fan blade: a grid bent around the hub. */
function bladeGeometry() {
  const geometry = new THREE.PlaneGeometry(1, 1, 10, 8);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) + 0.5; // hub → tip
    const v = pos.getY(i); // trailing → leading edge
    const radius = 0.65 + u * 1.17;
    const angle = v * (0.62 + u * 0.1) + u * u * 0.55;
    pos.setXYZ(
      i,
      Math.cos(angle) * radius,
      v * (0.42 - u * 0.12) + v * v * 0.1,
      Math.sin(angle) * radius,
    );
  }
  geometry.computeVertexNormals();
  return geometry;
}

function buildFan(m: Materials) {
  const fan = new THREE.Group();
  fan.position.set(FAN.x, FAN.y, 0);

  const duct = new THREE.Mesh(
    new THREE.CylinderGeometry(FAN.r, FAN.r, 0.6, 64, 1, true),
    m.fan,
  );
  duct.position.y = -0.1;
  fan.add(duct);

  const rotor = new THREE.Group();
  rotor.position.y = -0.12;
  const hub = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        [0, 0.24],
        [0.58, 0.24],
        [0.66, 0.2],
        [0.7, 0.12],
        [0.7, -0.25],
      ]
        .reverse()
        .map(([x, y]) => new THREE.Vector2(x, y)),
      48,
    ),
    m.fan,
  );
  rotor.add(hub);
  const blade = bladeGeometry();
  for (let i = 0; i < 7; i++) {
    const mesh = new THREE.Mesh(blade, m.fan);
    mesh.rotation.y = (i / 7) * Math.PI * 2;
    rotor.add(mesh);
  }
  fan.add(rotor);

  // Finger guard: concentric wires on four spokes.
  const guard = new THREE.Group();
  guard.position.y = 0.22;
  for (const r of [0.5, 0.98, 1.46, 1.94]) {
    const wire = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.035, 8, 64),
      m.aluminium,
    );
    wire.rotation.x = Math.PI / 2;
    guard.add(wire);
  }
  for (let i = 0; i < 4; i++) {
    const spoke = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 1.54, 8),
      m.aluminium,
    );
    const angle = Math.PI / 4 + (i * Math.PI) / 2;
    spoke.rotation.set(0, -angle, Math.PI / 2);
    spoke.position.set(Math.cos(angle) * 1.22, -0.03, Math.sin(angle) * 1.22);
    guard.add(spoke);
  }
  fan.add(guard);

  return { fan, rotor };
}

function buildPi() {
  const m = buildMaterials();
  const { fan, rotor } = buildFan(m);
  const pi = new THREE.Group();
  pi.add(buildCase(m), buildBoard(m), fan);
  pi.traverse((obj) => {
    obj.castShadow = obj.receiveShadow = true;
  });
  return { pi, rotor, led: m.led };
}

// Soft contact shadow: a radial gradient on a plane, so the shadow map only has to cover the model.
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
  renderer.shadowMap.enabled = true;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  // Image-based lighting: gives the metal and the case edges something to reflect.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.75;
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(6, 12, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -7,
    right: 7,
    top: 7,
    bottom: -7,
    near: 5,
    far: 25,
  });
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  const { pi, rotor, led } = buildPi();
  const model = new THREE.Group();
  model.add(pi, groundShadow());
  scene.add(model);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(11.8, 8.4, 13.4);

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
      led.emissiveIntensity = 0.9 + Math.sin(now / 400) * 0.5;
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
    sun.dispose();
    environment.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
