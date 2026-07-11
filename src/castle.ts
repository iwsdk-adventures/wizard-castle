import {
  AssetManager,
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  InstancedMesh,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  RepeatWrapping,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  SRGBColorSpace,
  Texture,
  TorusGeometry,
  Vector3,
} from "@iwsdk/core";

import {
  addCastleInteriorColliders,
  createCastleInterior,
} from "./castle-interior.js";

export interface CastleMaterials {
  stone: MeshStandardMaterial;
  roof: MeshStandardMaterial;
  wood: MeshStandardMaterial;
  cobble: MeshStandardMaterial;
  grass: MeshStandardMaterial;
  cliff: MeshStandardMaterial;
  water: MeshStandardMaterial;
  window: MeshStandardMaterial;
  metal: MeshStandardMaterial;
  moon: MeshBasicMaterial;
}

interface TransformSpec {
  position: readonly [number, number, number];
  rotation?: readonly [number, number, number];
  scale?: readonly [number, number, number];
}

interface InstanceOptions {
  castShadow?: boolean;
  receiveShadow?: boolean;
}

interface TowerSpec {
  x: number;
  z: number;
  radius: number;
  height: number;
  roofHeight: number;
  roof: boolean;
  battlements: number;
}

const TOWERS: readonly TowerSpec[] = [
  {
    x: -6.2,
    z: 7.6,
    radius: 2,
    height: 10,
    roofHeight: 3.4,
    roof: true,
    battlements: 10,
  },
  {
    x: 6.2,
    z: 7.6,
    radius: 2,
    height: 11,
    roofHeight: 3.6,
    roof: true,
    battlements: 10,
  },
  {
    x: -13.1,
    z: 2.5,
    radius: 2.2,
    height: 10,
    roofHeight: 3.8,
    roof: true,
    battlements: 11,
  },
  {
    x: 13.1,
    z: 2.5,
    radius: 2.1,
    height: 11,
    roofHeight: 4,
    roof: true,
    battlements: 11,
  },
  {
    x: -13.2,
    z: -16.5,
    radius: 2.4,
    height: 13,
    roofHeight: 4.4,
    roof: true,
    battlements: 12,
  },
  {
    x: 13.2,
    z: -16.5,
    radius: 2.2,
    height: 15,
    roofHeight: 4.8,
    roof: true,
    battlements: 12,
  },
  {
    x: 0,
    z: -19.2,
    radius: 2,
    height: 18,
    roofHeight: 5.2,
    roof: true,
    battlements: 12,
  },
];

export function createCastleMaterials(): CastleMaterials {
  const stone = new MeshStandardMaterial({
    map: prepareTexture("stoneBase", 4, 4, true),
    normalMap: prepareTexture("stoneNormal", 4, 4),
    roughnessMap: prepareTexture("stoneRoughness", 4, 4),
    aoMap: prepareTexture("stoneAO", 4, 4),
    color: 0xa7adb6,
    roughness: 0.92,
    metalness: 0.02,
  });

  const roof = new MeshStandardMaterial({
    map: prepareTexture("roofBase", 4, 5, true),
    normalMap: prepareTexture("roofNormal", 4, 5),
    roughnessMap: prepareTexture("roofRoughness", 4, 5),
    aoMap: prepareTexture("roofAO", 4, 5),
    metalnessMap: prepareTexture("roofMetallic", 4, 5),
    color: 0x6f788d,
    roughness: 0.86,
    metalness: 0.08,
  });

  const wood = new MeshStandardMaterial({
    map: prepareTexture("woodBase", 2, 4, true),
    normalMap: prepareTexture("woodNormal", 2, 4),
    roughnessMap: prepareTexture("woodRoughness", 2, 4),
    aoMap: prepareTexture("woodAO", 2, 4),
    metalnessMap: prepareTexture("woodMetallic", 2, 4),
    color: 0x6e5541,
    roughness: 0.9,
    metalness: 0.02,
  });

  const cobble = new MeshStandardMaterial({
    map: prepareTexture("cobbleBase", 5, 12, true),
    normalMap: prepareTexture("cobbleNormal", 5, 12),
    roughnessMap: prepareTexture("cobbleRoughness", 5, 12),
    color: 0x9299a1,
    roughness: 0.96,
  });

  const grass = new MeshStandardMaterial({
    map: prepareTexture("grassBase", 10, 10, true),
    normalMap: prepareTexture("grassNormal", 10, 10),
    roughnessMap: prepareTexture("grassRoughness", 10, 10),
    aoMap: prepareTexture("grassAO", 10, 10),
    color: 0x607358,
    roughness: 1,
  });

  return {
    stone,
    roof,
    wood,
    cobble,
    grass,
    cliff: new MeshStandardMaterial({
      color: 0x303844,
      roughness: 1,
      flatShading: true,
    }),
    water: new MeshStandardMaterial({
      color: 0x101b2c,
      roughness: 0.28,
      metalness: 0.22,
    }),
    window: new MeshStandardMaterial({
      color: 0x4a2510,
      emissive: 0xff8a32,
      emissiveIntensity: 3.5,
      roughness: 0.45,
    }),
    metal: new MeshStandardMaterial({
      color: 0x171b24,
      roughness: 0.55,
      metalness: 0.72,
    }),
    moon: new MeshBasicMaterial({ color: 0xd9e7ff }),
  };
}

export function createCastle(materials: CastleMaterials): {
  root: Group;
  targetPositions: readonly Vector3[];
  broomPosition: Vector3;
  monsterPaths: readonly (readonly Vector3[])[];
} {
  const root = new Group();
  root.name = "CastleEnvironment";

  addIsland(root, materials);
  addCastleBuildings(root, materials);
  root.add(createCastleInterior(materials));
  addWindows(root, materials);
  addCastleDetails(root, materials);
  addMoonlight(root, materials);

  const targetPositions: readonly Vector3[] = [
    new Vector3(-4.2, 1.5, 2.3),
    new Vector3(4.2, 1.5, 2.3),
    new Vector3(-10.4, 1.55, 0.8),
    new Vector3(10.4, 1.55, -12.8),
    new Vector3(-10.4, 1.55, -7.5),
    new Vector3(10.4, 4.75, -7.5),
  ];
  const monsterPaths: readonly (readonly Vector3[])[] = [
    [new Vector3(-3.2, 0.12, -13), new Vector3(-3.2, 0.12, -7)],
    [new Vector3(3.2, 0.12, -7), new Vector3(3.2, 0.12, -13)],
    [
      new Vector3(-11.4, 0.12, -9.2),
      new Vector3(-9.2, 0.12, -9.2),
      new Vector3(-9.2, 0.12, -5.6),
      new Vector3(-11.4, 0.12, -5.6),
    ],
    [new Vector3(-8, 0.12, -17.4), new Vector3(8, 0.12, -17.4)],
  ];

  return {
    root,
    targetPositions,
    broomPosition: new Vector3(4.25, 0.9, 3.2),
    monsterPaths,
  };
}

export function createCastleCollisionEnvironment(): Group {
  const root = new Group();
  root.name = "CastleCollisionEnvironment";

  const collisionMaterial = new MeshBasicMaterial();
  collisionMaterial.visible = false;

  const addBox = (
    name: string,
    size: readonly [number, number, number],
    position: readonly [number, number, number],
    rotation: readonly [number, number, number] = [0, 0, 0],
  ) => {
    const collider = new Mesh(new BoxGeometry(...size), collisionMaterial);
    collider.name = name;
    collider.position.set(...position);
    collider.rotation.set(...rotation);
    root.add(collider);
  };

  const ground = new Mesh(
    new CylinderGeometry(25, 25, 0.4, 28, 1),
    collisionMaterial,
  );
  ground.name = "IslandGroundCollider";
  ground.position.y = -0.2;
  root.add(ground);

  const towerGeometry = new CylinderGeometry(1, 1, 1, 12, 1);
  for (const tower of TOWERS) {
    const collider = new Mesh(towerGeometry, collisionMaterial);
    collider.name = `TowerCollider-${tower.x}-${tower.z}`;
    collider.position.set(tower.x, tower.height / 2, tower.z);
    collider.scale.set(tower.radius, tower.height, tower.radius);
    root.add(collider);
  }

  addBox("BridgeDeckCollider", [4.2, 0.22, 11.7], [0, 0.13, 14]);
  addBox("BridgeRailLeftCollider", [0.35, 1.25, 11.7], [-2.05, 0.72, 14]);
  addBox("BridgeRailRightCollider", [0.35, 1.25, 11.7], [2.05, 0.72, 14]);
  addBox("GatehouseLeftCollider", [4.3, 4.7, 1.6], [-3.9, 2.35, 7.7]);
  addBox("GatehouseRightCollider", [4.3, 4.7, 1.6], [3.9, 2.35, 7.7]);
  addBox("WestCurtainWallCollider", [0.6, 4, 5.1], [-8.5, 2, 5.9]);
  addBox("EastCurtainWallCollider", [0.6, 4, 5.1], [8.5, 2, 5.9]);

  addCastleInteriorColliders(root, collisionMaterial);
  root.visible = false;

  return root;
}

function addIsland(root: Group, materials: CastleMaterials): void {
  const water = createStaticMesh(
    "BlackLake",
    withSecondUvSet(new CircleGeometry(60, 32)),
    materials.water,
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = -4.55;
  water.castShadow = false;

  const cliffs = createStaticMesh(
    "CastleCliffs",
    withSecondUvSet(new CylinderGeometry(25, 29, 4.5, 24, 1)),
    materials.cliff,
  );
  cliffs.position.y = -2.3;
  cliffs.castShadow = false;

  const grass = createStaticMesh(
    "CastleGround",
    withSecondUvSet(new CylinderGeometry(25, 25, 0.4, 28, 1)),
    materials.grass,
  );
  grass.position.y = -0.2;
  grass.castShadow = false;

  const courtyard = createStaticMesh(
    "Courtyard",
    withSecondUvSet(new CylinderGeometry(7.4, 7.7, 0.12, 18, 1)),
    materials.cobble,
  );
  courtyard.position.set(0, 0.07, 1.25);
  courtyard.castShadow = false;

  root.add(water, cliffs, grass, courtyard);
}

function addCastleBuildings(root: Group, materials: CastleMaterials): void {
  const stoneBlocks: TransformSpec[] = [
    { position: [-3.9, 2.35, 7.7], scale: [4.3, 4.7, 1.6] },
    { position: [3.9, 2.35, 7.7], scale: [4.3, 4.7, 1.6] },
    { position: [0, 4.55, 7.7], scale: [3.5, 1.1, 1.6] },
    { position: [-8.5, 2, 5.9], scale: [0.6, 4, 5.1] },
    { position: [8.5, 2, 5.9], scale: [0.6, 4, 5.1] },
  ];

  const cobbleSections: TransformSpec[] = [
    { position: [0, 0.13, 14], scale: [4.2, 0.22, 11.7] },
    { position: [0, 0.13, 6.9], scale: [3.2, 0.16, 5.1] },
    { position: [0, 0.13, -2.2], scale: [3.4, 0.16, 3.6] },
    { position: [0, 0.22, -3.75], scale: [4.4, 0.18, 0.9] },
    { position: [0, 0.38, -4.25], scale: [3.7, 0.18, 0.8] },
  ];

  const bridgeRails: TransformSpec[] = [
    { position: [-2.05, 0.72, 14], scale: [0.35, 1.25, 11.7] },
    { position: [2.05, 0.72, 14], scale: [0.35, 1.25, 11.7] },
  ];

  const towerBodies = TOWERS.map<TransformSpec>((tower) => ({
    position: [tower.x, tower.height / 2, tower.z],
    scale: [tower.radius, tower.height, tower.radius],
  }));

  const towerRoofs = TOWERS.filter((tower) => tower.roof).map<TransformSpec>(
    (tower) => ({
      position: [
        tower.x,
        tower.height + 0.4 + tower.roofHeight / 2,
        tower.z,
      ],
      scale: [
        tower.radius * 1.3,
        tower.roofHeight,
        tower.radius * 1.3,
      ],
    }),
  );

  const gabledRoofs: TransformSpec[] = [
    {
      position: [0, 9.7, -10],
      rotation: [-Math.PI / 2, 0, 0],
      scale: [6, 12.5, 3.2],
    },
    {
      position: [-9.2, 7.7, -6.15],
      rotation: [-Math.PI / 2, 0, 0],
      scale: [4.2, 19.8, 2.2],
    },
    {
      position: [9.2, 7.7, -6.15],
      rotation: [-Math.PI / 2, 0, 0],
      scale: [4.2, 19.8, 2.2],
    },
    {
      position: [0, 7.7, -17.4],
      rotation: [-Math.PI / 2, 0, 0],
      scale: [13.6, 3.2, 2.2],
    },
  ];

  const battlements: TransformSpec[] = [];
  for (const tower of TOWERS) {
    addTowerBattlements(tower, battlements);
  }
  addLineBattlements(battlements, -12.8, 12.8, -18.95, 6.9, 1.25, 0);
  addLineBattlements(battlements, -18.5, 3.2, -13.15, 6.9, 1.25, 1);
  addLineBattlements(battlements, -18.5, 3.2, 13.15, 6.9, 1.25, 1);
  addLineBattlements(battlements, 3.4, 8, -8.55, 4.35, 1.1, 1);
  addLineBattlements(battlements, 3.4, 8, 8.55, 4.35, 1.1, 1);

  root.add(
    createInstances(
      "CastleWalls",
      withSecondUvSet(new BoxGeometry()),
      materials.stone,
      stoneBlocks,
    ),
    createInstances(
      "CobbledPaths",
      withSecondUvSet(new BoxGeometry()),
      materials.cobble,
      cobbleSections,
      { castShadow: false },
    ),
    createInstances(
      "BridgeParapets",
      withSecondUvSet(new BoxGeometry()),
      materials.stone,
      bridgeRails,
      { castShadow: false },
    ),
    createInstances(
      "CastleTowers",
      withSecondUvSet(new CylinderGeometry(1, 1, 1, 12, 1)),
      materials.stone,
      towerBodies,
    ),
    createInstances(
      "ConicalRoofs",
      withSecondUvSet(new ConeGeometry(1, 1, 12, 1)),
      materials.roof,
      towerRoofs,
    ),
    createInstances(
      "GabledRoofs",
      withSecondUvSet(new CylinderGeometry(1, 1, 1, 3, 1)),
      materials.roof,
      gabledRoofs,
    ),
    createInstances(
      "CastleBattlements",
      withSecondUvSet(new BoxGeometry()),
      materials.stone,
      battlements,
      { castShadow: false },
    ),
  );

  addGate(root, materials);
}

function addWindows(root: Group, materials: CastleMaterials): void {
  const hallWindowX = [-4.2, -2.4, 2.4, 4.2] as const;
  const windows: TransformSpec[] = [
    ...hallWindowX.map<TransformSpec>((x) => ({ position: [x, 2.35, -3.79] })),
    ...hallWindowX.map<TransformSpec>((x) => ({ position: [x, 5.35, -3.79] })),
    ...hallWindowX.map<TransformSpec>((x) => ({
      position: [x, 2.35, -16.21],
      rotation: [0, Math.PI, 0],
    })),
    ...hallWindowX.map<TransformSpec>((x) => ({
      position: [x, 5.35, -16.21],
      rotation: [0, Math.PI, 0],
    })),
    ...sideWindows(-13.21, [-13.2, -8.1, -2.5, 2], [2.2, 5.15], -Math.PI / 2),
    ...sideWindows(13.21, [-13.2, -8.1, -2.5, 2], [2.2, 5.15], Math.PI / 2),
    ...frontWindows(-10.5, 10.5, 8, 2.25, -19.01, Math.PI),
    ...frontWindows(-10.5, 10.5, 8, 5.1, -19.01, Math.PI),
    ...frontWindows(-5.2, -2.7, 3, 2.45, 8.52),
    ...frontWindows(2.7, 5.2, 3, 2.45, 8.52),
  ];

  for (const tower of TOWERS) {
    addTowerWindows(tower, windows);
  }

  root.add(
    createInstances(
      "WarmCastleWindows",
      new ShapeGeometry(createArchShape(0.72, 1.35)),
      materials.window,
      windows,
      { castShadow: false, receiveShadow: false },
    ),
  );
}

function addCastleDetails(root: Group, materials: CastleMaterials): void {
  const well = createStaticMesh(
    "CourtyardWell",
    withSecondUvSet(new TorusGeometry(1, 0.24, 6, 14)),
    materials.stone,
  );
  well.rotation.x = Math.PI / 2;
  well.position.set(-3.8, 0.55, 1.1);

  const lampPosts: TransformSpec[] = [
    { position: [-2.8, 1.25, 11.5], scale: [0.11, 2.5, 0.11] },
    { position: [2.8, 1.25, 11.5], scale: [0.11, 2.5, 0.11] },
    { position: [-5, 1.25, 4.5], scale: [0.11, 2.5, 0.11] },
    { position: [5, 1.25, 4.5], scale: [0.11, 2.5, 0.11] },
  ];
  const lampGlows = lampPosts.map<TransformSpec>((post) => ({
    position: [post.position[0], 2.6, post.position[2]],
    scale: [0.22, 0.34, 0.22],
  }));

  const openDoors: TransformSpec[] = [
    {
      position: [-1.4, 1.4, 8.5],
      rotation: [0, 0.95, 0],
      scale: [1.25, 2.8, 0.14],
    },
    {
      position: [1.4, 1.4, 8.5],
      rotation: [0, -0.95, 0],
      scale: [1.25, 2.8, 0.14],
    },
  ];

  const openHallDoors: TransformSpec[] = [
    {
      position: [-1.34, 1.55, -3.72],
      rotation: [0, 1.08, 0],
      scale: [1.16, 3.1, 0.12],
    },
    {
      position: [1.34, 1.55, -3.72],
      rotation: [0, -1.08, 0],
      scale: [1.16, 3.1, 0.12],
    },
  ];

  root.add(
    well,
    createInstances(
      "GateDoors",
      withSecondUvSet(new BoxGeometry()),
      materials.wood,
      openDoors,
      { castShadow: false },
    ),
    createInstances(
      "GreatHallOpenDoors",
      withSecondUvSet(new BoxGeometry()),
      materials.wood,
      openHallDoors,
      { castShadow: false },
    ),
    createInstances(
      "CourtyardLampPosts",
      new BoxGeometry(),
      materials.metal,
      lampPosts,
      { castShadow: false },
    ),
    createInstances(
      "CourtyardLampGlow",
      new SphereGeometry(1, 8, 5),
      materials.window,
      lampGlows,
      { castShadow: false, receiveShadow: false },
    ),
  );
}

function addGate(root: Group, materials: CastleMaterials): void {
  const arch = createStaticMesh(
    "GateArch",
    withSecondUvSet(new TorusGeometry(2.03, 0.36, 6, 18, Math.PI)),
    materials.stone,
  );
  arch.position.set(0, 2.45, 8.53);

  const greatHallArch = createStaticMesh(
    "GreatHallDoorArch",
    withSecondUvSet(new TorusGeometry(1.35, 0.24, 6, 16, Math.PI)),
    materials.stone,
  );
  greatHallArch.position.set(0, 2.35, -4.03);

  root.add(arch, greatHallArch);
}

function addMoonlight(root: Group, materials: CastleMaterials): void {
  const moon = createStaticMesh(
    "Moon",
    new SphereGeometry(3.5, 16, 10),
    materials.moon,
  );
  moon.position.set(-21, 23, -29);
  moon.castShadow = false;
  moon.receiveShadow = false;

  const moonlight = new DirectionalLight(0xb8ccff, 1.35);
  moonlight.name = "Moonlight";
  moonlight.position.set(-12, 20, 10);
  moonlight.target.position.set(0, 0, -4);

  const skyFill = new HemisphereLight(0x8ba3cf, 0x15121b, 0.8);
  skyFill.name = "NightSkyFill";

  root.add(moon, moonlight, moonlight.target, skyFill);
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
  instances.castShadow = options.castShadow ?? true;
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

function createStaticMesh(
  name: string,
  geometry: BufferGeometry,
  material: Material,
): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function addTowerBattlements(
  tower: TowerSpec,
  battlements: TransformSpec[],
): void {
  const y = tower.height + 0.15;
  const radius = tower.radius + 0.08;

  for (let index = 0; index < tower.battlements; index += 1) {
    const angle = (index / tower.battlements) * Math.PI * 2;
    battlements.push({
      position: [
        tower.x + Math.sin(angle) * radius,
        y,
        tower.z + Math.cos(angle) * radius,
      ],
      rotation: [0, angle, 0],
      scale: [0.58, 0.72, 0.72],
    });
  }
}

function addLineBattlements(
  battlements: TransformSpec[],
  startX: number,
  endX: number,
  fixedCoordinate: number,
  y: number,
  spacing: number,
  axis: 0 | 1,
): void {
  const length = Math.abs(endX - startX);
  const count = Math.max(1, Math.floor(length / spacing));

  for (let index = 0; index <= count; index += 1) {
    const value = startX + ((endX - startX) * index) / count;
    const x = axis === 0 ? value : fixedCoordinate;
    const z = axis === 0 ? fixedCoordinate : value;
    battlements.push({
      position: [x, y, z],
      scale: [0.65, 0.72, 0.65],
    });
  }
}

function frontWindows(
  startX: number,
  endX: number,
  count: number,
  y: number,
  z: number,
  rotationY = 0,
): TransformSpec[] {
  const windows: TransformSpec[] = [];
  const denominator = Math.max(1, count - 1);

  for (let index = 0; index < count; index += 1) {
    windows.push({
      position: [startX + ((endX - startX) * index) / denominator, y, z],
      rotation: [0, rotationY, 0],
    });
  }

  return windows;
}

function sideWindows(
  x: number,
  zPositions: readonly number[],
  yPositions: readonly number[],
  rotationY: number,
): TransformSpec[] {
  const windows: TransformSpec[] = [];
  for (const y of yPositions) {
    for (const z of zPositions) {
      windows.push({ position: [x, y, z], rotation: [0, rotationY, 0] });
    }
  }
  return windows;
}

function addTowerWindows(tower: TowerSpec, windows: TransformSpec[]): void {
  const levels = tower.height > 9 ? [3.1, 6.1, tower.height - 1.8] : [2.8, 5.1];
  const angles = [0, Math.PI / 2, Math.PI, -Math.PI / 2] as const;

  for (const y of levels) {
    for (const angle of angles) {
      const radius = tower.radius + 0.02;
      windows.push({
        position: [
          tower.x + Math.sin(angle) * radius,
          y,
          tower.z + Math.cos(angle) * radius,
        ],
        rotation: [0, angle, 0],
      });
    }
  }
}

function createArchShape(width: number, height: number): Shape {
  const radius = width / 2;
  const bottom = -height / 2;
  const spring = height / 2 - radius;
  const shape = new Shape();
  shape.moveTo(-radius, bottom);
  shape.lineTo(radius, bottom);
  shape.lineTo(radius, spring);
  shape.absarc(0, spring, radius, 0, Math.PI, false);
  shape.closePath();
  return shape;
}

function prepareTexture(
  key: string,
  repeatX: number,
  repeatY: number,
  colorTexture = false,
): Texture {
  const texture = AssetManager.getTexture(key);
  if (texture === null) {
    throw new Error(`Castle texture "${key}" is missing from the asset manifest`);
  }

  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  if (colorTexture) {
    texture.colorSpace = SRGBColorSpace;
  }
  texture.needsUpdate = true;
  return texture;
}

function withSecondUvSet<T extends BufferGeometry>(geometry: T): T {
  const uv = geometry.getAttribute("uv");
  if (uv !== undefined) {
    geometry.setAttribute("uv1", uv);
  }
  return geometry;
}
