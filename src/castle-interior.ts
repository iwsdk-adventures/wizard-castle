import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Material,
  Mesh,
  Object3D,
  PointLight,
  SphereGeometry,
  TorusGeometry,
} from "@iwsdk/core";

import type { CastleMaterials } from "./castle.js";

type Vec3Tuple = readonly [number, number, number];

interface TransformSpec {
  position: Vec3Tuple;
  rotation?: Vec3Tuple;
  scale?: Vec3Tuple;
}

interface BoxSpec {
  name: string;
  position: Vec3Tuple;
  size: Vec3Tuple;
  rotation?: Vec3Tuple;
}

interface InstanceOptions {
  castShadow?: boolean;
  receiveShadow?: boolean;
}

const STAIR_PITCH = Math.atan2(3.2, 8);
const STAIR_LENGTH = Math.hypot(3.2, 8);

const GREAT_HALL_WALLS: readonly BoxSpec[] = [
  box("GreatHallFrontLeft", [-3.35, 4.2, -4], [4.1, 8.4, 0.4]),
  box("GreatHallFrontRight", [3.35, 4.2, -4], [4.1, 8.4, 0.4]),
  box("GreatHallFrontLintel", [0, 5.95, -4], [2.6, 4.9, 0.4]),
  box("GreatHallRearLeft", [-3.275, 4.2, -16], [4.25, 8.4, 0.4]),
  box("GreatHallRearRight", [3.275, 4.2, -16], [4.25, 8.4, 0.4]),
  box("GreatHallRearLintel", [0, 7.1, -16], [2.3, 2.6, 0.4]),
  ...createGreatHallSideWall(-1),
  ...createGreatHallSideWall(1),
];

const WEST_WING_WALLS = createWingWalls(-1);
const EAST_WING_WALLS = createWingWalls(1);

const NORTH_GALLERY_WALLS: readonly BoxSpec[] = [
  box("NorthGalleryRearWall", [0, 3.3, -18.8], [26, 6.6, 0.4]),
  box("NorthGalleryWestEnd", [-13, 3.3, -17.4], [0.4, 6.6, 3.2]),
  box("NorthGalleryEastEnd", [13, 3.3, -17.4], [0.4, 6.6, 3.2]),
];

const VISUAL_FLOORS: readonly BoxSpec[] = [
  box("GreatHallFloor", [0, 0.07, -10], [10.4, 0.14, 11.6]),
  box("WestWingGroundFloor", [-9.2, 0.07, -6.15], [7.4, 0.14, 19]),
  box("EastWingGroundFloor", [9.2, 0.07, -6.15], [7.4, 0.14, 19]),
  box(
    "WestWingGalleryThreshold",
    [-9.2, 0.07, -15.925],
    [7.4, 0.14, 0.65],
  ),
  box(
    "EastWingGalleryThreshold",
    [9.2, 0.07, -15.925],
    [7.4, 0.14, 0.65],
  ),
  box("NorthGalleryGroundFloor", [0, 0.07, -17.4], [25.6, 0.14, 2.4]),
];

const UPPER_FLOORS: readonly BoxSpec[] = [
  box("WestWingUpperFloor", [-9.2, 3.2, -6.15], [7.4, 0.18, 19]),
  box("EastWingUpperFloor", [9.2, 3.2, -6.15], [7.4, 0.18, 19]),
  box(
    "WestWingUpperGalleryThreshold",
    [-9.2, 3.2, -15.925],
    [7.4, 0.18, 0.65],
  ),
  box(
    "EastWingUpperGalleryThreshold",
    [9.2, 3.2, -15.925],
    [7.4, 0.18, 0.65],
  ),
  box("NorthGalleryUpperFloor", [0, 3.2, -17.4], [25.6, 0.18, 2.4]),
];

const GREAT_HALL_BALCONIES: readonly BoxSpec[] = [
  box("GreatHallWestBalcony", [-4.5, 3.2, -10], [1.8, 0.18, 11]),
  box("GreatHallEastBalcony", [4.5, 3.2, -10], [1.8, 0.18, 11]),
  box("GreatHallRearBalcony", [0, 3.2, -15.1], [7.5, 0.18, 2.2]),
];

const BALCONY_RAILS: readonly BoxSpec[] = [
  box("GreatHallWestBalconyRail", [-3.58, 3.76, -9.35], [0.14, 1.12, 9.7]),
  box("GreatHallEastBalconyRail", [3.58, 3.76, -9.35], [0.14, 1.12, 9.7]),
  box("GreatHallRearRailLeft", [-2.65, 3.76, -14.16], [2.05, 1.12, 0.14]),
  box("GreatHallRearRailRight", [2.65, 3.76, -14.16], [2.05, 1.12, 0.14]),
];

const STAIR_RAIL_COLLIDERS: readonly BoxSpec[] = [
  box(
    "GrandStairWestRail",
    [-1.48, 2.54, -10],
    [0.14, 1.05, STAIR_LENGTH],
    [STAIR_PITCH, 0, 0],
  ),
  box(
    "GrandStairEastRail",
    [1.48, 2.54, -10],
    [0.14, 1.05, STAIR_LENGTH],
    [STAIR_PITCH, 0, 0],
  ),
];

const GRAND_STAIR_RAMP = box(
  "GrandStairRamp",
  [0, 1.6, -10],
  [2.8, 0.2, STAIR_LENGTH],
  [STAIR_PITCH, 0, 0],
);

const COLLISION_FLOORS: readonly BoxSpec[] = [
  box("CastleGroundFloorCollider", [0, 0.06, -7.65], [26, 0.12, 22.3]),
  ...UPPER_FLOORS,
  ...GREAT_HALL_BALCONIES,
];

const COLLISION_BOXES: readonly BoxSpec[] = [
  ...GREAT_HALL_WALLS,
  ...WEST_WING_WALLS,
  ...EAST_WING_WALLS,
  ...NORTH_GALLERY_WALLS,
  ...COLLISION_FLOORS,
  GRAND_STAIR_RAMP,
  ...BALCONY_RAILS,
  ...STAIR_RAIL_COLLIDERS,
];

const COLLISION_BOX_GEOMETRY = new BoxGeometry();

export const INTERIOR_COLLISION_PROXY_COUNT = COLLISION_BOXES.length;

export function createCastleInterior(materials: CastleMaterials): Group {
  const root = new Group();
  root.name = "CastleInterior";

  root.add(
    createGreatHall(materials),
    createWing("WestWingInterior", -1, WEST_WING_WALLS, materials),
    createWing("EastWingInterior", 1, EAST_WING_WALLS, materials),
    createNorthGallery(materials),
  );

  return root;
}

export function addCastleInteriorColliders(
  root: Group,
  material: Material,
): void {
  for (const spec of COLLISION_BOXES) {
    const collider = new Mesh(COLLISION_BOX_GEOMETRY, material);
    collider.name = `${spec.name}Collider`;
    collider.position.set(...spec.position);
    collider.rotation.set(...(spec.rotation ?? [0, 0, 0]));
    collider.scale.set(...spec.size);
    root.add(collider);
  }
}

function createGreatHall(materials: CastleMaterials): Group {
  const hall = new Group();
  hall.name = "GreatHallInterior";

  const hallFloor = VISUAL_FLOORS.filter((floor) =>
    floor.name.startsWith("GreatHall"),
  );
  const columns: TransformSpec[] = [];
  for (const x of [-4.75, 4.75]) {
    for (const z of [-14.6, -11.6, -8.6, -5.6]) {
      columns.push({ position: [x, 3.05, z], scale: [0.24, 6.1, 0.24] });
    }
  }

  const ceilingBeams: TransformSpec[] = [];
  for (const z of [-14.5, -12.2, -9.9, -7.6, -5.3]) {
    ceilingBeams.push({ position: [0, 7.45, z], scale: [10.2, 0.22, 0.22] });
  }

  const tableTops: TransformSpec[] = [];
  const benches: TransformSpec[] = [];
  for (const x of [-4.4, 4.4]) {
    for (const z of [-11.8, -8.4]) {
      tableTops.push({ position: [x, 0.72, z], scale: [1.2, 0.14, 0.82] });
      benches.push(
        { position: [x - 0.45, 0.38, z], scale: [0.22, 0.42, 0.82] },
        { position: [x + 0.45, 0.38, z], scale: [0.22, 0.42, 0.82] },
      );
    }
  }

  const stairSteps: TransformSpec[] = [];
  for (let index = 0; index < 20; index += 1) {
    const top = 0.24 + index * 0.16;
    stairSteps.push({
      position: [0, top - 0.17, -6.2 - index * 0.4],
      scale: [2.8, 0.34, 0.42],
    });
  }

  const stairPosts: TransformSpec[] = [];
  for (const x of [-1.48, 1.48]) {
    for (let index = 0; index <= 8; index += 1) {
      stairPosts.push({
        position: [x, 1.05 + index * 0.4, -6 - index],
        scale: [0.1, 1.1, 0.1],
      });
    }
  }

  const chandelierRings: TransformSpec[] = [
    { position: [0, 6.25, -7.8], scale: [0.8, 0.8, 0.8] },
    { position: [0, 6.25, -12.2], scale: [0.8, 0.8, 0.8] },
  ];
  const chandelierGlows: TransformSpec[] = [];
  for (const z of [-7.8, -12.2]) {
    for (let index = 0; index < 6; index += 1) {
      const angle = (index / 6) * Math.PI * 2;
      chandelierGlows.push({
        position: [Math.cos(angle) * 0.72, 6.25, z + Math.sin(angle) * 0.72],
        scale: [0.11, 0.16, 0.11],
      });
    }
  }

  const banners: TransformSpec[] = [];
  for (const x of [-5.17, 5.17]) {
    for (const z of [-12.6, -9.9, -7.2]) {
      banners.push({ position: [x, 5.5, z], scale: [0.08, 1.55, 0.72] });
    }
  }

  hall.add(
    createBoxInstances("GreatHallShell", materials.stone, GREAT_HALL_WALLS, {
      castShadow: true,
    }),
    createBoxInstances("GreatHallFloor", materials.cobble, hallFloor),
    createBoxInstances(
      "GreatHallBalconies",
      materials.cobble,
      GREAT_HALL_BALCONIES,
    ),
    createBoxInstances("GreatHallBalconyRails", materials.metal, BALCONY_RAILS),
    createInstances(
      "GreatHallColumns",
      withSecondUvSet(new CylinderGeometry(1, 1, 1, 8)),
      materials.stone,
      columns,
      { castShadow: true },
    ),
    createInstances(
      "GreatHallCeilingBeams",
      withSecondUvSet(new BoxGeometry()),
      materials.wood,
      ceilingBeams,
    ),
    createInstances(
      "GreatHallTables",
      withSecondUvSet(new BoxGeometry()),
      materials.wood,
      [...tableTops, ...benches],
    ),
    createInstances(
      "GrandStairSteps",
      withSecondUvSet(new BoxGeometry()),
      materials.cobble,
      stairSteps,
    ),
    createBoxInstances(
      "GrandStairRails",
      materials.metal,
      STAIR_RAIL_COLLIDERS,
    ),
    createInstances(
      "GrandStairPosts",
      new BoxGeometry(),
      materials.metal,
      stairPosts,
    ),
    createInstances(
      "GreatHallChandeliers",
      new TorusGeometry(1, 0.08, 6, 16),
      materials.metal,
      chandelierRings,
    ),
    createInstances(
      "GreatHallChandelierGlow",
      new SphereGeometry(1, 6, 4),
      materials.window,
      chandelierGlows,
    ),
    createInstances(
      "GreatHallBanners",
      new BoxGeometry(),
      materials.roof,
      banners,
    ),
    createInteriorLight("GreatHallFrontLight", [0, 5.2, -7.8], 30, 10),
    createInteriorLight("GreatHallRearLight", [0, 5.2, -12.2], 30, 10),
  );

  return hall;
}

function createWing(
  name: string,
  side: -1 | 1,
  walls: readonly BoxSpec[],
  materials: CastleMaterials,
): Group {
  const wing = new Group();
  wing.name = name;

  const floorPrefix = side < 0 ? "WestWing" : "EastWing";
  const floors = VISUAL_FLOORS.filter((floor) => floor.name.startsWith(floorPrefix));
  const upperFloors = UPPER_FLOORS.filter((floor) =>
    floor.name.startsWith(floorPrefix),
  );
  const roomCenterX = side * 10.45;
  const outerWallX = side * 12.55;

  const shelves: TransformSpec[] = [];
  const desks: TransformSpec[] = [];
  const stools: TransformSpec[] = [];
  for (const y of [1.15, 4.35]) {
    for (const z of [-13.25, -7.5, -0.4, 2.25]) {
      shelves.push({
        position: [outerWallX, y, z],
        scale: [0.38, 1.8, 1.85],
      });
    }
  }
  for (const y of [0.72, 3.92]) {
    for (const z of [-13.2, -7.5, -1.1]) {
      desks.push({ position: [roomCenterX, y, z], scale: [2.5, 0.14, 0.82] });
      stools.push({
        position: [roomCenterX - side * 0.95, y - 0.34, z],
        scale: [0.32, 0.42, 0.52],
      });
    }
  }

  const corridorRibs: TransformSpec[] = [];
  for (const y of [2.75, 5.95]) {
    for (const z of [-13.6, -10.5, -7.4, -4.3, -1.2, 1.9]) {
      corridorRibs.push({
        position: [side * 6.65, y, z],
        scale: [2.1, 0.16, 0.22],
      });
    }
  }

  const sconces: TransformSpec[] = [];
  for (const y of [2.25, 5.35]) {
    for (const z of [-12.8, -8.1, -3.4, 1.3]) {
      sconces.push({
        position: [side * 7.78, y, z],
        scale: [0.13, 0.22, 0.13],
      });
    }
  }

  wing.add(
    createBoxInstances(`${name}Shell`, materials.stone, walls, {
      castShadow: true,
    }),
    createBoxInstances(`${name}GroundFloor`, materials.cobble, floors),
    createBoxInstances(`${name}UpperFloor`, materials.wood, upperFloors),
    createInstances(
      `${name}Shelves`,
      withSecondUvSet(new BoxGeometry()),
      materials.wood,
      shelves,
    ),
    createInstances(
      `${name}Desks`,
      withSecondUvSet(new BoxGeometry()),
      materials.wood,
      [...desks, ...stools],
    ),
    createInstances(
      `${name}CorridorRibs`,
      withSecondUvSet(new BoxGeometry()),
      materials.stone,
      corridorRibs,
    ),
    createInstances(
      `${name}Sconces`,
      new SphereGeometry(1, 6, 4),
      materials.window,
      sconces,
    ),
    createInteriorLight(
      `${name}WarmLight`,
      [side * 9.2, 2.8, -6.15],
      26,
      11,
    ),
  );

  return wing;
}

function createNorthGallery(materials: CastleMaterials): Group {
  const gallery = new Group();
  gallery.name = "NorthGalleryInterior";

  const floors = VISUAL_FLOORS.filter((floor) =>
    floor.name.startsWith("NorthGallery"),
  );
  const upperFloors = UPPER_FLOORS.filter((floor) =>
    floor.name.startsWith("NorthGallery"),
  );
  const columns: TransformSpec[] = [];
  const benches: TransformSpec[] = [];
  const glows: TransformSpec[] = [];
  for (const x of [-10.5, -7, -3.5, 3.5, 7, 10.5]) {
    columns.push({ position: [x, 3.15, -18.45], scale: [0.2, 6.3, 0.2] });
    benches.push({ position: [x, 0.46, -17.75], scale: [2.3, 0.22, 0.58] });
    glows.push({ position: [x, 2.55, -18.52], scale: [0.14, 0.24, 0.14] });
  }

  gallery.add(
    createBoxInstances(
      "NorthGalleryShell",
      materials.stone,
      NORTH_GALLERY_WALLS,
      { castShadow: true },
    ),
    createBoxInstances("NorthGalleryGroundFloor", materials.cobble, floors),
    createBoxInstances("NorthGalleryUpperFloor", materials.wood, upperFloors),
    createInstances(
      "NorthGalleryColumns",
      withSecondUvSet(new CylinderGeometry(1, 1, 1, 8)),
      materials.stone,
      columns,
    ),
    createInstances(
      "NorthGalleryBenches",
      withSecondUvSet(new BoxGeometry()),
      materials.wood,
      benches,
    ),
    createInstances(
      "NorthGallerySconces",
      new SphereGeometry(1, 6, 4),
      materials.window,
      glows,
    ),
    createInteriorLight("NorthGalleryWarmLight", [0, 2.8, -17.4], 28, 14),
  );

  return gallery;
}

function createGreatHallSideWall(side: -1 | 1): BoxSpec[] {
  const label = side < 0 ? "West" : "East";
  const x = side * 5.4;
  return [
    box(`GreatHall${label}Front`, [x, 4.2, -5], [0.4, 8.4, 1.7]),
    box(`GreatHall${label}Middle`, [x, 4.2, -10.15], [0.4, 8.4, 4]),
    box(`GreatHall${label}Rear`, [x, 4.2, -15], [0.4, 8.4, 1.7]),
    box(`GreatHall${label}FrontLintel`, [x, 7.1, -7], [0.4, 2.6, 2.3]),
    box(`GreatHall${label}RearLintel`, [x, 7.1, -13.15], [0.4, 2.6, 2]),
  ];
}

function createWingWalls(side: -1 | 1): readonly BoxSpec[] {
  const label = side < 0 ? "West" : "East";
  const outerX = side * 13;
  const dividerX = side * 8;
  const roomCenterX = side * 10.4;
  const corridorX = side * 6.6;
  const partitionPieces = createRoomPartitions(side, label);

  return [
    box(`${label}WingOuterWall`, [outerX, 3.3, -6.15], [0.4, 6.6, 19.3]),
    box(`${label}WingFrontRooms`, [roomCenterX, 3.3, 3.5], [5.2, 6.6, 0.4]),
    box(`${label}WingFrontLintel`, [corridorX, 6.1, 3.5], [2.4, 1, 0.4]),
    box(`${label}WingRearRooms`, [roomCenterX, 3.3, -15.8], [5.2, 6.6, 0.4]),
    box(`${label}WingRearLintel`, [corridorX, 6.1, -15.8], [2.4, 1, 0.4]),
    box(`${label}WingDividerRear`, [dividerX, 3.3, -14.9], [0.4, 6.6, 1.8]),
    box(`${label}WingDividerNorth`, [dividerX, 3.3, -10.3], [0.4, 6.6, 4.2]),
    box(`${label}WingDividerMiddle`, [dividerX, 3.3, -3.7], [0.4, 6.6, 5.8]),
    box(`${label}WingDividerFront`, [dividerX, 3.3, 2.15], [0.4, 6.6, 2.7]),
    box(`${label}WingDividerRearLintel`, [dividerX, 6.1, -13.2], [0.4, 1, 1.6]),
    box(`${label}WingDividerMiddleLintel`, [dividerX, 6.1, -7.4], [0.4, 1, 1.6]),
    box(`${label}WingDividerFrontLintel`, [dividerX, 6.1, 0], [0.4, 1, 1.6]),
    ...partitionPieces,
  ];
}

function createRoomPartitions(side: -1 | 1, label: string): BoxSpec[] {
  const pieces: BoxSpec[] = [];
  const innerCenter = side < 0 ? -8.85 : 8.85;
  const outerCenter = side < 0 ? -12.15 : 12.15;
  for (const z of [-10.9, -4.1]) {
    pieces.push(
      box(`${label}WingPartitionInner${z}`, [innerCenter, 3.3, z], [1.7, 6.6, 0.4]),
      box(`${label}WingPartitionOuter${z}`, [outerCenter, 3.3, z], [1.7, 6.6, 0.4]),
      box(`${label}WingPartitionLintel${z}`, [side * 10.5, 6.1, z], [1.6, 1, 0.4]),
    );
  }
  return pieces;
}

function box(
  name: string,
  position: Vec3Tuple,
  size: Vec3Tuple,
  rotation?: Vec3Tuple,
): BoxSpec {
  return { name, position, size, rotation };
}

function createInteriorLight(
  name: string,
  position: Vec3Tuple,
  intensity: number,
  distance: number,
): PointLight {
  const light = new PointLight(0xffbd72, intensity, distance, 2);
  light.name = name;
  light.position.set(...position);
  light.castShadow = false;
  return light;
}

function createBoxInstances(
  name: string,
  material: Material,
  boxes: readonly BoxSpec[],
  options?: InstanceOptions,
): InstancedMesh {
  const transforms = boxes.map<TransformSpec>((spec) => ({
    position: spec.position,
    rotation: spec.rotation,
    scale: spec.size,
  }));
  return createInstances(
    name,
    withSecondUvSet(new BoxGeometry()),
    material,
    transforms,
    options,
  );
}

function createInstances(
  name: string,
  geometry: BufferGeometry,
  material: Material,
  transforms: readonly TransformSpec[],
  options: InstanceOptions = {},
): InstancedMesh {
  const instances = new InstancedMesh(geometry, material, transforms.length);
  instances.name = name;
  instances.castShadow = options.castShadow ?? false;
  instances.receiveShadow = options.receiveShadow ?? true;

  const transform = new Object3D();
  transforms.forEach((spec, index) => {
    transform.position.set(...spec.position);
    transform.rotation.set(...(spec.rotation ?? [0, 0, 0]));
    transform.scale.set(...(spec.scale ?? [1, 1, 1]));
    transform.updateMatrix();
    instances.setMatrixAt(index, transform.matrix);
  });

  instances.instanceMatrix.needsUpdate = true;
  instances.computeBoundingBox();
  instances.computeBoundingSphere();
  return instances;
}

function withSecondUvSet<T extends BufferGeometry>(geometry: T): T {
  const uv = geometry.getAttribute("uv");
  if (uv !== undefined) {
    geometry.setAttribute("uv1", uv);
  }
  return geometry;
}
