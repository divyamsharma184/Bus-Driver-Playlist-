import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';

export interface BusDriverHandle {
  group: THREE.Group;
  hitbox: THREE.Mesh;
  triggerStereoInteraction: () => void;
  update: (
    time: number,
    dt: number,
    steerAngle: number,
    audioEnergy: number,
    roadBounce: number,
  ) => void;
  dispose: () => void;
}

// Reusable zero-GC scratch math objects for exact 2-bone analytical arm IK
const _vToTarget = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vPole = new THREE.Vector3();
const _vPerp = new THREE.Vector3();
const _vElbow = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _vBoneDir = new THREE.Vector3();
const _vUp = new THREE.Vector3(0, 1, 0);
const _vTargetL = new THREE.Vector3();
const _vTargetR = new THREE.Vector3();
const _vWheelLocal = new THREE.Vector3();
const _vGearTarget = new THREE.Vector3();
const _vStereoTarget = new THREE.Vector3();
const _vLeftWheelTarget = new THREE.Vector3();

// Steering wheel geometry constants in BusRoot space (matches busInterior.ts)
const WHEEL_CENTER = new THREE.Vector3(0.62, 1.72, -1.8);
const WHEEL_EULER = new THREE.Euler(-1.08, 0, 0, 'XYZ');
const WHEEL_RADIUS = 0.255;

/**
 * Exact 2-bone analytical Inverse Kinematics solver:
 * Computes elbow world position given shoulder, hand target, bone lengths, and pole hint.
 */
function solveElbowPosition(
  shoulder: THREE.Vector3,
  target: THREE.Vector3,
  lenUpper: number,
  lenLower: number,
  poleDir: THREE.Vector3,
  outElbow: THREE.Vector3,
): void {
  _vToTarget.subVectors(target, shoulder);
  const rawDist = _vToTarget.length();
  const maxReach = (lenUpper + lenLower) * 0.985;
  const minReach = Math.abs(lenUpper - lenLower) + 0.04;
  const dist = THREE.MathUtils.clamp(rawDist, minReach, maxReach);

  _vDir.copy(_vToTarget).divideScalar(Math.max(rawDist, 0.0001));

  // Law of cosines for distance along shoulder->target to elbow projection
  const cosA = THREE.MathUtils.clamp(
    (lenUpper * lenUpper + dist * dist - lenLower * lenLower) / (2 * lenUpper * dist),
    -1,
    1,
  );
  const along = lenUpper * cosA;
  const height = Math.sqrt(Math.max(0.0001, lenUpper * lenUpper - along * along));

  // Orthogonalize pole vector against bone direction
  _vPole.copy(poleDir).normalize();
  const dot = _vPole.dot(_vDir);
  _vPerp.copy(_vPole).addScaledVector(_vDir, -dot);
  if (_vPerp.lengthSq() < 0.0001) {
    _vPerp.set(0, -1, 0);
  } else {
    _vPerp.normalize();
  }

  outElbow
    .copy(shoulder)
    .addScaledVector(_vDir, along)
    .addScaledVector(_vPerp, height);
}

/**
 * Aligns a bone mesh whose local +Y runs from -length/2 to +length/2 cleanly between two points.
 */
function orientBoneSegment(
  mesh: THREE.Object3D,
  start: THREE.Vector3,
  end: THREE.Vector3,
): void {
  _vMid.addVectors(start, end).multiplyScalar(0.5);
  mesh.position.copy(_vMid);
  _vBoneDir.subVectors(end, start).normalize();
  mesh.quaternion.setFromUnitVectors(_vUp, _vBoneDir);
}

export function createBusDriver(textures: ProceduralTextureSet): BusDriverHandle {
  const group = new THREE.Group();
  // Right-Hand Drive Indian roadways driver seat position (in busRoot space)
  group.position.set(0.62, 0.94, -1.24);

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

  // --- Rich Calibrated Character Materials ---
  const khakiShirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.khakiFabricMap,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const khakiCuffMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9b825c,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const undershirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe9e2d6,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const trouserMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x625138,
      roughness: 0.9,
      metalness: 0.02,
    }),
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8e5c3e,
      roughness: 0.62,
      metalness: 0.03,
    }),
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x191513,
      roughness: 0.84,
      metalness: 0.04,
    }),
  );
  const saltPepperHairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2f2b29,
      roughness: 0.82,
      metalness: 0.05,
    }),
  );
  const gamchaMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.gamchaMap,
      roughness: 0.94,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  const goldFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9ad4e,
      roughness: 0.22,
      metalness: 0.92,
    }),
  );
  const aviatorLensMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x171412,
      roughness: 0.1,
      metalness: 0.4,
      clearcoat: 1.0,
    }),
  );
  const watchSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd0d6dc,
      roughness: 0.22,
      metalness: 0.92,
    }),
  );
  const seatVinylMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x221d1a,
      roughness: 0.65,
      metalness: 0.08,
    }),
  );
  const beadSeatMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.beadSeatMap,
      roughness: 0.45,
      metalness: 0.06,
    }),
  );
  const seatFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b3e42,
      roughness: 0.34,
      metalness: 0.82,
    }),
  );

  // ============================================================================
  // 1. AUTHENTIC INDIAN ROADWAYS DRIVER SEAT WITH WOODEN BEAD MASSAGE MAT
  // ============================================================================
  const seatGroup = new THREE.Group();
  const pedestal = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.09, 0.14, 0.4, 16)),
    seatFrameMat,
  );
  pedestal.position.set(0, 0.2, 0.02);
  seatGroup.add(pedestal);

  // Accordion rubber suspension boot
  const boot = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.115, 0.125, 0.22, 16)),
    seatVinylMat,
  );
  boot.position.set(0, 0.24, 0.02);
  seatGroup.add(boot);

  // Contoured seat cushion + side bolsters
  const cushion = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.5, 0.11, 0.48)),
    seatVinylMat,
  );
  cushion.position.set(0, 0.44, -0.02);
  cushion.castShadow = true;
  seatGroup.add(cushion);

  // Curved backrest shell + woven wooden bead seat cover mat!
  const backrest = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.46, 0.58, 0.085)),
    seatVinylMat,
  );
  backrest.position.set(0, 0.77, 0.21);
  backrest.rotation.x = 0.08;
  backrest.castShadow = true;
  seatGroup.add(backrest);

  // Wooden beaded backrest cover sitting flush on front of backrest
  const beadBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.41, 0.52, 0.018)),
    beadSeatMat,
  );
  beadBack.position.set(0, 0.77, 0.162);
  beadBack.rotation.x = 0.08;
  seatGroup.add(beadBack);

  // Tubular chrome backrest perimeter frame
  const seatRailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.24, 0.48, 0.23),
    new THREE.Vector3(-0.24, 1.07, 0.26),
    new THREE.Vector3(0, 1.11, 0.265),
    new THREE.Vector3(0.24, 1.07, 0.26),
    new THREE.Vector3(0.24, 0.48, 0.23),
  ]);
  const seatRail = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(seatRailCurve, 28, 0.015, 10, false)),
    seatFrameMat,
  );
  seatGroup.add(seatRail);

  // Low contoured headrest pad
  const headrest = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, 0.14, 0.07)),
    seatVinylMat,
  );
  headrest.position.set(0, 1.15, 0.25);
  seatGroup.add(headrest);
  group.add(seatGroup);

  // ============================================================================
  // 2. SCULPTED ANATOMICAL DRIVER BODY (TORSO, COLLAR, DRAPED GAMCHA)
  // ============================================================================
  const bodyRoot = new THREE.Group();
  bodyRoot.position.set(0, 0.5, 0.02);
  group.add(bodyRoot);

  // Seated pelvis & thighs (khaki roadways trousers)
  const pelvis = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.21, 18, 14)),
    trouserMat,
  );
  pelvis.scale.set(1.08, 0.58, 0.92);
  pelvis.position.set(0, 0.04, -0.02);
  bodyRoot.add(pelvis);

  for (const tx of [-0.125, 0.125]) {
    const thigh = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.082, 0.28, 8, 14)),
      trouserMat,
    );
    thigh.rotation.x = Math.PI / 2 - 0.12;
    thigh.rotation.z = tx > 0 ? -0.08 : 0.08;
    thigh.position.set(tx, 0.04, -0.22);
    bodyRoot.add(thigh);
  }

  // Sculpted LatheGeometry human torso (natural waist -> ribcage -> broad upper chest/shoulders)
  const torsoProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.175, 0.02),
    new THREE.Vector2(0.188, 0.14),
    new THREE.Vector2(0.198, 0.28),
    new THREE.Vector2(0.222, 0.42),
    new THREE.Vector2(0.215, 0.51),
    new THREE.Vector2(0.125, 0.57),
    new THREE.Vector2(0.075, 0.59),
  ];
  const torsoGeo = trackGeo(new THREE.LatheGeometry(torsoProfile, 28));
  const torsoMesh = new THREE.Mesh(torsoGeo, khakiShirtMat);
  // Natural human chest aspect ratio (wider left-right, sleeker front-back) + relaxed driving lean
  torsoMesh.scale.set(1.08, 1.0, 0.72);
  torsoMesh.position.set(0, 0.05, 0.01);
  torsoMesh.rotation.x = -0.09; // Natural comfortable lean forward toward wheel
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  bodyRoot.add(torsoMesh);

  // Rounded shoulder caps (deltoid transition)
  for (const sx of [-0.23, 0.23]) {
    const deltoid = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.086, 16, 14)),
      khakiShirtMat,
    );
    deltoid.scale.set(0.95, 0.92, 0.88);
    deltoid.position.set(sx, 0.555, -0.03);
    bodyRoot.add(deltoid);

    // Uniform epaulette strap hugging the shoulder slope
    const epaulette = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.11, 0.012, 0.042)),
      khakiCuffMat,
    );
    epaulette.position.set(sx * 0.76, 0.625, -0.025);
    epaulette.rotation.z = sx > 0 ? -0.22 : 0.22;
    bodyRoot.add(epaulette);
  }

  // Folded khaki uniform shirt collar + white undershirt trim at neck base
  const undershirtRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.076, 0.014, 10, 24)),
    undershirtMat,
  );
  undershirtRim.rotation.x = Math.PI / 2 - 0.12;
  undershirtRim.position.set(0, 0.635, -0.04);
  bodyRoot.add(undershirtRim);

  const collarCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.065, 0.625, -0.115),
    new THREE.Vector3(-0.095, 0.652, -0.045),
    new THREE.Vector3(0, 0.668, 0.045),
    new THREE.Vector3(0.095, 0.652, -0.045),
    new THREE.Vector3(0.065, 0.625, -0.115),
  ]);
  const shirtCollar = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(collarCurve, 26, 0.024, 10, false)),
    khakiCuffMat,
  );
  bodyRoot.add(shirtCollar);

  // Naturally Draped Cotton Checkered GAMCHA Scarf hugging the left shoulder & back!
  const gamchaPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.14, 0.21, -0.195), // chest front end
    new THREE.Vector3(-0.16, 0.42, -0.19),
    new THREE.Vector3(-0.155, 0.62, -0.095), // cresting front shoulder
    new THREE.Vector3(-0.145, 0.642, -0.01), // sitting smoothly atop shoulder
    new THREE.Vector3(-0.15, 0.59, 0.095), // curving smoothly down upper back
    new THREE.Vector3(-0.165, 0.41, 0.145),
    new THREE.Vector3(-0.175, 0.24, 0.135), // lower back drape
  ]);
  const gamchaTubeGeo = trackGeo(new THREE.TubeGeometry(gamchaPath, 36, 0.052, 12, false));
  // Flatten the circular tube cross-section slightly along local normal so it reads as soft folded fabric
  const gPos = gamchaTubeGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < gPos.count; i++) {
    const gx = gPos.getX(i);
    const gy = gPos.getY(i);
    const gz = gPos.getZ(i);
    // Subtle cloth drape widening along X
    gPos.setXYZ(i, gx + (gx + 0.155) * 0.42, gy, gz);
  }
  gamchaTubeGeo.computeVertexNormals();
  const gamchaMesh = new THREE.Mesh(gamchaTubeGeo, gamchaMat);
  gamchaMesh.castShadow = true;
  bodyRoot.add(gamchaMesh);

  // ============================================================================
  // 3. SCULPTED ANATOMICAL HEAD, NATURAL HAIR, EARS, MUSTACHE & AVIATORS
  // ============================================================================
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.66, -0.045);
  bodyRoot.add(headGroup);

  // Anatomically tapered neck
  const neckProfile = [
    new THREE.Vector2(0.068, 0.0),
    new THREE.Vector2(0.06, 0.045),
    new THREE.Vector2(0.056, 0.095),
    new THREE.Vector2(0.062, 0.12),
  ];
  const neckMesh = new THREE.Mesh(
    trackGeo(new THREE.LatheGeometry(neckProfile, 20)),
    skinMat,
  );
  neckMesh.rotation.x = -0.1;
  headGroup.add(neckMesh);

  // Sculpted human head contour via LatheGeometry (chin -> jaw -> cheekbone -> temple -> crown)
  const headProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.048, 0.015), // chin
    new THREE.Vector2(0.082, 0.055), // jaw corner
    new THREE.Vector2(0.098, 0.105), // cheek
    new THREE.Vector2(0.104, 0.158), // temple
    new THREE.Vector2(0.096, 0.205), // upper cranium
    new THREE.Vector2(0.066, 0.236),
    new THREE.Vector2(0.0, 0.246), // crown
  ];
  const headGeo = trackGeo(new THREE.LatheGeometry(headProfile, 28));
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.scale.set(0.94, 1.0, 1.08);
  headMesh.position.set(0, 0.075, -0.018);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Sculpted natural Indian parted hair volume (cranium + back taper + sideburns!)
  const hairCrown = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.107, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.58)),
    hairMat,
  );
  hairCrown.scale.set(0.97, 1.02, 1.1);
  hairCrown.position.set(0, 0.215, -0.012);
  hairCrown.rotation.x = -0.24;
  headGroup.add(hairCrown);

  // Full textured back hair tapering neatly toward the nape of the neck
  const hairBackGeo = trackGeo(new THREE.SphereGeometry(0.101, 20, 16));
  const hairBack = new THREE.Mesh(hairBackGeo, hairMat);
  hairBack.scale.set(0.94, 0.94, 0.84);
  hairBack.position.set(0, 0.195, 0.028);
  headGroup.add(hairBack);

  const hairNape = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.078, 0.056, 0.078, 16, 1, false, -Math.PI * 0.45, Math.PI * 0.9)),
    saltPepperHairMat,
  );
  hairNape.position.set(0, 0.125, 0.024);
  headGroup.add(hairNape);

  // Sideburns + Ears (crucial detail visible from the passenger's 3/4 side-rear angle!)
  for (const side of [-1, 1]) {
    const sideburn = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.014, 0.055, 0.026)),
      saltPepperHairMat,
    );
    sideburn.position.set(side * 0.095, 0.175, -0.022);
    headGroup.add(sideburn);

    // Outer ear pinna
    const ear = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.021, 0.007, 8, 16, Math.PI * 1.45)),
      skinMat,
    );
    ear.position.set(side * 0.098, 0.175, 0.002);
    ear.rotation.y = side * (Math.PI / 2 - 0.25);
    ear.rotation.z = side * 0.2;
    headGroup.add(ear);

    const earLobe = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.014, 10, 10)),
      skinMat,
    );
    earLobe.scale.set(0.55, 1.15, 0.85);
    earLobe.position.set(side * 0.097, 0.165, 0.002);
    headGroup.add(earLobe);
  }

  // Sculpted nose bridge & tip
  const noseBridge = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.012, 0.032, 6, 10)),
    skinMat,
  );
  noseBridge.position.set(0, 0.18, -0.122);
  noseBridge.rotation.x = 0.28;
  headGroup.add(noseBridge);

  // Expressive curved thick Indian mustache via TubeGeometry (not a flat box!)
  const stacheCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.044, 0.136, -0.104),
    new THREE.Vector3(-0.022, 0.147, -0.118),
    new THREE.Vector3(0, 0.149, -0.122),
    new THREE.Vector3(0.022, 0.147, -0.118),
    new THREE.Vector3(0.044, 0.136, -0.104),
  ]);
  const mustache = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(stacheCurve, 18, 0.0085, 8, false)),
    hairMat,
  );
  headGroup.add(mustache);

  // Classic Gold-Rimmed Teardrop Aviator Sunglasses wrapping over the ears!
  const aviatorGroup = new THREE.Group();
  aviatorGroup.position.set(0, 0.2, -0.114);
  for (const side of [-1, 1]) {
    const lens = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.028, 0.024, 0.005, 16)),
      aviatorLensMat,
    );
    lens.rotation.x = Math.PI / 2;
    lens.scale.set(1.12, 1, 0.9);
    lens.position.set(side * 0.036, -0.004, 0);
    aviatorGroup.add(lens);

    const rim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.028, 0.0028, 8, 20)),
      goldFrameMat,
    );
    rim.scale.set(1.12, 0.9, 1);
    rim.position.set(side * 0.036, -0.004, 0);
    aviatorGroup.add(rim);

    // Thin gold temple arm wrapping neatly back to the driver's ear!
    const templeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.068, 0.003, 0.004),
      new THREE.Vector3(side * 0.098, 0.002, 0.055),
      new THREE.Vector3(side * 0.102, -0.004, 0.112),
      new THREE.Vector3(side * 0.098, -0.026, 0.128),
    ]);
    const temple = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(templeCurve, 14, 0.0024, 6, false)),
      goldFrameMat,
    );
    aviatorGroup.add(temple);
  }
  const noseBridgeBar = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0022, 0.0022, 0.024, 8)),
    goldFrameMat,
  );
  noseBridgeBar.rotation.z = Math.PI / 2;
  noseBridgeBar.position.set(0, 0.007, -0.003);
  aviatorGroup.add(noseBridgeBar);
  headGroup.add(aviatorGroup);

  // ============================================================================
  // 4. ANATOMICAL IK-DRIVEN ARMS, ROLLED SLEEVES, WRISTWATCH & CURLED HANDS
  // ============================================================================
  const LEN_UPPER = 0.295;
  const LEN_LOWER = 0.285;

  // Sculpted LatheGeometry tapered rolled khaki sleeve (upper arm)
  const sleeveProfile = [
    new THREE.Vector2(0.044, -LEN_UPPER / 2),
    new THREE.Vector2(0.052, -LEN_UPPER / 2 + 0.025), // rolled cuff ridge
    new THREE.Vector2(0.048, -LEN_UPPER / 2 + 0.05),
    new THREE.Vector2(0.056, 0.02),
    new THREE.Vector2(0.064, LEN_UPPER / 2),
  ];
  const upperArmGeo = trackGeo(new THREE.LatheGeometry(sleeveProfile, 16));

  // Sculpted LatheGeometry natural muscular forearm tapering to wrist
  const forearmProfile = [
    new THREE.Vector2(0.032, -LEN_LOWER / 2), // wrist
    new THREE.Vector2(0.036, -LEN_LOWER / 2 + 0.08),
    new THREE.Vector2(0.045, 0.04),
    new THREE.Vector2(0.048, LEN_LOWER / 2), // elbow meat
  ];
  const forearmGeo = trackGeo(new THREE.LatheGeometry(forearmProfile, 16));

  const createHandAssembly = (isLeft: boolean): THREE.Group => {
    const hg = new THREE.Group();
    const palm = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.064, 0.072, 0.032)),
      skinMat,
    );
    palm.position.set(0, -0.03, 0);
    hg.add(palm);

    // 4 curled fingers gripping forward/downward around rim or knob
    for (let f = 0; f < 4; f++) {
      const finger = new THREE.Mesh(
        trackGeo(new THREE.CapsuleGeometry(0.0085, 0.036, 4, 8)),
        skinMat,
      );
      finger.position.set(-0.022 + f * 0.0145, -0.072, -0.016);
      finger.rotation.x = 0.85;
      hg.add(finger);
    }
    // Opposing thumb
    const thumb = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.0095, 0.032, 4, 8)),
      skinMat,
    );
    thumb.position.set(isLeft ? 0.036 : -0.036, -0.04, -0.015);
    thumb.rotation.z = isLeft ? -0.6 : 0.6;
    thumb.rotation.x = 0.45;
    hg.add(thumb);
    return hg;
  };

  // Build IK limb segments inside bodyRoot local space
  const createArmRig = (isLeft: boolean) => {
    const upperMesh = new THREE.Mesh(upperArmGeo, khakiShirtMat);
    upperMesh.castShadow = true;
    const elbowJoint = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.046, 12, 12)),
      skinMat,
    );
    const lowerMesh = new THREE.Mesh(forearmGeo, skinMat);
    lowerMesh.castShadow = true;
    const handGroup = createHandAssembly(isLeft);

    if (isLeft) {
      // Classic Indian steel wristwatch on driver's left wrist
      const watchBand = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.018, 16)),
        watchSteelMat,
      );
      watchBand.position.set(0, -LEN_LOWER / 2 + 0.035, 0);
      lowerMesh.add(watchBand);
      const watchDial = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.019, 0.019, 0.012, 14)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.25, metalness: 0.3 })),
      );
      watchDial.rotation.z = Math.PI / 2;
      watchDial.position.set(-0.034, -LEN_LOWER / 2 + 0.035, 0);
      lowerMesh.add(watchDial);
    }

    bodyRoot.add(upperMesh, elbowJoint, lowerMesh, handGroup);
    return { upperMesh, elbowJoint, lowerMesh, handGroup };
  };

  const rightArm = createArmRig(false);
  const leftArm = createArmRig(true);

  const SHOULDER_R = new THREE.Vector3(0.235, 0.545, -0.03);
  const SHOULDER_L = new THREE.Vector3(-0.235, 0.545, -0.03);
  const POLE_R = new THREE.Vector3(0.75, -0.65, 0.35);
  const POLE_L = new THREE.Vector3(-0.75, -0.65, 0.35);

  // Convert a point from busRoot space into bodyRoot local space
  const busToBodyLocal = (busPoint: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 => {
    return out.set(
      busPoint.x - group.position.x - bodyRoot.position.x,
      busPoint.y - group.position.y - bodyRoot.position.y,
      busPoint.z - group.position.z - bodyRoot.position.z,
    );
  };

  // Fixed world targets (in busRoot space) for gear knob & cassette deck volume knob
  const GEAR_KNOB_BUS = new THREE.Vector3(0.28, 1.63, -1.54);
  const STEREO_KNOB_BUS = new THREE.Vector3(0.18, 1.88, -1.94);

  // Generous invisible raycast hitbox covering driver torso & head
  const hitbox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.72, 1.24, 0.68)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  hitbox.position.set(0, 0.96, -0.06);
  hitbox.userData.interactive = 'driver';
  group.add(hitbox);

  // ============================================================================
  // INTERACTION & ANIMATION STATE
  // ============================================================================
  let interactionTimer = -1;
  const INTERACTION_DURATION = 1.75;
  const smoothLeftTarget = new THREE.Vector3(-0.24, 0.34, -0.54);

  const triggerStereoInteraction = () => {
    interactionTimer = 0;
  };

  const computeWheelRimBusPoint = (baseAngle: number, steerAngle: number, outBus: THREE.Vector3) => {
    const a = baseAngle + steerAngle;
    _vWheelLocal.set(Math.cos(a) * WHEEL_RADIUS, Math.sin(a) * WHEEL_RADIUS, 0.015);
    _vWheelLocal.applyEuler(WHEEL_EULER);
    outBus.copy(WHEEL_CENTER).add(_vWheelLocal);
  };

  const update = (
    time: number,
    dt: number,
    steerAngle: number,
    audioEnergy: number,
    roadBounce: number,
  ) => {
    // 1. Interaction timeline
    let reachBlend = 0;
    let nodBlend = 0;
    if (interactionTimer >= 0) {
      interactionTimer += dt;
      const p = interactionTimer / INTERACTION_DURATION;
      if (p >= 1) {
        interactionTimer = -1;
      } else {
        if (p < 0.25) {
          reachBlend = THREE.MathUtils.smoothstep(p, 0, 0.25);
        } else if (p < 0.72) {
          reachBlend = 1;
        } else {
          reachBlend = 1 - THREE.MathUtils.smoothstep(p, 0.72, 1);
        }
        nodBlend = Math.sin(Math.min(1, p * 1.4) * Math.PI);
      }
    }

    // 2. Subtle natural bus-seat bounce & breathing sway
    bodyRoot.position.y = 0.5 + roadBounce * 0.42;
    bodyRoot.rotation.z = -steerAngle * 0.06 + Math.sin(time * 1.7) * 0.008;

    // 3. RIGHT ARM IK — Hand locked cleanly onto the 2:30 position of the steering wheel rim!
    computeWheelRimBusPoint(-0.18, steerAngle, _vTargetR);
    busToBodyLocal(_vTargetR, _vTargetR);

    solveElbowPosition(SHOULDER_R, _vTargetR, LEN_UPPER, LEN_LOWER, POLE_R, _vElbow);
    orientBoneSegment(rightArm.upperMesh, _vElbow, SHOULDER_R);
    rightArm.elbowJoint.position.copy(_vElbow);
    orientBoneSegment(rightArm.lowerMesh, _vTargetR, _vElbow);
    rightArm.handGroup.position.copy(_vTargetR);
    rightArm.handGroup.quaternion.copy(rightArm.lowerMesh.quaternion);

    // 4. LEFT ARM IK — Smoothly transitions between steering wheel (9:30), gearshift, and cassette stereo!
    computeWheelRimBusPoint(Math.PI + 0.22, steerAngle, _vLeftWheelTarget);
    busToBodyLocal(_vLeftWheelTarget, _vLeftWheelTarget);
    busToBodyLocal(GEAR_KNOB_BUS, _vGearTarget);
    busToBodyLocal(STEREO_KNOB_BUS, _vStereoTarget);

    // Periodic gentle highway gear-shift motion when not touching the stereo
    const gearWave = Math.sin(time * 0.34);
    const gearBlend = gearWave > 0.84 ? (gearWave - 0.84) / 0.16 : 0;

    _vTargetL.copy(_vLeftWheelTarget).lerp(_vGearTarget, gearBlend);
    // Subtle twist/press wrist motion when fingers reach the stereo deck
    if (reachBlend > 0.01) {
      const pressJitter = Math.sin(Math.max(0, interactionTimer) * 16) * 0.014;
      _vStereoTarget.x += pressJitter;
      _vStereoTarget.y += Math.cos(Math.max(0, interactionTimer) * 16) * 0.01;
      _vTargetL.lerp(_vStereoTarget, reachBlend);
    }

    const dampSpeed = reachBlend > 0.01 ? 11 : 7;
    smoothLeftTarget.x = THREE.MathUtils.damp(smoothLeftTarget.x, _vTargetL.x, dampSpeed, dt);
    smoothLeftTarget.y = THREE.MathUtils.damp(smoothLeftTarget.y, _vTargetL.y, dampSpeed, dt);
    smoothLeftTarget.z = THREE.MathUtils.damp(smoothLeftTarget.z, _vTargetL.z, dampSpeed, dt);

    solveElbowPosition(SHOULDER_L, smoothLeftTarget, LEN_UPPER, LEN_LOWER, POLE_L, _vElbow);
    orientBoneSegment(leftArm.upperMesh, _vElbow, SHOULDER_L);
    leftArm.elbowJoint.position.copy(_vElbow);
    orientBoneSegment(leftArm.lowerMesh, smoothLeftTarget, _vElbow);
    leftArm.handGroup.position.copy(smoothLeftTarget);
    leftArm.handGroup.quaternion.copy(leftArm.lowerMesh.quaternion);

    // 5. Expressive musical head-groove synced to live song energy + warm glance/nod toward passenger
    const grooveBob = Math.sin(time * 5.8) * (0.01 + audioEnergy * 0.042);
    const grooveTilt = Math.sin(time * 2.9) * (0.014 + audioEnergy * 0.036);
    const targetHeadY = nodBlend * 0.56 + Math.sin(time * 0.45) * 0.065;
    const targetHeadX = grooveBob + (nodBlend > 0.1 ? Math.sin(time * 10.5) * 0.075 * nodBlend : 0);
    const targetHeadZ = grooveTilt + nodBlend * 0.09;

    headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, targetHeadY, 8.5, dt);
    headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, targetHeadX, 10.5, dt);
    headGroup.rotation.z = THREE.MathUtils.damp(headGroup.rotation.z, targetHeadZ, 8.5, dt);
  };

  const dispose = () => {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
  };

  return {
    group,
    hitbox,
    triggerStereoInteraction,
    update,
    dispose,
  };
}
