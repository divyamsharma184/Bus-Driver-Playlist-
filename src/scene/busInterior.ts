import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';

export interface BusInteriorHandle {
  group: THREE.Group;
  steeringWheel: THREE.Group;
  gearLever: THREE.Group;
  volumeKnob: THREE.Mesh;
  reelLeft: THREE.Mesh;
  reelRight: THREE.Mesh;
  vuBars: THREE.Mesh[];
  garlandGroup: THREE.Group;
  tasselGroup: THREE.Group;
  wiperLeft: THREE.Group;
  wiperRight: THREE.Group;
  speakerLeft: THREE.Group;
  speakerRight: THREE.Group;
  dustPoints: THREE.Points;
  stereoHitbox: THREE.Mesh;
  shrineLight: THREE.PointLight;
  update: (
    time: number,
    dt: number,
    steerAngle: number,
    audioLevels: number[],
    audioEnergy: number,
    volumeFraction: number,
    roadBounce: number,
    isPlaying: boolean,
  ) => void;
  dispose: () => void;
}

export function createBusInterior(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): BusInteriorHandle {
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

  // --- Calibrated PBR Materials with Procedural Texture Detail ---
  const creamMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9cbb5,
      roughness: 0.44,
      metalness: 0.26,
    }),
  );
  const cabinWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cabinWallMap,
      roughness: 0.46,
      metalness: 0.28,
    }),
  );
  const roadwaysBlueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a4773,
      roughness: 0.38,
      metalness: 0.32,
    }),
  );
  const dashVinylMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.dashVinylMap,
      roughness: 0.78,
      metalness: 0.08,
    }),
  );
  const darkDashMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d1a19,
      roughness: 0.84,
      metalness: 0.08,
    }),
  );
  const rubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x141313,
      roughness: 0.92,
      metalness: 0.02,
    }),
  );
  const chromeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xdde3e9,
      roughness: 0.14,
      metalness: 0.96,
      clearcoat: 0.65,
    }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdca542,
      roughness: 0.22,
      metalness: 0.9,
    }),
  );
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262220,
      roughness: 0.9,
      metalness: 0.12,
    }),
  );
  const bonnetMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.bonnetCarpetMap,
      roughness: 0.86,
      metalness: 0.04,
    }),
  );
  const rexineMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.seatRexineMap,
      roughness: 0.56,
      metalness: 0.06,
    }),
  );
  const curtainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7c2024,
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  const windshieldGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xdff2ec,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: isSoftwareGl ? 0.11 : 0.15,
      depthWrite: false,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    }),
  );

  // ============================================================================
  // 1. FLOOR, SCULPTED BULKHEAD, TEXTURED DASHBOARD & ENGINE BONNET
  // ============================================================================
  const floor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.56, 0.08, 4.6)), floorMat);
  floor.position.set(0, 0.9, -0.35);
  floor.receiveShadow = true;
  group.add(floor);

  // Aluminum tread strips along the bus center aisle floor
  for (let i = 0; i < 4; i++) {
    const strip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.025, 0.008, 2.2)),
      chromeMat,
    );
    strip.position.set(-0.22 + i * 0.14, 0.945, -0.2);
    group.add(strip);
  }

  // Front lower bulkhead with painted roadways stripes & rivets
  const frontBulkhead = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.56, 0.84, 0.14)),
    cabinWallMat,
  );
  frontBulkhead.position.set(0, 1.34, -2.38);
  frontBulkhead.receiveShadow = true;
  group.add(frontBulkhead);

  // Contoured Dashboard Shelf with padded black vinyl top & roadways switch console
  const dashBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.48, 0.24, 0.56)),
    darkDashMat,
  );
  dashBase.position.set(0, 1.66, -2.14);
  dashBase.castShadow = true;
  dashBase.receiveShadow = true;
  group.add(dashBase);

  // Textured switch console face (FAN, WIPER, CABIN, FOG, HAZ rocker switches)
  const switchConsole = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.74, 0.2)),
    dashVinylMat,
  );
  switchConsole.position.set(0.16, 1.67, -1.855);
  switchConsole.rotation.x = -0.18;
  group.add(switchConsole);

  // Rounded padded front dash lip
  const dashLip = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 2.46, 14)),
    darkDashMat,
  );
  dashLip.rotation.z = Math.PI / 2;
  dashLip.position.set(0, 1.77, -1.87);
  group.add(dashLip);

  // Raised instrument binnacle cowl on driver side (right)
  const cowl = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.68, 0.22, 0.34)),
    darkDashMat,
  );
  cowl.position.set(0.62, 1.84, -2.14);
  cowl.rotation.x = 0.18;
  group.add(cowl);

  // Glowing analog speedometer & air-pressure gauge cluster
  const gaugeMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.gaugeClusterMap,
      emissiveMap: textures.gaugeClusterMap,
      emissive: new THREE.Color(0xffaa44),
      emissiveIntensity: 0.78,
      roughness: 0.28,
      metalness: 0.1,
    }),
  );
  const gaugePanel = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.58, 0.2)), gaugeMat);
  gaugePanel.position.set(0.62, 1.82, -1.965);
  gaugePanel.rotation.x = -0.22;
  group.add(gaugePanel);

  // Quilted Engine Bonnet Hump with beveled top cushion & brass trim
  const bonnetGroup = new THREE.Group();
  const bonnetBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.68, 0.68, 1.05)),
    bonnetMat,
  );
  bonnetBody.position.set(-0.02, 1.28, -1.76);
  bonnetBody.castShadow = true;
  bonnetBody.receiveShadow = true;
  bonnetGroup.add(bonnetBody);

  const bonnetTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.7, 0.08, 1.08)),
    bonnetMat,
  );
  bonnetTop.position.set(-0.02, 1.63, -1.76);
  bonnetGroup.add(bonnetTop);

  const bonnetTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.71, 0.022, 1.09)),
    brassMat,
  );
  bonnetTrim.position.set(-0.02, 1.59, -1.76);
  bonnetGroup.add(bonnetTrim);
  group.add(bonnetGroup);

  // ============================================================================
  // 2. FRONT WINDSHIELD, SCULPTED A-PILLARS, EXTERIOR WING MIRRORS & WIPERS
  // ============================================================================
  // Sculpted rounded A-pillars (cylinder + inner trim flange)
  for (const px of [-1.22, 1.22]) {
    const pillar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.058, 0.068, 1.4, 14)),
      creamMetalMat,
    );
    pillar.position.set(px, 2.38, -2.31);
    pillar.rotation.x = -0.09;
    group.add(pillar);

    // Interior black rubber windshield trim along pillar
    const trim = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.032, 1.36, 0.045)),
      rubberMat,
    );
    trim.position.set(px + (px < 0 ? 0.045 : -0.045), 2.38, -2.34);
    trim.rotation.x = -0.09;
    group.add(trim);
  }

  // Authentic Exterior Roadways Side-View Wing Mirrors visible outside both front corners!
  for (const side of [-1, 1]) {
    const mirrorArmCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 1.26, 2.74, -2.36),
      new THREE.Vector3(side * 1.48, 2.72, -2.52),
      new THREE.Vector3(side * 1.48, 2.26, -2.52),
      new THREE.Vector3(side * 1.26, 2.18, -2.38),
    ]);
    const mirrorArm = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(mirrorArmCurve, 20, 0.014, 8, false)),
      darkDashMat,
    );
    group.add(mirrorArm);

    const wingMirrorBody = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.17, 0.34, 0.045)),
      darkDashMat,
    );
    wingMirrorBody.position.set(side * 1.49, 2.48, -2.52);
    wingMirrorBody.rotation.y = side * -0.35;
    group.add(wingMirrorBody);

    const wingMirrorGlass = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.145, 0.31)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5df, roughness: 0.05, metalness: 0.96 })),
    );
    wingMirrorGlass.position.set(side * 1.478, 2.48, -2.495);
    wingMirrorGlass.rotation.y = side * -0.35;
    group.add(wingMirrorGlass);
  }

  // Center split windshield mullion + thick black rubber seal
  const centerMullion = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.064, 1.36, 0.09)),
    rubberMat,
  );
  centerMullion.position.set(0, 2.38, -2.34);
  centerMullion.rotation.x = -0.09;
  group.add(centerMullion);

  const bottomSeal = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.44, 0.052, 0.085)),
    rubberMat,
  );
  bottomSeal.position.set(0, 1.75, -2.37);
  group.add(bottomSeal);

  const upperHeader = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.54, 0.34, 0.22)),
    creamMetalMat,
  );
  upperHeader.position.set(0, 3.12, -2.2);
  group.add(upperHeader);

  const sunBannerMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.sunBannerMap,
      roughness: 0.28,
      metalness: 0.1,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    }),
  );
  const sunBanner = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.36, 0.28)),
    sunBannerMat,
  );
  sunBanner.position.set(0, 2.86, -2.26);
  sunBanner.rotation.x = -0.09;
  sunBanner.renderOrder = 2;
  group.add(sunBanner);

  const frontGlass = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.36, 1.24)),
    windshieldGlassMat,
  );
  frontGlass.position.set(0, 2.36, -2.32);
  frontGlass.rotation.x = -0.09;
  frontGlass.renderOrder = 3;
  group.add(frontGlass);

  // Twin Exterior Windshield Wipers
  const createWiper = (pivotX: number): THREE.Group => {
    const wg = new THREE.Group();
    wg.position.set(pivotX, 1.74, -2.41);
    const arm = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.022, 0.52, 0.02)),
      rubberMat,
    );
    arm.position.set(0, 0.25, 0);
    wg.add(arm);
    const blade = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.026, 0.44, 0.022)),
      rubberMat,
    );
    blade.position.set(0.04, 0.48, 0.005);
    blade.rotation.z = -0.18;
    wg.add(blade);
    return wg;
  };
  const wiperLeft = createWiper(-0.62);
  wiperLeft.rotation.z = 1.24;
  group.add(wiperLeft);

  const wiperRight = createWiper(0.56);
  wiperRight.rotation.z = 1.28;
  group.add(wiperRight);

  // ============================================================================
  // 3. MINI SPINNING CHROME-CAGE CABIN FAN (ICONIC INDIAN BUS DRIVER DETAIL!)
  // ============================================================================
  const fanGroup = new THREE.Group();
  fanGroup.position.set(1.06, 2.74, -2.06);
  fanGroup.rotation.set(0.24, -0.52, 0);

  const fanStem = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.012, 0.016, 0.14, 10)),
    darkDashMat,
  );
  fanStem.position.set(0.06, 0.08, -0.04);
  fanStem.rotation.z = 0.65;
  fanGroup.add(fanStem);

  const fanMotor = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.036, 0.032, 0.075, 14)),
    roadwaysBlueMat,
  );
  fanMotor.rotation.x = Math.PI / 2;
  fanMotor.position.z = -0.03;
  fanGroup.add(fanMotor);

  // Chrome wire safety cage
  const fanRingOuter = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.115, 0.005, 8, 28)),
    chromeMat,
  );
  fanGroup.add(fanRingOuter);
  const fanRingInner = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.06, 0.0035, 8, 20)),
    chromeMat,
  );
  fanRingInner.position.z = 0.018;
  fanGroup.add(fanRingInner);

  // Spinning 3-blade rotor
  const fanBlades = new THREE.Group();
  fanBlades.position.z = 0.008;
  for (let b = 0; b < 3; b++) {
    const blade = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.032, 0.095, 0.004)),
      chromeMat,
    );
    const ang = (b * Math.PI * 2) / 3;
    blade.position.set(Math.cos(ang) * 0.048, Math.sin(ang) * 0.048, 0);
    blade.rotation.z = ang - Math.PI / 2;
    blade.rotation.x = 0.28;
    fanBlades.add(blade);
  }
  fanGroup.add(fanBlades);
  group.add(fanGroup);

  // ============================================================================
  // 4. TEXTURED SIDE WALLS, SLIDING BUS WINDOWS, CURTAIN & CURVED ROOF
  // ============================================================================
  const leftLowerWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.09, 0.94, 4.4)),
    cabinWallMat,
  );
  leftLowerWall.position.set(-1.26, 1.38, -0.3);
  group.add(leftLowerWall);

  const leftSill = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.15, 0.06, 4.4)),
    creamMetalMat,
  );
  leftSill.position.set(-1.24, 1.86, -0.3);
  group.add(leftSill);

  const rightLowerWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.09, 0.94, 4.4)),
    cabinWallMat,
  );
  rightLowerWall.position.set(1.26, 1.38, -0.3);
  group.add(rightLowerWall);

  const sidePillarZ = [-1.42, -0.42, 0.62, 1.55];
  for (const pz of sidePillarZ) {
    const lp = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.09, 1.18, 0.11)),
      creamMetalMat,
    );
    lp.position.set(-1.25, 2.45, pz);
    group.add(lp);

    const rp = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.09, 1.18, 0.11)),
      creamMetalMat,
    );
    rp.position.set(1.25, 2.45, pz);
    group.add(rp);
  }

  // Horizontal aluminum sliding-window middle rail & stainless passenger safety guard bars
  for (const barY of [2.03, 2.17]) {
    const guardBar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 3.6, 10)),
      chromeMat,
    );
    guardBar.rotation.x = Math.PI / 2;
    guardBar.position.set(-1.21, barY, -0.35);
    group.add(guardBar);
  }

  // Half-open tinted sliding window glass pane on left side
  const leftWindowPane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.92, 0.96)),
    windshieldGlassMat,
  );
  leftWindowPane.rotation.y = Math.PI / 2;
  leftWindowPane.position.set(-1.23, 2.42, -1.85);
  group.add(leftWindowPane);

  // Subtle fluttering maroon cloth window curtain tucked beside the left pillar!
  const curtainGroup = new THREE.Group();
  curtainGroup.position.set(-1.19, 2.86, -1.36);
  const curtainPanel = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.24, 0.94, 4, 8)),
    curtainMat,
  );
  curtainPanel.rotation.y = Math.PI / 2 + 0.18;
  curtainPanel.position.set(0.03, -0.46, 0.06);
  curtainGroup.add(curtainPanel);
  group.add(curtainGroup);

  const leftTopRail = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.12, 0.24, 4.5)),
    creamMetalMat,
  );
  leftTopRail.position.set(-1.23, 3.04, -0.25);
  group.add(leftTopRail);

  const rightTopRail = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.12, 0.24, 4.5)),
    creamMetalMat,
  );
  rightTopRail.position.set(1.23, 3.04, -0.25);
  group.add(rightTopRail);

  // Curved Bus Ceiling + Structural Ribs
  const roofGeo = trackGeo(
    new THREE.CylinderGeometry(1.38, 1.38, 4.6, 24, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
  );
  const roofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2d6c1,
      roughness: 0.68,
      metalness: 0.1,
      side: THREE.BackSide,
    }),
  );
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.rotation.x = Math.PI / 2;
  roof.rotation.y = Math.PI;
  roof.position.set(0, 2.02, -0.25);
  group.add(roof);

  for (const rz of [-1.75, -0.95, -0.15, 0.65]) {
    const rib = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.25, 0.022, 8, 24, Math.PI * 0.72)),
      creamMetalMat,
    );
    rib.rotation.z = Math.PI * 0.14;
    rib.position.set(0, 2.12, rz);
    group.add(rib);
  }

  // Warm Overhead Cabin Tube Light
  const tubeFixture = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.12, 0.04, 0.78)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff0d4,
        emissive: new THREE.Color(0xffbe6b),
        emissiveIntensity: 1.6,
        roughness: 0.3,
      }),
    ),
  );
  tubeFixture.position.set(0, 3.31, -1.12);
  group.add(tubeFixture);

  // Overhead Aluminum Luggage Rack Rail on Left + Slats
  const rackRod = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 3.1, 10)),
    chromeMat,
  );
  rackRod.rotation.x = Math.PI / 2;
  rackRod.position.set(-0.88, 2.94, -0.2);
  group.add(rackRod);

  const rackShelf = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.32, 0.015, 3.0)),
    creamMetalMat,
  );
  rackShelf.position.set(-1.05, 2.93, -0.2);
  group.add(rackShelf);

  const noticeMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.busNoticeMap,
      roughness: 0.45,
      metalness: 0.12,
    }),
  );
  const noticePlaque = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.76, 0.19)),
    noticeMat,
  );
  noticePlaque.position.set(-0.68, 3.1, -2.08);
  group.add(noticePlaque);

  // ============================================================================
  // 5. SCULPTED BENT-TUBE PASSENGER GRAB-RAIL & MODESTY PARTITION
  // ============================================================================
  const grabGroup = new THREE.Group();
  const grabCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.22, 1.66, -1.06),
    new THREE.Vector3(-0.42, 1.66, -1.06),
    new THREE.Vector3(-0.28, 1.62, -1.06),
    new THREE.Vector3(-0.27, 0.94, -1.06),
  ]);
  const bentGrabRail = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(grabCurve, 28, 0.019, 12, false)),
    chromeMat,
  );
  grabGroup.add(bentGrabRail);

  // Blue padded foam forearm grip sleeve on horizontal passenger grab bar
  const foamGrip = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.56, 14)),
    rexineMat,
  );
  foamGrip.rotation.z = Math.PI / 2;
  foamGrip.position.set(-0.78, 1.66, -1.06);
  grabGroup.add(foamGrip);

  // Full vertical stanchion pole rising to ceiling
  const vertPost = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 2.34, 14)),
    chromeMat,
  );
  vertPost.position.set(-0.27, 2.08, -1.06);
  grabGroup.add(vertPost);

  // Modesty panel below passenger grab-rail
  const modestyPanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.92, 0.56, 0.035)),
    cabinWallMat,
  );
  modestyPanel.position.set(-0.74, 1.32, -1.06);
  grabGroup.add(modestyPanel);

  // Neighboring front-seat rexine back on bottom-left
  const neighborSeatBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.46, 0.62, 0.09)),
    rexineMat,
  );
  neighborSeatBack.position.set(-0.96, 1.54, -0.35);
  grabGroup.add(neighborSeatBack);
  group.add(grabGroup);

  // ============================================================================
  // 6. STEERING COLUMN, LARGE TILTED BUS STEERING WHEEL & TALL GEAR LEVER
  // ============================================================================
  const steerColumn = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.038, 0.046, 0.88, 16)),
    darkDashMat,
  );
  steerColumn.position.set(0.62, 1.34, -1.96);
  steerColumn.rotation.x = 0.42;
  group.add(steerColumn);

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0.62, 1.72, -1.8);
  steeringWheel.rotation.x = -1.08;

  const rim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.255, 0.022, 14, 36)),
    rubberMat,
  );
  steeringWheel.add(rim);

  const wrapMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb8291e, roughness: 0.85, metalness: 0.02 }),
  );
  for (const ang of [0.35, -0.35, Math.PI - 0.35, Math.PI + 0.35]) {
    const wrap = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.255, 0.025, 10, 12, 0.42)),
      wrapMat,
    );
    wrap.rotation.z = ang;
    steeringWheel.add(wrap);
  }

  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.038, 0.24, 0.018)),
      darkDashMat,
    );
    const a = (i * Math.PI * 2) / 3 + Math.PI / 6;
    spoke.position.set(Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0);
    spoke.rotation.z = a - Math.PI / 2;
    steeringWheel.add(spoke);
  }
  const hornBoss = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.068, 0.072, 0.035, 20)),
    darkDashMat,
  );
  hornBoss.rotation.x = Math.PI / 2;
  steeringWheel.add(hornBoss);
  const hornRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.048, 0.005, 8, 24)),
    chromeMat,
  );
  hornRing.position.z = 0.019;
  steeringWheel.add(hornRing);
  group.add(steeringWheel);

  // Tall Chrome Gear Lever
  const gearLever = new THREE.Group();
  gearLever.position.set(0.22, 0.96, -1.52);
  const gearBoot = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.075, 0.14, 14)),
    rubberMat,
  );
  gearBoot.position.y = 0.07;
  gearLever.add(gearBoot);

  const gearRod = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.011, 0.014, 0.62, 12)),
    chromeMat,
  );
  gearRod.position.set(0.03, 0.36, -0.02);
  gearRod.rotation.z = -0.11;
  gearLever.add(gearRod);

  const gearKnob = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.034, 16, 16)),
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xd63031,
        roughness: 0.16,
        metalness: 0.1,
        clearcoat: 1.0,
      }),
    ),
  );
  gearKnob.position.set(0.065, 0.67, -0.02);
  gearLever.add(gearKnob);
  group.add(gearLever);

  // ============================================================================
  // 7. VINTAGE CASSETTE STEREO DECK (CENTER DASH) + LIVE VU METERS & REELS
  // ============================================================================
  const stereoGroup = new THREE.Group();
  stereoGroup.position.set(0.04, 1.88, -2.08);
  stereoGroup.rotation.y = -0.14;

  const stereoBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.44, 0.17, 0.24)),
    darkDashMat,
  );
  stereoBody.castShadow = true;
  stereoGroup.add(stereoBody);

  const faceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cassetteDeckMap,
      roughness: 0.34,
      metalness: 0.62,
    }),
  );
  const stereoFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.42, 0.155)),
    faceMat,
  );
  stereoFace.position.z = 0.121;
  stereoGroup.add(stereoFace);

  const reelGeo = trackGeo(new THREE.CylinderGeometry(0.017, 0.017, 0.006, 12));
  const reelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1ece2, roughness: 0.45, metalness: 0.2 }),
  );
  const reelLeft = new THREE.Mesh(reelGeo, reelMat);
  reelLeft.rotation.x = Math.PI / 2;
  reelLeft.position.set(-0.115, -0.015, 0.122);
  stereoGroup.add(reelLeft);

  const reelRight = new THREE.Mesh(reelGeo, reelMat);
  reelRight.rotation.x = Math.PI / 2;
  reelRight.position.set(-0.045, -0.015, 0.122);
  stereoGroup.add(reelRight);

  const volumeKnob = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.022, 0.024, 0.026, 20)),
    chromeMat,
  );
  volumeKnob.rotation.x = Math.PI / 2;
  volumeKnob.position.set(0.178, -0.01, 0.132);
  const knobTick = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.004, 0.006, 0.015)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xff6b35 })),
  );
  knobTick.position.set(0, 0.014, 0.008);
  volumeKnob.add(knobTick);
  stereoGroup.add(volumeKnob);

  const vuBars: THREE.Mesh[] = [];
  const vuGeo = trackGeo(new THREE.BoxGeometry(0.014, 0.024, 0.008));
  for (let i = 0; i < 8; i++) {
    const isPeak = i >= 6;
    const barMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isPeak ? 0xff4d2e : 0xffb340,
        emissive: new THREE.Color(isPeak ? 0xff3b1f : 0xff9f2e),
        emissiveIntensity: 1.6,
        roughness: 0.2,
      }),
    );
    const bar = new THREE.Mesh(vuGeo, barMat);
    bar.position.set(-0.14 + i * 0.022, 0.092, 0.116);
    stereoGroup.add(bar);
    vuBars.push(bar);
  }

  const stereoHitbox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.56, 0.28, 0.34)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  stereoHitbox.userData.interactive = 'stereo';
  stereoGroup.add(stereoHitbox);
  group.add(stereoGroup);

  // ============================================================================
  // 8. DASHBOARD BRASS SHRINE, MARIGOLD FLOWERS & WARM AMBER DIYA GLOW
  // ============================================================================
  const shrineGroup = new THREE.Group();
  shrineGroup.position.set(-0.46, 1.79, -2.08);
  shrineGroup.rotation.y = 0.16;

  const pedestal = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.18, 0.032, 0.14)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x4e2214, roughness: 0.52, metalness: 0.1 })),
  );
  shrineGroup.add(pedestal);

  const idolBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.042, 0.052, 0.028, 16)),
    brassMat,
  );
  idolBase.position.y = 0.028;
  shrineGroup.add(idolBase);

  const idolBody = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.036, 16, 14)),
    brassMat,
  );
  idolBody.scale.set(1, 1.15, 0.85);
  idolBody.position.y = 0.068;
  shrineGroup.add(idolBody);

  const idolHead = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.024, 14, 14)),
    brassMat,
  );
  idolHead.position.y = 0.114;
  shrineGroup.add(idolHead);

  const idolCrown = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.02, 0.036, 12)),
    brassMat,
  );
  idolCrown.position.y = 0.148;
  shrineGroup.add(idolCrown);

  const idolHalo = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.058, 0.007, 8, 24, Math.PI * 1.15)),
    brassMat,
  );
  idolHalo.position.set(0, 0.088, -0.022);
  idolHalo.rotation.z = -Math.PI * 0.075;
  shrineGroup.add(idolHalo);

  const marigoldOrange = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xff7f11, roughness: 0.78 }),
  );
  const marigoldYellow = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffbe26, roughness: 0.78 }),
  );
  const leafGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2d6a32, roughness: 0.72 }),
  );
  for (let i = 0; i < 4; i++) {
    const fl = new THREE.Mesh(
      trackGeo(new THREE.DodecahedronGeometry(0.017, 1)),
      i % 2 === 0 ? marigoldOrange : marigoldYellow,
    );
    fl.position.set(-0.058 + i * 0.038, 0.026, 0.048);
    shrineGroup.add(fl);
  }

  const diyaGlow = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.011, 10, 10)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffd27d,
        emissive: new THREE.Color(0xff7b1a),
        emissiveIntensity: 3.2,
      }),
    ),
  );
  diyaGlow.position.set(0.068, 0.032, 0.036);
  shrineGroup.add(diyaGlow);

  const shrineLight = new THREE.PointLight(0xff8c2b, 0.85, 1.8, 2);
  shrineLight.position.set(0.068, 0.075, 0.05);
  shrineGroup.add(shrineLight);
  group.add(shrineGroup);

  // ============================================================================
  // 9. SWAYING MARIGOLD GARLAND, NIMBU-MIRCHI, REARVIEW MIRROR & SPEAKERS
  // ============================================================================
  const garlandGroup = new THREE.Group();
  garlandGroup.position.set(0, 2.74, -2.18);
  const flowerGeo = trackGeo(new THREE.DodecahedronGeometry(0.034, 1));
  const numFlowers = 25;
  for (let i = 0; i < numFlowers; i++) {
    const t = i / (numFlowers - 1);
    const x = THREE.MathUtils.lerp(-1.08, 1.08, t);
    const localT = t < 0.5 ? t * 2 : (t - 0.5) * 2;
    const swag = Math.sin(localT * Math.PI) * 0.16;
    const flower = new THREE.Mesh(
      flowerGeo,
      i % 3 === 0 ? marigoldYellow : marigoldOrange,
    );
    flower.position.set(x, -swag, 0);
    flower.scale.setScalar(0.85 + Math.sin(i * 1.7) * 0.16);
    garlandGroup.add(flower);

    // Small mango-leaf toran accents between marigold blooms
    if (i % 4 === 2) {
      const leaf = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(0.018, 0.06, 5)),
        leafGreenMat,
      );
      leaf.rotation.z = Math.PI;
      leaf.position.set(x, -swag - 0.045, 0);
      garlandGroup.add(leaf);
    }
  }
  group.add(garlandGroup);

  // Interior Rearview Mirror + Swaying Brass Bell & Authentic Nimbu-Mirchi!
  const mirrorMount = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.16, 8)),
    darkDashMat,
  );
  mirrorMount.position.set(0.06, 2.94, -2.15);
  group.add(mirrorMount);

  const mirrorHousing = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.32, 0.11, 0.028)),
    darkDashMat,
  );
  mirrorHousing.position.set(0.06, 2.84, -2.14);
  mirrorHousing.rotation.y = -0.12;
  group.add(mirrorHousing);

  const mirrorGlass = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.295, 0.088)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd8dce0,
        roughness: 0.04,
        metalness: 0.98,
      }),
    ),
  );
  mirrorGlass.position.set(0.06, 2.84, -2.124);
  mirrorGlass.rotation.y = -0.12;
  group.add(mirrorGlass);

  const tasselGroup = new THREE.Group();
  tasselGroup.position.set(0.06, 2.78, -2.14);
  const cord = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0025, 0.0025, 0.24, 6)),
    brassMat,
  );
  cord.position.y = -0.12;
  tasselGroup.add(cord);

  // Authentic yellow lemon (Nimbu) + stacked green chilies (Mirchi)
  const nimbu = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.022, 12, 12)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf4d03f, roughness: 0.55 })),
  );
  nimbu.scale.set(0.95, 1.12, 0.95);
  nimbu.position.y = -0.09;
  tasselGroup.add(nimbu);

  const mirchiGeo = trackGeo(new THREE.ConeGeometry(0.008, 0.055, 8));
  for (let m = 0; m < 4; m++) {
    const mirchi = new THREE.Mesh(mirchiGeo, leafGreenMat);
    mirchi.position.set(m % 2 === 0 ? 0.01 : -0.01, -0.145 - m * 0.022, 0);
    mirchi.rotation.z = m % 2 === 0 ? 1.25 : -1.25;
    tasselGroup.add(mirchi);
  }

  const bell = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.018, 0.032, 14)),
    brassMat,
  );
  bell.position.y = -0.245;
  tasselGroup.add(bell);
  group.add(tasselGroup);

  // Twin Vintage Overhead Cabin Speakers
  const createOverheadSpeaker = (x: number, rotY: number): THREE.Group => {
    const sg = new THREE.Group();
    sg.position.set(x, 3.06, -2.05);
    sg.rotation.set(0.26, rotY, 0);
    const box = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.28, 0.17, 0.16)),
      darkDashMat,
    );
    sg.add(box);
    const grille = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.064, 0.064, 0.015, 20)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.55, metalness: 0.7 })),
    );
    grille.rotation.x = Math.PI / 2;
    grille.position.z = 0.08;
    sg.add(grille);
    const chromeTrim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.066, 0.005, 8, 24)),
      chromeMat,
    );
    chromeTrim.position.z = 0.086;
    sg.add(chromeTrim);
    return sg;
  };
  const speakerLeft = createOverheadSpeaker(-0.96, 0.24);
  const speakerRight = createOverheadSpeaker(0.96, -0.24);
  group.add(speakerLeft, speakerRight);

  // ============================================================================
  // 10. SUNLIT GOLDEN CABIN DUST MOTES
  // ============================================================================
  const dustCount = 90;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustBase = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const x = THREE.MathUtils.randFloat(-1.12, 1.05);
    const y = THREE.MathUtils.randFloat(1.35, 2.95);
    const z = THREE.MathUtils.randFloat(-2.15, -0.25);
    dustPositions[i * 3] = x;
    dustPositions[i * 3 + 1] = y;
    dustPositions[i * 3 + 2] = z;
    dustBase[i * 3] = x;
    dustBase[i * 3 + 1] = y;
    dustBase[i * 3 + 2] = z;
  }
  const dustGeo = trackGeo(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = trackMat(
    new THREE.PointsMaterial({
      map: textures.dustSpriteMap,
      size: 0.032,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  group.add(dustPoints);

  let tasselAngleZ = 0;
  let tasselVelZ = 0;
  let smoothKnobAngle = 0;

  const update = (
    time: number,
    dt: number,
    steerAngle: number,
    audioLevels: number[],
    audioEnergy: number,
    volumeFraction: number,
    roadBounce: number,
    isPlaying: boolean,
  ) => {
    steeringWheel.rotation.z = steerAngle + Math.sin(time * 28) * 0.004;

    // Spin classic dashboard cabin fan!
    fanBlades.rotation.z -= dt * 22;

    // Gentle highway wind flutter on left window curtain
    curtainGroup.rotation.z = Math.sin(time * 7.5) * 0.07 + 0.06;
    curtainGroup.rotation.x = Math.cos(time * 5.2) * 0.04;

    gearLever.rotation.x = Math.sin(time * 31) * 0.008;
    gearLever.rotation.z = Math.cos(time * 27) * 0.008;

    if (isPlaying) {
      reelLeft.rotation.y += dt * 3.6;
      reelRight.rotation.y += dt * 2.8;
    }

    const targetKnobAngle = -volumeFraction * Math.PI * 1.4;
    smoothKnobAngle = THREE.MathUtils.damp(smoothKnobAngle, targetKnobAngle, 8, dt);
    volumeKnob.rotation.y = smoothKnobAngle;

    for (let i = 0; i < vuBars.length; i++) {
      const level = audioLevels[i] ?? 0.05;
      const sy = 0.25 + level * 1.65;
      vuBars[i].scale.y = THREE.MathUtils.damp(vuBars[i].scale.y, sy, 16, dt);
      const mat = vuBars[i].material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 0.4 + level * 2.4;
    }

    const beatScale = 1 + audioEnergy * 0.04;
    speakerLeft.scale.setScalar(beatScale);
    speakerRight.scale.setScalar(beatScale);

    const force = -steerAngle * 0.45 + Math.sin(time * 2.4) * 0.09 + roadBounce * 3.5;
    const accel = -18.0 * tasselAngleZ - 2.6 * tasselVelZ + force;
    tasselVelZ += accel * Math.min(dt, 0.05);
    tasselAngleZ += tasselVelZ * Math.min(dt, 0.05);
    tasselGroup.rotation.z = THREE.MathUtils.clamp(tasselAngleZ, -0.45, 0.45);
    tasselGroup.rotation.x = Math.sin(time * 3.1) * 0.06 + roadBounce * 1.8;

    garlandGroup.rotation.x = Math.sin(time * 3.5) * 0.035 + roadBounce * 1.1;
    garlandGroup.rotation.z = tasselAngleZ * 0.12;

    shrineLight.intensity = 0.82 + Math.sin(time * 9.5) * 0.08 + Math.cos(time * 14.3) * 0.05;

    const posAttr = dustGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < dustCount; i++) {
      const bx = dustBase[i * 3];
      const by = dustBase[i * 3 + 1];
      const bz = dustBase[i * 3 + 2];
      posAttr.setXYZ(
        i,
        bx + Math.sin(time * 0.45 + i * 1.3) * 0.08,
        by + Math.cos(time * 0.38 + i * 0.9) * 0.06,
        bz + Math.sin(time * 0.3 + i * 2.1) * 0.05,
      );
    }
    posAttr.needsUpdate = true;
  };

  const dispose = () => {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
  };

  return {
    group,
    steeringWheel,
    gearLever,
    volumeKnob,
    reelLeft,
    reelRight,
    vuBars,
    garlandGroup,
    tasselGroup,
    wiperLeft,
    wiperRight,
    speakerLeft,
    speakerRight,
    dustPoints,
    stereoHitbox,
    shrineLight,
    update,
    dispose,
  };
}
