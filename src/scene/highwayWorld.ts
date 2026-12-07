import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';
import { DayCycleOutputs } from './dayNightCycle';

export interface HighwayWorldHandle {
  group: THREE.Group;
  speedKmh: number;
  update: (
    time: number,
    dt: number,
    speedMps: number,
    curvature: number,
    cycle: DayCycleOutputs,
  ) => { passedOncomingTruck: boolean };
  dispose: () => void;
}

interface RollingProp {
  mesh: THREE.Object3D;
  baseX: number;
  baseRotY: number;
  z: number;
}

interface TrafficVehicle {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  z: number;
  laneX: number;
  relativeSpeed: number;
  isOncoming: boolean;
  hasHonkedThisPass: boolean;
}

/** Parametric horizontal road sweep curve offset in meters at world depth z */
export function getHighwayCurveX(z: number, curvature: number): number {
  const dz = Math.min(0, z);
  return curvature * dz * dz * 0.00145;
}

/** Road tangent yaw angle in radians at world depth z */
export function getHighwayCurveYaw(z: number, curvature: number): number {
  const dz = Math.min(0, z);
  return -Math.atan(curvature * dz * 0.0029);
}

export function createHighwayWorld(textures: ProceduralTextureSet): HighwayWorldHandle {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // ============================================================================
  // 1. DYNAMIC SUNSET / NIGHT / SUNRISE / DAYLIGHT SKY DOME WITH STARS & MOON
  // ============================================================================
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(-0.34, 0.14, -0.93).normalize() },
        uMoonDir: { value: new THREE.Vector3(0.28, 0.34, -0.89).normalize() },
        uZenithColor: { value: new THREE.Color(0x1e2849) },
        uMidSkyColor: { value: new THREE.Color(0x8e4b48) },
        uHorizonColor: { value: new THREE.Color(0xe3884c) },
        uSunColor: { value: new THREE.Color(0xffe19c) },
        uNightFactor: { value: 0.08 },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vWorldDir;
        uniform vec3 uSunDir;
        uniform vec3 uMoonDir;
        uniform vec3 uZenithColor;
        uniform vec3 uMidSkyColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunColor;
        uniform float uNightFactor;
        uniform float uTime;

        float hash31(vec3 p) {
          p = fract(p * vec3(443.8975, 397.2973, 491.1871));
          p += dot(p, p.yxz + 19.19);
          return fract((p.x + p.y) * p.z);
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);

          // Layered zenith -> mid-sky -> horizon gradient
          vec3 col = mix(uHorizonColor, uMidSkyColor, smoothstep(0.0, 0.25, h));
          col = mix(col, uZenithColor, smoothstep(0.18, 0.74, h));

          // Sun atmospheric glow + crisp sun disc (fades cleanly below horizon at night)
          float dayVis = 1.0 - smoothstep(0.45, 0.85, uNightFactor);
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunDot, 10.0) * 0.42 * dayVis;
          col += vec3(1.0, 0.96, 0.82) * smoothstep(0.9978, 0.9994, sunDot) * 1.45 * dayVis;

          // Subtle wispy backlit clouds
          float cloudBand = sin(dir.x * 15.0 + dir.z * 5.0 + uTime * 0.015) * cos(dir.y * 40.0);
          float cloudMask = smoothstep(0.04, 0.2, h) * (1.0 - smoothstep(0.22, 0.42, h));
          vec3 cloudTint = mix(uSunColor * 0.9, uMidSkyColor * 1.35, uNightFactor);
          col = mix(col, cloudTint, clamp(cloudBand * 0.5 + 0.5, 0.0, 1.0) * cloudMask * (0.24 - uNightFactor * 0.14));

          // Starlit Night Sky & Soft Glowing Moon (fades in smoothly as dusk turns to night)
          if (uNightFactor > 0.15 && h > 0.06) {
            float starVis = smoothstep(0.2, 0.85, uNightFactor) * smoothstep(0.06, 0.24, h);
            vec3 starCell = floor(dir * 260.0);
            float r = hash31(starCell);
            if (r > 0.993) {
              float twinkle = 0.6 + 0.4 * sin(uTime * (2.5 + fract(r * 83.0) * 4.0) + r * 100.0);
              col += vec3(0.92, 0.95, 1.0) * starVis * twinkle * 0.95;
            }

            // Soft luminous highway moon
            float moonDot = max(dot(dir, normalize(uMoonDir)), 0.0);
            col += vec3(0.75, 0.84, 1.0) * pow(moonDot, 45.0) * 0.35 * starVis;
            col += vec3(0.96, 0.98, 1.0) * smoothstep(0.9991, 0.9995, moonDot) * 1.2 * starVis;
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  const skyDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(320, 32, 20)), skyMat);
  group.add(skyDome);

  // ============================================================================
  // 2. SUBDIVIDED SWEEPING 4-LANE DIVIDED INDIAN NATIONAL HIGHWAY
  // ============================================================================
  const ROAD_LENGTH = 340;
  const ROAD_Z_CENTER = -130;
  const roadMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.asphaltMap,
      roughnessMap: textures.asphaltRoughness,
      roughness: 0.88,
      metalness: 0.06,
    }),
  );

  // Create subdivided road ribbon whose X vertices bend dynamically with highway curvature
  const createCurvingRoadRibbon = (baseX: number) => {
    const geo = trackGeo(new THREE.PlaneGeometry(8.6, ROAD_LENGTH, 2, 72));
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const baseLocalX = new Float32Array(pos.count);
    const worldZ = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      baseLocalX[i] = pos.getX(i);
      worldZ[i] = pos.getZ(i) + ROAD_Z_CENTER;
    }
    const mesh = new THREE.Mesh(geo, roadMat);
    mesh.position.set(baseX, 0.01, ROAD_Z_CENTER);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    return { geo, pos, baseLocalX, worldZ };
  };

  const ourRoadRibbon = createCurvingRoadRibbon(-1.7);
  const oppositeRoadRibbon = createCurvingRoadRibbon(8.8);

  // Sweeping Warm Bus Headlight Illumination Cones on Asphalt (auto-fade in at dusk/night!)
  const createHeadlightBeamTexture = (): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(128, 495, 18, 128, 220, 310);
    g.addColorStop(0, 'rgba(255, 232, 175, 0.95)');
    g.addColorStop(0.35, 'rgba(255, 212, 138, 0.45)');
    g.addColorStop(0.75, 'rgba(255, 195, 110, 0.12)');
    g.addColorStop(1, 'rgba(255, 180, 90, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 512);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  const beamTex = createHeadlightBeamTexture();
  const headlightBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: beamTex,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const beamGeo = trackGeo(new THREE.PlaneGeometry(7.2, 64, 2, 24));
  beamGeo.rotateX(-Math.PI / 2);
  const beamPos = beamGeo.attributes.position as THREE.BufferAttribute;
  const beamBaseX = new Float32Array(beamPos.count);
  const beamWorldZ = new Float32Array(beamPos.count);
  for (let i = 0; i < beamPos.count; i++) {
    beamBaseX[i] = beamPos.getX(i);
    beamWorldZ[i] = beamPos.getZ(i) - 35;
  }
  const headlightBeamMesh = new THREE.Mesh(beamGeo, headlightBeamMat);
  headlightBeamMesh.position.set(0.0, 0.055, -35);
  headlightBeamMesh.frustumCulled = false;
  group.add(headlightBeamMesh);

  // Expansive North-Indian Plains Terrain
  const earthMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7b5c3c,
      roughness: 0.96,
      metalness: 0.0,
    }),
  );
  const terrain = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(580, 440)), earthMat);
  terrain.rotation.x = -Math.PI / 2;
  terrain.position.set(0, -0.04, -140);
  terrain.receiveShadow = true;
  group.add(terrain);

  // Distant Aravalli-style silhouette hills along horizon
  const hillMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6b4738,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );
  const hillsGroup = new THREE.Group();
  const hillConfigs = [
    { x: -130, z: -245, r: 62, h: 28 },
    { x: -45, z: -265, r: 72, h: 24 },
    { x: 45, z: -260, r: 66, h: 26 },
    { x: 135, z: -242, r: 64, h: 32 },
  ];
  for (const hc of hillConfigs) {
    const hill = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(hc.r, hc.h, 7)), hillMat);
    hill.position.set(hc.x, hc.h * 0.44, hc.z);
    hill.scale.set(1.5, 1, 0.7);
    hillsGroup.add(hill);
  }
  group.add(hillsGroup);

  // ============================================================================
  // 3. POOLED BLACK-AND-WHITE CENTER MEDIAN CURBS & REFLECTIVE STUDS
  // ============================================================================
  const medianProps: RollingProp[] = [];
  const curbWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 0.85 }));
  const curbBlackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d1c1b, roughness: 0.9 }));
  const shrubMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b4d2b, roughness: 0.9 }));
  const reflectorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffc048,
      emissive: new THREE.Color(0xff9f1a),
      emissiveIntensity: 1.6,
    }),
  );

  const curbGeo = trackGeo(new THREE.BoxGeometry(1.55, 0.36, 4.2));
  const shrubGeo = trackGeo(new THREE.DodecahedronGeometry(0.65, 1));
  const reflectorGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.09, 0.18));

  const MEDIAN_COUNT = 56;
  const MEDIAN_SPACING = 4.6;
  const LOOP_LENGTH = MEDIAN_COUNT * MEDIAN_SPACING;

  for (let i = 0; i < MEDIAN_COUNT; i++) {
    const mg = new THREE.Group();
    const curb = new THREE.Mesh(curbGeo, i % 2 === 0 ? curbWhiteMat : curbBlackMat);
    curb.position.y = 0.18;
    mg.add(curb);

    if (i % 3 === 0) {
      const sh = new THREE.Mesh(shrubGeo, shrubMat);
      sh.position.set(0, 0.62, 0);
      sh.scale.set(1.1, 0.85, 1.3);
      mg.add(sh);

      const stud = new THREE.Mesh(reflectorGeo, reflectorMat);
      stud.position.set(-0.78, 0.38, 0);
      mg.add(stud);
    }

    const z = 18 - i * MEDIAN_SPACING;
    mg.position.set(3.55, 0, z);
    group.add(mg);
    medianProps.push({ mesh: mg, baseX: 3.55, baseRotY: 0, z });
  }

  // ============================================================================
  // 4. POOLED NEEM TREES, POLES, MILESTONES, DHABA & NH-44 GANTRY
  // ============================================================================
  const roadsideProps: RollingProp[] = [];
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.94 }));
  const leafMats = [
    trackMat(new THREE.MeshStandardMaterial({ color: 0x385227, roughness: 0.88 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x465f2e, roughness: 0.88 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x2f4722, roughness: 0.9 })),
  ];
  const poleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x69635c, roughness: 0.86, metalness: 0.15 }));

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.36, 4.4, 8));
  const crownGeoA = trackGeo(new THREE.DodecahedronGeometry(2.35, 1));
  const crownGeoB = trackGeo(new THREE.DodecahedronGeometry(1.75, 1));

  const createNeemTree = (seed: number): THREE.Group => {
    const tg = new THREE.Group();
    const scale = 0.85 + ((seed * 37) % 100) / 260;
    const mat = leafMats[seed % leafMats.length];

    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 2.2;
    trunk.rotation.z = ((seed % 5) - 2) * 0.025;
    tg.add(trunk);

    const c1 = new THREE.Mesh(crownGeoA, mat);
    c1.position.set(0, 5.1, 0);
    c1.scale.set(1.15, 0.88, 1.05);
    tg.add(c1);

    const c2 = new THREE.Mesh(crownGeoB, mat);
    c2.position.set(-1.35, 4.6, 0.55);
    tg.add(c2);

    const c3 = new THREE.Mesh(crownGeoB, mat);
    c3.position.set(1.25, 4.8, -0.45);
    tg.add(c3);

    tg.scale.setScalar(scale);
    return tg;
  };

  const TREE_PAIRS = 26;
  const TREE_SPACING = 10.2;
  const ROADSIDE_LOOP = TREE_PAIRS * TREE_SPACING;

  const billboardPlacements: Array<{ texIndex: number; baseX: number; z: number; rotY: number; side: 'left' | 'right' }> = [
    { texIndex: 0, baseX: -10.8, z: -56, rotY: 0.28, side: 'left' },   // Hero SUPPORT ON GITHUB/divyamsharma184
    { texIndex: 1, baseX: 15.6, z: -102, rotY: -0.34, side: 'right' }, // Kadak Chai
    { texIndex: 2, baseX: -11.0, z: -154, rotY: 0.26, side: 'left' },  // Jaipur Pink City
    { texIndex: 3, baseX: 15.8, z: -202, rotY: -0.34, side: 'right' }, // Sher-E-Road Tyres
    { texIndex: 4, baseX: -10.8, z: -248, rotY: 0.28, side: 'left' },  // Retro Roadways FM + GitHub Support
  ];

  // Clear trees & poles in front of (and right behind) each billboard along the looping highway
  const isInBillboardSightline = (propZ: number, side: 'left' | 'right'): boolean => {
    for (const bp of billboardPlacements) {
      if (bp.side !== side) continue;
      const rawDz = propZ - bp.z;
      const wrappedDz =
        (((rawDz % ROADSIDE_LOOP) + ROADSIDE_LOOP * 1.5) % ROADSIDE_LOOP) - ROADSIDE_LOOP * 0.5;
      // wrappedDz > 0 means closer to the bus (directly in front of the billboard)
      if (wrappedDz >= -14 && wrappedDz <= 42) {
        return true;
      }
    }
    return false;
  };

  for (let i = 0; i < TREE_PAIRS; i++) {
    const z = 16 - i * TREE_SPACING;

    if (!isInBillboardSightline(z, 'left')) {
      const leftX = -8.8 - (i % 3) * 1.4;
      const leftTree = createNeemTree(i * 3 + 1);
      leftTree.position.set(leftX, 0, z);
      group.add(leftTree);
      roadsideProps.push({ mesh: leftTree, baseX: leftX, baseRotY: 0, z });
    }

    const rightZ = z - 4.5;
    if (!isInBillboardSightline(rightZ, 'right')) {
      const rightX = 16.2 + (i % 3) * 1.6;
      const rightTree = createNeemTree(i * 5 + 2);
      rightTree.position.set(rightX, 0, rightZ);
      group.add(rightTree);
      roadsideProps.push({ mesh: rightTree, baseX: rightX, baseRotY: 0, z: rightZ });
    }

    const poleZ = z - 2;
    if (i % 3 === 0 && !isInBillboardSightline(poleZ, 'left')) {
      const poleGroup = new THREE.Group();
      const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 8.2, 0.18)), poleMat);
      post.position.y = 4.1;
      poleGroup.add(post);
      const crossArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 0.1, 0.1)), poleMat);
      crossArm.position.y = 7.6;
      poleGroup.add(crossArm);
      poleGroup.position.set(-6.9, 0, poleZ);
      group.add(poleGroup);
      roadsideProps.push({ mesh: poleGroup, baseX: -6.9, baseRotY: 0, z: poleZ });
    }

    if (i % 5 === 2) {
      const ms = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.58, 0.96, 0.24)),
        trackMat(new THREE.MeshStandardMaterial({ map: textures.milestoneMap, roughness: 0.8 })),
      );
      ms.position.set(-6.45, 0.48, z);
      group.add(ms);
      roadsideProps.push({ mesh: ms, baseX: -6.45, baseRotY: 0, z });
    }
  }

  // Glowing Roadside Highway Dhaba
  const dhabaGroup = new THREE.Group();
  const dhabaBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(7.2, 3.2, 5.2)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xc29e74, roughness: 0.9 })),
  );
  dhabaBody.position.set(0, 1.6, 0);
  dhabaGroup.add(dhabaBody);

  const dhabaRoof = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(8.4, 0.16, 6.8)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x5c473e, roughness: 0.65, metalness: 0.45 })),
  );
  dhabaRoof.position.set(0.6, 3.35, 0);
  dhabaRoof.rotation.z = -0.08;
  dhabaGroup.add(dhabaRoof);

  const dhabaSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.dhabaSignMap,
      emissiveMap: textures.dhabaSignMap,
      emissive: new THREE.Color(0xffcc66),
      emissiveIntensity: 0.55,
      roughness: 0.4,
    }),
  );
  const dhabaSign = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.6, 1.45, 0.16)),
    dhabaSignMat,
  );
  dhabaSign.position.set(1.8, 4.15, 2.2);
  dhabaSign.rotation.y = 0.28;
  dhabaGroup.add(dhabaSign);

  const bulbMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffd275 }));
  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.11, 8, 8));
  for (let b = 0; b < 6; b++) {
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(4.5, 3.05, -2.5 + b * 1.0);
    dhabaGroup.add(bulb);
  }
  dhabaGroup.position.set(-14.6, 0, -118);
  group.add(dhabaGroup);
  roadsideProps.push({ mesh: dhabaGroup, baseX: -14.6, baseRotY: 0, z: -118 });

  // NH-44 Overhead Green Highway Gantry Signboard
  const gantryGroup = new THREE.Group();
  const gantrySteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7b8288, roughness: 0.52, metalness: 0.72 }),
  );
  const leftLeg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 7.6, 10)), gantrySteelMat);
  leftLeg.position.set(-6.4, 3.8, 0);
  gantryGroup.add(leftLeg);

  const rightLeg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 7.6, 10)), gantrySteelMat);
  rightLeg.position.set(3.4, 3.8, 0);
  gantryGroup.add(rightLeg);

  const crossBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.2, 0.28, 0.28)), gantrySteelMat);
  crossBeam.position.set(-1.5, 7.2, 0);
  gantryGroup.add(crossBeam);

  const gantryBoardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.gantrySignMap,
      emissiveMap: textures.gantrySignMap,
      emissive: new THREE.Color(0x9be5b8),
      emissiveIntensity: 0.15,
      roughness: 0.35,
      metalness: 0.15,
    }),
  );
  const gantryBoard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.8, 1.95, 0.14)), gantryBoardMat);
  gantryBoard.position.set(-1.5, 7.2, 0.18);
  gantryGroup.add(gantryBoard);

  gantryGroup.position.set(0, 0, -182);
  group.add(gantryGroup);
  roadsideProps.push({ mesh: gantryGroup, baseX: 0, baseRotY: 0, z: -182 });

  // ============================================================================
  // 4B. PAINTED ROAD SURFACE ADS, MEDIAN AD KIOSKS & COLORFUL HIGHWAY BILLBOARDS
  // ============================================================================
  const billboardFaceMats: THREE.MeshStandardMaterial[] = [];

  // 1) Painted Thermo-Plastic Road Surface Ad Stencils ("SUPPORT ON GITHUB/divyamsharma184")
  const roadStencilMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.roadAdStencilMap,
      emissiveMap: textures.roadAdStencilMap,
      emissive: new THREE.Color(0xffe19c),
      emissiveIntensity: 0.08,
      transparent: true,
      roughness: 0.88,
      metalness: 0.02,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  const roadStencilGeo = trackGeo(new THREE.PlaneGeometry(6.8, 3.6));
  roadStencilGeo.rotateX(-Math.PI / 2);

  for (const rz of [-34, -124, -214]) {
    const decal = new THREE.Mesh(roadStencilGeo, roadStencilMat);
    decal.position.set(-1.7, 0.032, rz);
    group.add(decal);
    roadsideProps.push({ mesh: decal, baseX: -1.7, baseRotY: 0, z: rz });
  }

  // 2) Center-Median Backlit Ad Kiosks ("SUPPORT ON GITHUB/divyamsharma184")
  const medianAdMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.medianAdMap,
      emissiveMap: textures.medianAdMap,
      emissive: new THREE.Color(0xffe2b8),
      emissiveIntensity: 0.25,
      roughness: 0.35,
      metalness: 0.08,
    }),
  );
  const medianPoleGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.1, 3.4, 10));
  const medianBoxGeo = trackGeo(new THREE.BoxGeometry(1.36, 1.98, 0.18));
  const medianFaceGeo = trackGeo(new THREE.PlaneGeometry(1.26, 1.88));

  for (const mz of [-64, -152, -236]) {
    const kiosk = new THREE.Group();
    const pole = new THREE.Mesh(medianPoleGeo, gantrySteelMat);
    pole.position.y = 1.7;
    kiosk.add(pole);

    const frame = new THREE.Mesh(medianBoxGeo, gantrySteelMat);
    frame.position.set(0, 2.75, 0);
    kiosk.add(frame);

    const face = new THREE.Mesh(medianFaceGeo, medianAdMat);
    face.position.set(0, 2.75, 0.098);
    kiosk.add(face);

    kiosk.position.set(3.55, 0, mz);
    kiosk.rotation.y = -0.22;
    group.add(kiosk);
    roadsideProps.push({ mesh: kiosk, baseX: 3.55, baseRotY: -0.22, z: mz });
  }

  // 3) 5 Colorful & Immersive Multi-Part Indian Highway Hoardings (Billboards)
  const hoardingSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.56, metalness: 0.72 }),
  );
  const concretePlinthMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8e867c, roughness: 0.94, metalness: 0.02 }),
  );
  const floodBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff4d4,
      emissive: new THREE.Color(0xffd27d),
      emissiveIntensity: 1.4,
    }),
  );

  const plinthGeo = trackGeo(new THREE.BoxGeometry(4.4, 0.65, 1.2));
  const stanchionGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.28, 5.2, 12));
  const boardBackingGeo = trackGeo(new THREE.BoxGeometry(9.6, 4.85, 0.34));
  const boardFaceGeo = trackGeo(new THREE.PlaneGeometry(9.28, 4.58));
  const catwalkGeo = trackGeo(new THREE.BoxGeometry(9.8, 0.14, 0.92));
  const lampArmGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.08, 1.25));
  const lampHoodGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.16, 0.28));
  const lampLensGeo = trackGeo(new THREE.PlaneGeometry(0.36, 0.18));

  const createRoadsideBillboard = (tex: THREE.CanvasTexture): THREE.Group => {
    const bg = new THREE.Group();

    const plinth = new THREE.Mesh(plinthGeo, concretePlinthMat);
    plinth.position.set(0, 0.32, 0);
    bg.add(plinth);

    for (const sx of [-2.4, 2.4]) {
      const leg = new THREE.Mesh(stanchionGeo, hoardingSteelMat);
      leg.position.set(sx, 2.6, 0);
      bg.add(leg);
    }

    const backing = new THREE.Mesh(boardBackingGeo, hoardingSteelMat);
    backing.position.set(0, 6.2, 0);
    bg.add(backing);

    const faceMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color(0xfff1d6),
        emissiveIntensity: 0.18,
        roughness: 0.38,
        metalness: 0.06,
      }),
    );
    billboardFaceMats.push(faceMat);

    const face = new THREE.Mesh(boardFaceGeo, faceMat);
    face.position.set(0, 6.2, 0.185);
    bg.add(face);

    const catwalk = new THREE.Mesh(catwalkGeo, hoardingSteelMat);
    catwalk.position.set(0, 3.68, 0.45);
    bg.add(catwalk);

    // Three overhead highway floodlights illuminating the billboard face at dusk & night
    for (const lx of [-3.1, 0, 3.1]) {
      const arm = new THREE.Mesh(lampArmGeo, hoardingSteelMat);
      arm.position.set(lx, 8.76, 0.65);
      bg.add(arm);

      const hood = new THREE.Mesh(lampHoodGeo, hoardingSteelMat);
      hood.position.set(lx, 8.68, 1.26);
      hood.rotation.x = 0.45;
      bg.add(hood);

      const lens = new THREE.Mesh(lampLensGeo, floodBulbMat);
      lens.position.set(lx, 8.6, 1.22);
      lens.rotation.x = Math.PI / 2 + 0.45;
      bg.add(lens);
    }

    return bg;
  };

  for (const bp of billboardPlacements) {
    const tex = textures.billboardMaps[bp.texIndex];
    if (!tex) continue;
    const board = createRoadsideBillboard(tex);
    board.position.set(bp.baseX, 0, bp.z);
    board.rotation.y = bp.rotY;
    group.add(board);
    roadsideProps.push({ mesh: board, baseX: bp.baseX, baseRotY: bp.rotY, z: bp.z });
  }

  // ============================================================================
  // 5. COMPOSITE MULTI-PART INDIAN TATA TRUCKS ("HORN OK PLEASE") & TRAFFIC
  // ============================================================================
  const traffic: TrafficVehicle[] = [];

  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.52, 0.52, 0.34, 16));
  const tireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x191817, roughness: 0.92 }));
  const hubMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.35, metalness: 0.6 }));
  const tailLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff2b2b,
      emissive: new THREE.Color(0xff1e1e),
      emissiveIntensity: 2.6,
    }),
  );
  const headLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff5d6,
      emissive: new THREE.Color(0xffdf9e),
      emissiveIntensity: 3.4,
    }),
  );
  const amberClearanceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffa502,
      emissive: new THREE.Color(0xff9f1a),
      emissiveIntensity: 2.2,
    }),
  );
  const headlightHaloMat = trackMat(
    new THREE.SpriteMaterial({
      map: textures.dustSpriteMap,
      color: 0xffe0a3,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  const createIndianTruck = (
    isOncoming: boolean,
    cabHex: number,
  ): { group: THREE.Group; wheels: THREE.Mesh[] } => {
    const tg = new THREE.Group();
    const wheels: THREE.Mesh[] = [];

    const cargoWoodMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x7c3b1e, roughness: 0.78, metalness: 0.08 }),
    );
    const tarpMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1b4d3e, roughness: 0.88 }),
    );
    const cabMat = trackMat(
      new THREE.MeshStandardMaterial({ color: cabHex, roughness: 0.42, metalness: 0.25 }),
    );
    const backArtMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.truckBackArtMap,
        emissiveMap: textures.truckBackArtMap,
        emissive: new THREE.Color(0xffe0b2),
        emissiveIntensity: 0.12,
        roughness: 0.46,
        metalness: 0.12,
      }),
    );
    const sideAdMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.truckSideAdMap,
        emissiveMap: textures.truckSideAdMap,
        emissive: new THREE.Color(0xffe4bd),
        emissiveIntensity: 0.14,
        roughness: 0.44,
        metalness: 0.12,
      }),
    );

    const chassis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.35, 0.32, 7.6)), tireMat);
    chassis.position.set(0, 0.72, 0);
    tg.add(chassis);

    const cargo = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.48, 2.35, 5.6)), cargoWoodMat);
    cargo.position.set(0, 2.05, 0.85);
    cargo.castShadow = true;
    tg.add(cargo);

    const backArt = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.42, 2.28)), backArtMat);
    backArt.position.set(0, 2.05, 3.66);
    tg.add(backArt);

    // Painted GitHub support advertisement banners on BOTH sides of every passing truck
    const sideAdGeo = trackGeo(new THREE.PlaneGeometry(5.28, 2.02));
    const rightSideAd = new THREE.Mesh(sideAdGeo, sideAdMat);
    rightSideAd.position.set(1.255, 2.05, 0.85);
    rightSideAd.rotation.y = Math.PI / 2;
    tg.add(rightSideAd);

    const leftSideAd = new THREE.Mesh(sideAdGeo, sideAdMat);
    leftSideAd.position.set(-1.255, 2.05, 0.85);
    leftSideAd.rotation.y = -Math.PI / 2;
    tg.add(leftSideAd);

    const tarp = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.24, 1.24, 5.5, 12, 1, false, 0, Math.PI)),
      tarpMat,
    );
    tarp.rotation.z = Math.PI / 2;
    tarp.rotation.x = Math.PI / 2;
    tarp.scale.set(1, 1, 0.45);
    tarp.position.set(0, 3.22, 0.85);
    tg.add(tarp);

    const cab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.38, 2.15, 1.95)), cabMat);
    cab.position.set(0, 1.95, -2.95);
    tg.add(cab);

    const cabCrown = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.26, 0.48, 1.15)), cabMat);
    cabCrown.position.set(0, 3.22, -2.65);
    tg.add(cabCrown);

    const cabWindshield = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(2.05, 0.75)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x1e272e, roughness: 0.15, metalness: 0.7 })),
    );
    cabWindshield.position.set(0, 2.36, -3.93);
    cabWindshield.rotation.y = Math.PI;
    tg.add(cabWindshield);

    for (const cx of [-0.75, 0, 0.75]) {
      const m = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.08, 8, 8)), amberClearanceMat);
      m.position.set(cx, 3.44, -3.22);
      tg.add(m);
    }

    for (const lx of [-0.92, 0.92]) {
      const tl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.16, 0.08)), tailLightMat);
      tl.position.set(lx, 0.98, 3.68);
      tg.add(tl);

      const hl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.34, 0.22, 0.08)), headLightMat);
      hl.position.set(lx, 1.12, -3.94);
      tg.add(hl);

      if (isOncoming) {
        const halo = new THREE.Sprite(headlightHaloMat);
        halo.scale.set(2.8, 2.8, 1);
        halo.position.set(lx, 1.12, -4.1);
        tg.add(halo);
      }
    }

    const wheelCoords: Array<[number, number]> = [
      [-1.18, -2.85],
      [1.18, -2.85],
      [-1.18, 1.75],
      [1.18, 1.75],
      [-1.18, 2.9],
      [1.18, 2.9],
    ];
    for (const [wx, wz] of wheelCoords) {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.52, wz);
      const hub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.37, 10)), hubMat);
      w.add(hub);
      tg.add(w);
      wheels.push(w);
    }

    return { group: tg, wheels };
  };

  const slowLaneTruck = createIndianTruck(false, 0xe1701a);
  slowLaneTruck.group.position.set(-3.85, 0, -44);
  group.add(slowLaneTruck.group);
  traffic.push({
    group: slowLaneTruck.group,
    wheels: slowLaneTruck.wheels,
    z: -44,
    laneX: -3.85,
    relativeSpeed: 6.2,
    isOncoming: false,
    hasHonkedThisPass: false,
  });

  const oncoming1 = createIndianTruck(true, 0xd63031);
  oncoming1.group.position.set(6.4, 0, -140);
  group.add(oncoming1.group);
  traffic.push({
    group: oncoming1.group,
    wheels: oncoming1.wheels,
    z: -140,
    laneX: 6.4,
    relativeSpeed: 42.0,
    isOncoming: true,
    hasHonkedThisPass: false,
  });

  const oncoming2 = createIndianTruck(true, 0x0984e3);
  oncoming2.group.position.set(9.8, 0, -245);
  group.add(oncoming2.group);
  traffic.push({
    group: oncoming2.group,
    wheels: oncoming2.wheels,
    z: -245,
    laneX: 9.8,
    relativeSpeed: 38.0,
    isOncoming: true,
    hasHonkedThisPass: false,
  });

  const deformRoadRibbon = (
    ribbon: { pos: THREE.BufferAttribute; baseLocalX: Float32Array; worldZ: Float32Array },
    curvature: number,
  ) => {
    for (let i = 0; i < ribbon.pos.count; i++) {
      ribbon.pos.setX(i, ribbon.baseLocalX[i] + getHighwayCurveX(ribbon.worldZ[i], curvature));
    }
    ribbon.pos.needsUpdate = true;
  };

  const update = (
    time: number,
    dt: number,
    speedMps: number,
    curvature: number,
    cycle: DayCycleOutputs,
  ) => {
    const safeDt = Math.min(dt, 0.05);
    const travel = speedMps * safeDt;
    let passedOncomingTruck = false;

    // 1. Update dynamic Sky Dome uniforms & night illumination response
    skyMat.uniforms.uZenithColor.value.copy(cycle.zenithColor);
    skyMat.uniforms.uMidSkyColor.value.copy(cycle.midSkyColor);
    skyMat.uniforms.uHorizonColor.value.copy(cycle.horizonColor);
    skyMat.uniforms.uSunColor.value.copy(cycle.sunColor);
    skyMat.uniforms.uSunDir.value.copy(cycle.sunDir);
    skyMat.uniforms.uNightFactor.value = cycle.nightFactor;
    skyMat.uniforms.uTime.value = time;

    // Bus warm halogen road headlight beams fade smoothly on at dusk/night and bend with the curve!
    const headlightAlpha = THREE.MathUtils.smoothstep(cycle.nightFactor, 0.22, 0.85) * 0.52;
    headlightBeamMat.opacity = headlightAlpha;
    headlightBeamMesh.visible = headlightAlpha > 0.01;
    if (headlightBeamMesh.visible) {
      for (let i = 0; i < beamPos.count; i++) {
        beamPos.setX(i, beamBaseX[i] + getHighwayCurveX(beamWorldZ[i], curvature));
      }
      beamPos.needsUpdate = true;
    }

    // Night emissive glow boost on Dhaba, billboards, median ads, road stencils, reflectors & gantry
    dhabaSignMat.emissiveIntensity = 0.45 + cycle.nightFactor * 1.15;
    gantryBoardMat.emissiveIntensity = 0.08 + cycle.nightFactor * 0.42;
    medianAdMat.emissiveIntensity = 0.2 + cycle.nightFactor * 0.82;
    roadStencilMat.emissiveIntensity = 0.05 + cycle.nightFactor * 0.24;
    floodBulbMat.emissiveIntensity = 0.7 + cycle.nightFactor * 2.8;
    const boardEmissive = 0.14 + cycle.nightFactor * 0.68;
    for (let i = 0; i < billboardFaceMats.length; i++) {
      billboardFaceMats[i].emissiveIntensity = boardEmissive;
    }
    reflectorMat.emissiveIntensity = 1.0 + cycle.nightFactor * 2.4;
    headlightHaloMat.opacity = 0.45 + cycle.nightFactor * 0.55;

    // 2. Scroll asphalt texture UVs & bend both carriageways smoothly along sweeping highway curve
    const tileLengthMeters = ROAD_LENGTH / 24;
    textures.asphaltMap.offset.y = (textures.asphaltMap.offset.y + travel / tileLengthMeters) % 1;
    textures.asphaltRoughness.offset.y = textures.asphaltMap.offset.y;

    deformRoadRibbon(ourRoadRibbon, curvature);
    deformRoadRibbon(oppositeRoadRibbon, curvature);

    // Subtle distant horizon hill parallax when rounding highway bends
    hillsGroup.position.x = curvature * 26;

    // 3. Recycle median blocks along the sweeping highway curve
    for (let i = 0; i < medianProps.length; i++) {
      const p = medianProps[i];
      p.z += travel;
      if (p.z > 22) {
        p.z -= LOOP_LENGTH;
      }
      p.mesh.position.z = p.z;
      p.mesh.position.x = p.baseX + getHighwayCurveX(p.z, curvature);
      p.mesh.rotation.y = p.baseRotY + getHighwayCurveYaw(p.z, curvature);
    }

    // 4. Recycle roadside trees, utility poles, milestones, billboards, dhaba & NH-44 gantry along curve
    for (let i = 0; i < roadsideProps.length; i++) {
      const p = roadsideProps[i];
      p.z += travel;
      if (p.z > 24) {
        p.z -= ROADSIDE_LOOP;
      }
      p.mesh.position.z = p.z;
      p.mesh.position.x = p.baseX + getHighwayCurveX(p.z, curvature);
      p.mesh.rotation.y = p.baseRotY + getHighwayCurveYaw(p.z, curvature);
    }

    // 5. Advance highway trucks smoothly around curves & spin wheels
    for (let i = 0; i < traffic.length; i++) {
      const v = traffic[i];
      v.z += v.relativeSpeed * safeDt;

      if (!v.isOncoming && v.z > 16) {
        v.z = -175 - Math.random() * 45;
        v.hasHonkedThisPass = false;
      } else if (v.isOncoming && v.z > 22) {
        v.z = -220 - Math.random() * 65;
        v.hasHonkedThisPass = false;
      }

      const curveX = getHighwayCurveX(v.z, curvature);
      const curveYaw = getHighwayCurveYaw(v.z, curvature);

      v.group.position.set(
        v.laneX + curveX + Math.sin(time * 0.8 + i * 2.1) * 0.07,
        Math.sin(time * 7.5 + i) * 0.018,
        v.z,
      );
      v.group.rotation.y = (v.isOncoming ? Math.PI : 0) + curveYaw;
      v.group.rotation.z = Math.sin(time * 2.1 + i) * 0.012 - curvature * 0.025;

      const wheelSpin = (v.isOncoming ? -1 : 1) * (speedMps * 0.8) * safeDt;
      for (const w of v.wheels) {
        w.rotation.x += wheelSpin;
      }

      if (v.isOncoming && !v.hasHonkedThisPass && v.z > -18 && v.z < -4) {
        v.hasHonkedThisPass = true;
        passedOncomingTruck = true;
      }
    }

    return { passedOncomingTruck };
  };

  const dispose = () => {
    beamTex.dispose();
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
  };

  return {
    group,
    speedKmh: 74,
    update,
    dispose,
  };
}
