import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import { createBusInterior, BusInteriorHandle } from './busInterior';
import { createBusDriver, BusDriverHandle } from './busDriver';
import { createHighwayWorld, HighwayWorldHandle } from './highwayWorld';
import { DayNightCycle } from './dayNightCycle';

export type GyroStatus = 'unsupported' | 'available' | 'active' | 'denied';

export interface EngineCallbacks {
  onDriverClick: () => void;
  onStereoClick: () => void;
  onHoverInteractive: (target: 'driver' | 'stereo' | null) => void;
  onAudioSample: (levels: number[]) => number;
  getVolumeFraction: () => number;
  getIsPlaying: () => boolean;
  onTimeOfDayUpdate?: (timeLabel: string, phaseLabel: string) => void;
  onPassOncomingTruck?: () => void;
  onGyroStatusChange?: (status: GyroStatus) => void;
  onWebGlContextLost?: () => void;
}

const GYRO_Q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
const GYRO_ZEE = new THREE.Vector3(0, 0, 1);

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getResponsiveFov(aspect: number): number {
  if (aspect >= 1.0) return 60;
  // Widen vertical FOV slightly on tall mobile portrait screens so windshield, stereo & driver stay comfortably framed
  const t = THREE.MathUtils.clamp((aspect - 0.44) / 0.56, 0, 1);
  return THREE.MathUtils.lerp(78, 60, t);
}

export class BusExperienceEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envTex: THREE.Texture;

  private textures: ProceduralTextureSet;
  private busInterior: BusInteriorHandle;
  private busDriver: BusDriverHandle;
  private highwayWorld: HighwayWorldHandle;
  private dayNightCycle = new DayNightCycle();

  private busRoot: THREE.Group;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private cabinLight: THREE.PointLight;
  private headlightSpot: THREE.SpotLight;
  private headlightTarget: THREE.Object3D;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private interactiveTargets: THREE.Object3D[] = [];
  private lastRaycastMs = 0;
  private currentHover: 'driver' | 'stereo' | null = null;

  // Smooth mouse/touch/gyro look-around & sweeping curve driving state
  private targetLookX = 0;
  private targetLookY = 0;
  private currentLookX = 0;
  private currentLookY = 0;
  private currentCurvature = 0;
  private lastClockLabel = '';

  // Mobile pointer tap vs drag tracking
  private pointerDownX = 0;
  private pointerDownY = 0;
  private pointerLastX = 0;
  private pointerLastY = 0;
  private activeTouchId: number | null = null;

  // Mobile gyroscope (DeviceOrientationEvent) state & zero-GC scratch math
  private gyroListening = false;
  private gyroActive = false;
  private gyroUserDisabled = false;
  private gyroHasBaseline = false;
  private readonly gyroEuler = new THREE.Euler();
  private readonly gyroQuat = new THREE.Quaternion();
  private readonly gyroScreenQuat = new THREE.Quaternion();
  private readonly gyroBaseInvQuat = new THREE.Quaternion();
  private readonly gyroRelQuat = new THREE.Quaternion();
  private readonly gyroForward = new THREE.Vector3();

  // Reusable zero-GC scratch vectors & audio levels array
  private readonly lookTarget = new THREE.Vector3();
  private readonly audioLevels: number[] = [0, 0, 0, 0, 0, 0, 0, 0];

  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private prefersReducedMotion = false;

  private boundResize: () => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerUp: (e: PointerEvent) => void;
  private boundDeviceOrientation: (e: DeviceOrientationEvent) => void;
  private boundOrientationChange: () => void;
  private boundContextLost: (e: Event) => void;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // 1. Renderer setup with modern color pipeline & software-WebGL guard
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // 2. Scene, Dynamic Horizon Fog & Studio RoomEnvironment Reflections
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe3884c);
    this.scene.fog = new THREE.FogExp2(0xe3884c, 0.0052);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.62;
    pmrem.dispose();

    // 3. First-Person Front-Left Passenger Camera
    const aspect =
      (container.clientWidth || window.innerWidth) /
      (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(getResponsiveFov(aspect), aspect, 0.08, 420);
    this.camera.position.set(-0.54, 2.24, -0.34);

    // 4. Dynamic Day/Night Lighting Rig (<= 2 shadow casters, zero flat AmbientLight)
    this.hemiLight = new THREE.HemisphereLight(0xf6b97a, 0x3b2c25, 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffb56b, 2.25);
    this.sunLight.position.set(-22, 11.5, -42);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 90;
    this.sunLight.shadow.camera.left = -8;
    this.sunLight.shadow.camera.right = 8;
    this.sunLight.shadow.camera.top = 8;
    this.sunLight.shadow.camera.bottom = -8;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    const rimLight = new THREE.DirectionalLight(0x7aa4d6, 0.48);
    rimLight.position.set(10, 8, 12);
    this.scene.add(rimLight);

    // Warm overhead cabin tube fill (automatically glows brighter at night!)
    this.cabinLight = new THREE.PointLight(0xffcf8b, 1.35, 5.4, 2);
    this.cabinLight.position.set(0.08, 3.12, -1.15);
    this.scene.add(this.cabinLight);

    // Warm Highway Bus Headlight SpotLight (fades on smoothly as Sunset transitions to Night!)
    this.headlightSpot = new THREE.SpotLight(0xffdf9e, 0, 88, Math.PI / 4.2, 0.62, 1.3);
    this.headlightSpot.position.set(0, 1.3, -2.6);
    this.headlightTarget = new THREE.Object3D();
    this.headlightTarget.position.set(0, 0.2, -36);
    this.scene.add(this.headlightTarget);
    this.headlightSpot.target = this.headlightTarget;
    this.scene.add(this.headlightSpot);

    // 5. Procedural Textures & 3D World Modules
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    this.highwayWorld = createHighwayWorld(this.textures);
    this.scene.add(this.highwayWorld.group);

    this.busRoot = new THREE.Group();
    this.busInterior = createBusInterior(this.textures, this.isSoftwareGl);
    this.busDriver = createBusDriver(this.textures);
    this.busRoot.add(this.busInterior.group);
    this.busRoot.add(this.busDriver.group);
    this.scene.add(this.busRoot);

    this.interactiveTargets = [this.busDriver.hitbox, this.busInterior.stereoHitbox];

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 6. Bind DOM listeners
    this.boundResize = this.handleResize.bind(this);
    this.boundPointerMove = this.handlePointerMove.bind(this);
    this.boundPointerDown = this.handlePointerDown.bind(this);
    this.boundPointerUp = this.handlePointerUp.bind(this);
    this.boundDeviceOrientation = this.handleDeviceOrientation.bind(this);
    this.boundOrientationChange = this.handleOrientationChange.bind(this);
    this.boundContextLost = this.handleContextLost.bind(this);

    window.addEventListener('resize', this.boundResize);
    window.addEventListener('orientationchange', this.boundOrientationChange);
    this.renderer.domElement.addEventListener('pointermove', this.boundPointerMove);
    this.renderer.domElement.addEventListener('pointerdown', this.boundPointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.boundPointerUp);
    this.renderer.domElement.addEventListener('pointercancel', this.boundPointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost);

    this.initMobileGyroscope();

    this.clock.start();
    this.tick();
  }

  private initMobileGyroscope(): void {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      this.callbacks.onGyroStatusChange?.('unsupported');
      return;
    }

    const isMobileLike =
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0;

    const devOrient = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };

    if (typeof devOrient.requestPermission === 'function') {
      // iOS 13+ requires explicit user gesture via requestPermission()
      this.callbacks.onGyroStatusChange?.(isMobileLike ? 'available' : 'unsupported');
      return;
    }

    // Android & non-permission-gated mobile browsers: start listening passively;
    // activates seamlessly on first valid orientation reading!
    if (isMobileLike) {
      this.callbacks.onGyroStatusChange?.('available');
      this.attachGyroListener();
    } else {
      this.callbacks.onGyroStatusChange?.('unsupported');
    }
  }

  private attachGyroListener(): void {
    if (this.gyroListening) return;
    this.gyroListening = true;
    window.addEventListener('deviceorientation', this.boundDeviceOrientation, true);
  }

  public async enableGyroscope(): Promise<GyroStatus> {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      this.callbacks.onGyroStatusChange?.('unsupported');
      return 'unsupported';
    }

    const devOrient = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };

    if (typeof devOrient.requestPermission === 'function') {
      try {
        const perm = await devOrient.requestPermission();
        if (perm !== 'granted') {
          this.callbacks.onGyroStatusChange?.('denied');
          return 'denied';
        }
      } catch {
        this.callbacks.onGyroStatusChange?.('denied');
        return 'denied';
      }
    }

    this.gyroUserDisabled = false;
    this.gyroHasBaseline = false;
    this.gyroActive = true;
    this.attachGyroListener();
    this.callbacks.onGyroStatusChange?.('active');
    return 'active';
  }

  public disableGyroscope(): void {
    this.gyroUserDisabled = true;
    this.gyroActive = false;
    this.gyroHasBaseline = false;
    this.targetLookX = 0;
    this.targetLookY = 0;
    this.callbacks.onGyroStatusChange?.('available');
  }

  public recenterGyroscope(): void {
    this.gyroHasBaseline = false;
    this.targetLookX = 0;
    this.targetLookY = 0;
  }

  public triggerDriverInteraction(): void {
    this.busDriver.triggerStereoInteraction();
  }

  private handleOrientationChange(): void {
    this.gyroHasBaseline = false;
    this.handleResize();
  }

  private handleDeviceOrientation(e: DeviceOrientationEvent): void {
    if (this.disposed) return;
    if (e.alpha === null && e.beta === null && e.gamma === null) return;

    if (!this.gyroActive) {
      if (this.gyroUserDisabled) return;
      this.gyroActive = true;
      this.gyroHasBaseline = false;
      this.callbacks.onGyroStatusChange?.('active');
    }

    const alpha = THREE.MathUtils.degToRad(e.alpha ?? 0);
    const beta = THREE.MathUtils.degToRad(e.beta ?? 0);
    const gamma = THREE.MathUtils.degToRad(e.gamma ?? 0);

    const screenAngle =
      (window.screen?.orientation?.angle ??
        (window as unknown as { orientation?: number }).orientation ??
        0) as number;
    const orient = THREE.MathUtils.degToRad(screenAngle);

    // Gimbal-lock-free W3C DeviceOrientation -> Three.js camera quaternion
    this.gyroEuler.set(beta, alpha, -gamma, 'YXZ');
    this.gyroQuat.setFromEuler(this.gyroEuler);
    this.gyroQuat.multiply(GYRO_Q1);
    this.gyroScreenQuat.setFromAxisAngle(GYRO_ZEE, -orient);
    this.gyroQuat.multiply(this.gyroScreenQuat);

    if (!this.gyroHasBaseline) {
      this.gyroBaseInvQuat.copy(this.gyroQuat).invert();
      this.gyroHasBaseline = true;
      return;
    }

    this.gyroRelQuat.copy(this.gyroBaseInvQuat).multiply(this.gyroQuat);
    this.gyroForward.set(0, 0, -1).applyQuaternion(this.gyroRelQuat);

    const yaw = Math.atan2(this.gyroForward.x, -this.gyroForward.z);
    const pitch = Math.asin(THREE.MathUtils.clamp(this.gyroForward.y, -1, 1));

    // Smooth, immersive look range across driver, windshield, stereo & left side window
    this.targetLookX = THREE.MathUtils.clamp(yaw / 0.52, -1.45, 1.45);
    this.targetLookY = THREE.MathUtils.clamp(pitch / 0.44, -1.1, 1.1);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const aspect = width / height;
    this.camera.fov = getResponsiveFov(aspect);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private handlePointerMove(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    if (e.pointerType === 'touch') {
      // Allow smooth single-finger pan when gyroscope is off
      if (this.activeTouchId === e.pointerId && !this.gyroActive) {
        const dx = (e.clientX - this.pointerLastX) / Math.max(rect.width, 1);
        const dy = (e.clientY - this.pointerLastY) / Math.max(rect.height, 1);
        this.targetLookX = THREE.MathUtils.clamp(this.targetLookX - dx * 2.4, -1.3, 1.3);
        this.targetLookY = THREE.MathUtils.clamp(this.targetLookY + dy * 1.8, -1.0, 1.0);
        this.pointerLastX = e.clientX;
        this.pointerLastY = e.clientY;
      }
      return;
    }

    if (!this.gyroActive) {
      this.targetLookX = THREE.MathUtils.clamp(nx, -1, 1);
      this.targetLookY = THREE.MathUtils.clamp(ny, -1, 1);
    }

    const now = performance.now();
    if (now - this.lastRaycastMs < 55) return;
    this.lastRaycastMs = now;

    this.pointer.set(nx, ny);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactiveTargets, false);
    const hitType =
      hits.length > 0 ? (hits[0].object.userData.interactive as 'driver' | 'stereo') : null;
    if (hitType !== this.currentHover) {
      this.currentHover = hitType;
      this.renderer.domElement.style.cursor = hitType ? 'pointer' : 'default';
      this.callbacks.onHoverInteractive(hitType);
    }
  }

  private handlePointerDown(e: PointerEvent): void {
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
    this.pointerLastX = e.clientX;
    this.pointerLastY = e.clientY;
    if (e.pointerType === 'touch') {
      this.activeTouchId = e.pointerId;
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    if (e.pointerType === 'touch' && this.activeTouchId === e.pointerId) {
      this.activeTouchId = null;
    }
    if (e.type === 'pointercancel') return;

    // Ignore drags so touch-panning doesn't accidentally change songs or volume
    const moveDist = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
    if (moveDist > 14) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactiveTargets, false);
    if (hits.length === 0) return;

    const hitType = hits[0].object.userData.interactive as 'driver' | 'stereo' | undefined;
    if (hitType === 'driver') {
      this.callbacks.onDriverClick();
    } else if (hitType === 'stereo') {
      this.callbacks.onStereoClick();
    }
  }

  private handleContextLost(e: Event): void {
    e.preventDefault();
    this.callbacks.onWebGlContextLost?.();
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 85);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const dt = Math.min(this.clock.getDelta(), 0.08);
    const elapsed = this.clock.getElapsedTime();
    const motionScale = this.prefersReducedMotion ? 0.2 : 1.0;

    // 1. Slow Continuous Sunset -> Night -> Sunrise -> Daylight Cycle
    const cycle = this.dayNightCycle.update(elapsed);

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(cycle.horizonColor);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(cycle.horizonColor);
      this.scene.fog.density = THREE.MathUtils.lerp(0.0046, 0.0064, cycle.nightFactor);
    }
    this.renderer.toneMappingExposure = cycle.exposure;
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.68, 0.24, cycle.nightFactor);

    this.hemiLight.color.copy(cycle.hemiSkyColor);
    this.hemiLight.groundColor.copy(cycle.hemiGroundColor);
    this.hemiLight.intensity = cycle.hemiIntensity;

    // Smoothly arc sun/moon directional key light across the sky
    this.sunLight.position.set(
      cycle.sunDir.x * 52,
      Math.max(4.5, cycle.sunDir.y * 52),
      cycle.sunDir.z * 52,
    );
    this.sunLight.color.copy(cycle.sunLightColor);

    // Subtle passing neem-tree light dappling during daylight/sunset
    const treeDapple = 1 - (1 - cycle.nightFactor) * 0.11 * (0.5 + 0.5 * Math.sin(elapsed * 6.2));
    this.sunLight.intensity = cycle.sunIntensity * treeDapple;
    this.cabinLight.intensity = cycle.cabinLightIntensity;

    if (cycle.timeLabel !== this.lastClockLabel) {
      this.lastClockLabel = cycle.timeLabel;
      this.callbacks.onTimeOfDayUpdate?.(cycle.timeLabel, cycle.phaseLabel);
    }

    // 2. Organic Sweeping Indian Highway Curvature (smooth S-bends, straightaways & curves!)
    const rawCurve =
      Math.sin(elapsed * 0.105) * 0.72 +
      Math.sin(elapsed * 0.043 + 1.4) * 0.45 +
      Math.sin(elapsed * 0.21) * 0.12;
    const targetCurvature = THREE.MathUtils.clamp(rawCurve, -1.0, 1.0) * motionScale;
    this.currentCurvature = THREE.MathUtils.damp(this.currentCurvature, targetCurvature, 1.4, dt);

    // Aim bus headlights into the sweeping highway curve at dusk/night!
    this.headlightSpot.intensity =
      THREE.MathUtils.smoothstep(cycle.nightFactor, 0.2, 0.85) * 28.0;
    this.headlightTarget.position.set(this.currentCurvature * 4.5, 0.2, -36);

    // 3. Audio Sample for 3D VU meters, speakers & driver head-groove
    const audioEnergy = this.callbacks.onAudioSample(this.audioLevels);
    const volumeFraction = this.callbacks.getVolumeFraction();
    const isPlaying = this.callbacks.getIsPlaying();

    // 4. Real Highway Driving Kinematics (steering angle follows highway curve + micro corrections!)
    const highwaySpeedMps = 20.5;
    const microRoadCorrection =
      Math.sin(elapsed * 1.15) * 0.045 + Math.sin(elapsed * 2.35) * 0.018;
    // Negative Z rotation turns steering wheel clockwise (right) when road curves right (+curvature)
    const steerAngle = -this.currentCurvature * 0.46 + microRoadCorrection;

    const roadUndulation =
      Math.sin(elapsed * 3.8) * 0.014 +
      Math.sin(elapsed * 8.4) * 0.007 +
      Math.pow(Math.max(0, Math.sin(elapsed * 1.37)), 14) * 0.024;
    const dieselJitter = Math.sin(elapsed * 34.0) * 0.0017;
    const roadBounce = (roadUndulation + dieselJitter) * motionScale;

    // Bus cabin chassis heave, pitch & authentic lateral body roll into highway turns!
    this.busRoot.position.y = roadBounce;
    this.busRoot.rotation.z =
      (this.currentCurvature * 0.032 + Math.sin(elapsed * 1.8) * 0.004) * motionScale;
    this.busRoot.rotation.x = Math.cos(elapsed * 3.8) * 0.0042 * motionScale;

    // 5. Advance Sweeping Highway World, Bus Interior & Driver IK
    const { passedOncomingTruck } = this.highwayWorld.update(
      elapsed,
      dt,
      highwaySpeedMps,
      this.currentCurvature,
      cycle,
    );
    if (passedOncomingTruck) {
      this.callbacks.onPassOncomingTruck?.();
    }

    this.busInterior.update(
      elapsed,
      dt,
      steerAngle,
      this.audioLevels,
      audioEnergy,
      volumeFraction,
      roadBounce,
      isPlaying,
    );

    this.busDriver.update(elapsed, dt, steerAngle, audioEnergy, roadBounce);

    // 6. First-Person Passenger Camera + Subtle Natural Look-Into-Turn Framing
    const lookDamp = this.gyroActive ? 10.5 : 5.5;
    this.currentLookX = THREE.MathUtils.damp(this.currentLookX, this.targetLookX, lookDamp, dt);
    this.currentLookY = THREE.MathUtils.damp(this.currentLookY, this.targetLookY, lookDamp, dt);

    const headHeave = (roadBounce * 1.16 + Math.sin(elapsed * 3.8 - 0.35) * 0.007) * motionScale;
    // Passenger leans slightly outward from centrifugal force while eyes naturally look slightly into the curve
    const lateralSway = (-this.currentCurvature * 0.028 + Math.sin(elapsed * 1.4) * 0.01) * motionScale;

    this.camera.position.set(
      -0.52 + lateralSway + this.currentLookX * 0.05,
      2.25 + headHeave,
      -0.34,
    );

    this.lookTarget.set(
      0.22 + this.currentCurvature * 0.65 + this.currentLookX * 2.45,
      2.06 + this.currentLookY * 1.15 + headHeave * 0.4,
      -8.5,
    );
    this.camera.lookAt(this.lookTarget);

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = window.requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('orientationchange', this.boundOrientationChange);
    if (this.gyroListening) {
      window.removeEventListener('deviceorientation', this.boundDeviceOrientation, true);
      this.gyroListening = false;
    }
    this.renderer.domElement.removeEventListener('pointermove', this.boundPointerMove);
    this.renderer.domElement.removeEventListener('pointerdown', this.boundPointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.boundPointerUp);
    this.renderer.domElement.removeEventListener('pointercancel', this.boundPointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);

    this.busInterior.dispose();
    this.busDriver.dispose();
    this.highwayWorld.dispose();
    this.textures.dispose();
    this.envTex.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
