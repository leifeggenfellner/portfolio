/**
 * Builds the highway scene from code: no models, no textures, no lights
 * beyond one hemisphere for the car. Everything that repeats down the road
 * repeats with a fixed period, so a layer scrolls by moving its group by
 * `wrap(travelled, period)` instead of touching instance matrices.
 */
import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  DataTexture,
  DoubleSide,
  EdgesGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Shape,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { laneX, wrap } from "@lib/highway";
import type { Material, Scene, Texture, Color, Object3D } from "three";

/** Theme colours, resolved from tokens.css by the component. */
export interface HighwayColors {
  floor: Color;
  grid: Color;
  haze: Color;
  road: Color;
  edge: Color;
  body: Color;
  trim: Color;
  glow: Color;
  tail: Color;
  silhouette: Color;
  /** Near-white light on the car, so its body keeps its own colour. */
  light: Color;
}

export const SPEED = 32;
const FAR = 320;
const ROAD_HALF = 5;
const GRID_CELL = 8;
const GRID_HALF_WIDTH = 160;
const DASH_PERIOD = 12;
const PALM_PERIOD = 26;
const POST_PERIOD = 39;

export interface Highway {
  group: Group;
  /** Advance to time `t` (s). The car's world x is returned for the camera. */
  update(t: number): number;
  dispose(): void;
}

export function buildHighway(scene: Scene, colors: HighwayColors, { lowDetail = false } = {}): Highway {
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const textures: Texture[] = [];
  const own = <G extends BufferGeometry>(g: G): G => (geometries.push(g), g);
  const mat = <M extends Material>(m: M): M => (materials.push(m), m);

  scene.fog = new Fog(colors.haze, 40, FAR - 30);
  const group = new Group();
  group.name = "highway";

  // ---- floor and grid ----
  const floor = new Mesh(
    own(new PlaneGeometry(GRID_HALF_WIDTH * 2, FAR + 40)),
    mat(new MeshBasicMaterial({ color: colors.floor })),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -FAR / 2 + 20;
  group.add(floor);

  const gridMaterial = mat(new LineBasicMaterial({ color: colors.grid }));
  // Lines along the road stay put; only the cross lines scroll.
  const along: number[] = [];
  for (let x = -GRID_HALF_WIDTH; x <= GRID_HALF_WIDTH; x += GRID_CELL) {
    if (Math.abs(x) < ROAD_HALF + 1) continue;
    along.push(x, 0.01, 20, x, 0.01, -FAR);
  }
  const across: number[] = [];
  for (let z = GRID_CELL; z >= -FAR; z -= GRID_CELL) {
    across.push(-GRID_HALF_WIDTH, 0.01, z, -ROAD_HALF - 1, 0.01, z, ROAD_HALF + 1, 0.01, z, GRID_HALF_WIDTH, 0.01, z);
  }
  group.add(new LineSegments(own(lineGeometry(along)), gridMaterial));
  const acrossLayer = new LineSegments(own(lineGeometry(across)), gridMaterial);
  group.add(acrossLayer);

  // ---- road ----
  const road = new Mesh(
    own(new PlaneGeometry(ROAD_HALF * 2 + 2, FAR + 40)),
    mat(new MeshBasicMaterial({ color: colors.road })),
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.02, -FAR / 2 + 20);
  group.add(road);

  const edgeMaterial = mat(new MeshBasicMaterial({ color: colors.edge }));
  const edgeGeometry = own(new PlaneGeometry(0.18, FAR + 40));
  for (const side of [-1, 1]) {
    const edge = new Mesh(edgeGeometry, edgeMaterial);
    edge.rotation.x = -Math.PI / 2;
    edge.position.set(side * ROAD_HALF, 0.03, -FAR / 2 + 20);
    group.add(edge);
  }

  const dashes = repeating(
    own(new PlaneGeometry(0.16, 3.4)),
    mat(new MeshBasicMaterial({ color: colors.edge })),
    DASH_PERIOD,
    (i, m) => {
      const lane = i % 2 === 0 ? -1.6 : 1.6;
      m.makeRotationX(-Math.PI / 2).setPosition(lane, 0.03, -Math.floor(i / 2) * DASH_PERIOD);
    },
    2,
  );
  group.add(dashes);

  // ---- roadside: palms and light posts, dark against the haze ----
  const silhouette = mat(new MeshLambertMaterial({ color: colors.silhouette }));
  const palms = repeating(
    own(palmGeometry()),
    silhouette,
    PALM_PERIOD,
    (i, m) => {
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2);
      m.makeRotationY(row * 1.7 + side).setPosition(side * (ROAD_HALF + 4 + (row % 3)), 0, -row * PALM_PERIOD);
    },
    2,
    lowDetail ? 0.5 : 1,
  );
  group.add(palms);

  const postLayer = new Group();
  const posts = repeating(
    own(postGeometry()),
    silhouette,
    POST_PERIOD,
    (i, m) => {
      const side = i % 2 === 0 ? -1 : 1;
      m.makeRotationY(side > 0 ? Math.PI : 0).setPosition(
        side * (ROAD_HALF + 1.4),
        0,
        -Math.floor(i / 2) * POST_PERIOD - 13,
      );
    },
    2,
  );
  const lamps = repeating(
    own(new BoxGeometry(0.9, 0.12, 0.4)),
    mat(new MeshBasicMaterial({ color: colors.glow })),
    POST_PERIOD,
    (i, m) => {
      const side = i % 2 === 0 ? -1 : 1;
      m.makeTranslation(side * (ROAD_HALF + 1.4 - 1.6), 7.9, -Math.floor(i / 2) * POST_PERIOD - 13);
    },
    2,
  );
  postLayer.add(posts, lamps);
  group.add(postLayer);

  // ---- the car ----
  const glowMask = glowTexture();
  textures.push(glowMask);
  const car = buildCar(colors, own, mat, glowMask);
  group.add(car.root);
  group.add(new HemisphereLight(colors.light, colors.floor, 2.2));

  scene.add(group);

  return {
    group,
    update(t) {
      const travelled = t * SPEED;
      acrossLayer.position.z = wrap(travelled, GRID_CELL);
      dashes.position.z = wrap(travelled, DASH_PERIOD);
      palms.position.z = wrap(travelled, PALM_PERIOD);
      postLayer.position.z = wrap(travelled, POST_PERIOD);

      const x = laneX(t);
      // Lean into a lane change: the car yaws toward where it's heading.
      const ahead = laneX(t + 0.35);
      car.root.position.x = x;
      car.root.rotation.y = Math.PI / 2 + (x - ahead) * 0.08;
      car.root.position.y = Math.sin(t * 9) * 0.012;
      for (const wheel of car.wheels) wheel.rotation.z = -travelled / 0.36;
      car.glow.material.opacity = 0.85 + Math.sin(t * 3) * 0.1;
      return x;
    },
    dispose() {
      scene.remove(group);
      scene.fog = null;
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
      dashes.dispose();
      palms.dispose();
      posts.dispose();
      lamps.dispose();
    },
  };
}

function lineGeometry(points: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(points, 3));
  return g;
}

/**
 * An InstancedMesh filling the road from just behind the camera to the far
 * plane, `perRow` instances per period, laid out by `place`.
 */
function repeating(
  geometry: BufferGeometry,
  material: Material,
  period: number,
  place: (i: number, matrix: Matrix4) => void,
  perRow: number,
  density = 1,
): InstancedMesh {
  const rows = Math.ceil((FAR * density) / period) + 2;
  const mesh = new InstancedMesh(geometry, material, rows * perRow);
  const m = new Matrix4();
  for (let i = 0; i < rows * perRow; i += 1) {
    place(i, m);
    // Start one period behind the camera so nothing pops in at the near edge.
    m.elements[14] = (m.elements[14] ?? 0) + period;
    mesh.setMatrixAt(i, m);
  }
  mesh.instanceMatrix.needsUpdate = true;
  // The layer moves as a whole, and its bounds would need recomputing to cull.
  mesh.frustumCulled = false;
  return mesh;
}

function palmGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const trunk = new CylinderGeometry(0.16, 0.3, 8, 6);
  trunk.translate(0, 4, 0);
  // A slight lean, as palms by a road have.
  trunk.applyMatrix4(new Matrix4().makeRotationZ(0.08));
  parts.push(trunk);
  for (let k = 0; k < 7; k += 1) {
    const frond = new BoxGeometry(3.6, 0.06, 0.55);
    frond.translate(1.8, 0, 0);
    frond.applyMatrix4(new Matrix4().makeRotationZ(-0.45 - (k % 2) * 0.2));
    frond.applyMatrix4(new Matrix4().makeRotationY((k / 7) * Math.PI * 2));
    frond.translate(0.62, 8, 0);
    parts.push(frond);
  }
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

function postGeometry(): BufferGeometry {
  const pole = new BoxGeometry(0.2, 8, 0.2);
  pole.translate(0, 4, 0);
  const arm = new BoxGeometry(1.8, 0.14, 0.14);
  arm.translate(0.8, 8, 0);
  const merged = mergeGeometries([pole, arm]);
  pole.dispose();
  arm.dispose();
  return merged;
}

/**
 * An original wedge coupe, modelled along +x and turned to face -z: a long
 * low nose, a raised tail, a short glass cabin, pop-up lamps, a spoiler and
 * a neon underglow. Built from extruded side profiles and boxes.
 */
function buildCar(
  colors: HighwayColors,
  own: <G extends BufferGeometry>(g: G) => G,
  mat: <M extends Material>(m: M) => M,
  glowMask: Texture,
): { root: Object3D; wheels: Mesh[]; glow: Mesh<PlaneGeometry, MeshBasicMaterial> } {
  const root = new Group();
  root.name = "car";

  const deck = (x: number) => 0.92 - (x + 2.2) * 0.1;
  const bodyShape = new Shape()
    .moveTo(-2.2, 0.28)
    .lineTo(2.2, 0.28)
    .lineTo(2.2, 0.46)
    .lineTo(-2.2, deck(-2.2))
    .closePath();
  const cabinShape = new Shape()
    .moveTo(-1.55, deck(-1.55))
    .lineTo(0.75, deck(0.75))
    .lineTo(-0.3, 1.08)
    .lineTo(-1.2, 1.1)
    .closePath();

  const body = own(extrude(bodyShape, 1.84));
  const cabin = own(extrude(cabinShape, 1.3));
  const bodyMaterial = mat(new MeshLambertMaterial({ color: colors.body }));
  const glassMaterial = mat(new MeshLambertMaterial({ color: colors.floor }));
  const trimMaterial = mat(new LineBasicMaterial({ color: colors.trim }));
  root.add(new Mesh(body, bodyMaterial), new Mesh(cabin, glassMaterial));
  root.add(new LineSegments(own(new EdgesGeometry(body, 20)), trimMaterial));
  root.add(new LineSegments(own(new EdgesGeometry(cabin, 20)), trimMaterial));

  const spoiler = new Mesh(own(new BoxGeometry(0.42, 0.06, 1.9)), bodyMaterial);
  spoiler.position.set(-2.05, 1.08, 0);
  const strutGeometry = own(new BoxGeometry(0.1, 0.2, 0.08));
  for (const z of [-0.6, 0.6]) {
    const strut = new Mesh(strutGeometry, bodyMaterial);
    strut.position.set(-2.05, 0.97, z);
    root.add(strut);
  }
  root.add(spoiler);

  // The whole rear face is one tail-light bar, the brightest thing on screen.
  const tail = new Mesh(own(new BoxGeometry(0.04, 0.12, 1.7)), mat(new MeshBasicMaterial({ color: colors.tail })));
  tail.position.set(-2.215, 0.74, 0);
  root.add(tail);

  const lampGeometry = own(new BoxGeometry(0.22, 0.14, 0.42));
  const lampMaterial = mat(new MeshBasicMaterial({ color: colors.glow }));
  for (const z of [-0.6, 0.6]) {
    const lamp = new Mesh(lampGeometry, lampMaterial);
    lamp.position.set(1.65, 0.58, z);
    root.add(lamp);
  }

  const wheelGeometry = own(new CylinderGeometry(0.36, 0.36, 0.28, 12));
  wheelGeometry.rotateX(Math.PI / 2);
  const wheelMaterial = mat(new MeshLambertMaterial({ color: colors.silhouette }));
  const wheels: Mesh[] = [];
  for (const [x, z] of [
    [-1.35, -0.86],
    [-1.35, 0.86],
    [1.4, -0.86],
    [1.4, 0.86],
  ] as const) {
    const wheel = new Mesh(wheelGeometry, wheelMaterial);
    wheel.position.set(x, 0.36, z);
    wheels.push(wheel);
    root.add(wheel);
  }

  const glow = new Mesh(
    own(new PlaneGeometry(6.4, 3.6)),
    mat(
      new MeshBasicMaterial({
        color: colors.glow,
        alphaMap: glowMask,
        transparent: true,
        opacity: 0.85,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
        fog: false,
      }),
    ),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.05;
  root.add(glow);

  root.rotation.y = Math.PI / 2;
  return { root, wheels, glow };
}

/**
 * A soft round falloff for the underglow, as an alpha map (read from the
 * green channel). Built from numbers, so no colour lives here; the material
 * supplies the theme's glow.
 */
function glowTexture(): DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const r = Math.hypot(x - size / 2 + 0.5, y - size / 2 + 0.5) / (size / 2);
      const a = Math.round(255 * Math.max(0, 1 - r) ** 1.6);
      data.set([a, a, a, 255], (y * size + x) * 4);
    }
  }
  const texture = new DataTexture(data, size, size);
  texture.needsUpdate = true;
  return texture;
}

function extrude(shape: Shape, depth: number): ExtrudeGeometry {
  const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return g;
}
