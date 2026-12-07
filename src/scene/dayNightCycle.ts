import * as THREE from 'three';

export interface DayCycleOutputs {
  zenithColor: THREE.Color;
  midSkyColor: THREE.Color;
  horizonColor: THREE.Color;
  sunColor: THREE.Color;
  sunDir: THREE.Vector3;
  hemiSkyColor: THREE.Color;
  hemiGroundColor: THREE.Color;
  sunLightColor: THREE.Color;
  sunIntensity: number;
  hemiIntensity: number;
  nightFactor: number; // 0 = bright day, 1 = deep night
  cabinLightIntensity: number;
  exposure: number;
  hours24: number;
  timeLabel: string;
  phaseLabel: string;
}

interface SkyKeyframe {
  hour: number; // 0..24
  zenith: number;
  mid: number;
  horizon: number;
  sun: number;
  sunLight: number;
  hemiSky: number;
  hemiGround: number;
  sunIntensity: number;
  hemiIntensity: number;
  nightFactor: number;
  exposure: number;
}

// Keyframes ordered across a full 24-hour Indian NH-44 highway journey
const KEYFRAMES: SkyKeyframe[] = [
  {
    hour: 0.0, // Midnight Highway
    zenith: 0x050814,
    mid: 0x0c1428,
    horizon: 0x162038,
    sun: 0x9db8e0,
    sunLight: 0x6f8db8,
    hemiSky: 0x203052,
    hemiGround: 0x121012,
    sunIntensity: 0.28,
    hemiIntensity: 0.34,
    nightFactor: 1.0,
    exposure: 0.96,
  },
  {
    hour: 4.5, // Pre-dawn Deep Indigo
    zenith: 0x090e22,
    mid: 0x1b203c,
    horizon: 0x3b2c44,
    sun: 0xf09d6b,
    sunLight: 0x9980a8,
    hemiSky: 0x333a5c,
    hemiGround: 0x1b1619,
    sunIntensity: 0.36,
    hemiIntensity: 0.42,
    nightFactor: 0.88,
    exposure: 1.0,
  },
  {
    hour: 6.0, // Golden-Rose Sunrise!
    zenith: 0x243b6b,
    mid: 0xb6605c,
    horizon: 0xf4a259,
    sun: 0xffe29a,
    sunLight: 0xffb36c,
    hemiSky: 0xf6b98a,
    hemiGround: 0x4a3528,
    sunIntensity: 2.05,
    hemiIntensity: 0.85,
    nightFactor: 0.14,
    exposure: 1.12,
  },
  {
    hour: 8.2, // Warm Morning Sunshine
    zenith: 0x2c6eb5,
    mid: 0x6da6dc,
    horizon: 0xd9d8c8,
    sun: 0xfff4d6,
    sunLight: 0xffe4b8,
    hemiSky: 0xaad4f5,
    hemiGround: 0x614e3a,
    sunIntensity: 2.55,
    hemiIntensity: 1.08,
    nightFactor: 0.0,
    exposure: 1.16,
  },
  {
    hour: 12.5, // Bright Crisp Indian Daylight
    zenith: 0x1e60a8,
    mid: 0x5c9cd9,
    horizon: 0xcbe0ee,
    sun: 0xfffaf0,
    sunLight: 0xfff1dc,
    hemiSky: 0xb8dcf8,
    hemiGround: 0x6b563f,
    sunIntensity: 2.75,
    hemiIntensity: 1.18,
    nightFactor: 0.0,
    exposure: 1.18,
  },
  {
    hour: 16.2, // Warm Late Afternoon
    zenith: 0x245694,
    mid: 0x7a8ca8,
    horizon: 0xe6b57e,
    sun: 0xffe5a8,
    sunLight: 0xffcb88,
    hemiSky: 0xe8c49a,
    hemiGround: 0x543d2c,
    sunIntensity: 2.45,
    hemiIntensity: 1.0,
    nightFactor: 0.0,
    exposure: 1.14,
  },
  {
    hour: 17.7, // Signature Golden Sunset (starting moment!)
    zenith: 0x1e2849,
    mid: 0x8e4b48,
    horizon: 0xe3884c,
    sun: 0xffe19c,
    sunLight: 0xffb163,
    hemiSky: 0xf4b678,
    hemiGround: 0x3b2c25,
    sunIntensity: 2.25,
    hemiIntensity: 0.9,
    nightFactor: 0.08,
    exposure: 1.12,
  },
  {
    hour: 19.0, // Deep Amber-Violet Dusk
    zenith: 0x0d132b,
    mid: 0x3a253d,
    horizon: 0x8c4239,
    sun: 0xff8a4c,
    sunLight: 0xd47652,
    hemiSky: 0x5e4a63,
    hemiGround: 0x21191a,
    sunIntensity: 0.72,
    hemiIntensity: 0.52,
    nightFactor: 0.65,
    exposure: 1.02,
  },
  {
    hour: 20.5, // Starlit Indian Highway Night
    zenith: 0x060a18,
    mid: 0x0e172e,
    horizon: 0x19233d,
    sun: 0xa6bfe3,
    sunLight: 0x7390bc,
    hemiSky: 0x223254,
    hemiGround: 0x131113,
    sunIntensity: 0.3,
    hemiIntensity: 0.36,
    nightFactor: 1.0,
    exposure: 0.96,
  },
  {
    hour: 24.0, // Wrap seamlessly to 0.0
    zenith: 0x050814,
    mid: 0x0c1428,
    horizon: 0x162038,
    sun: 0x9db8e0,
    sunLight: 0x6f8db8,
    hemiSky: 0x203052,
    hemiGround: 0x121012,
    sunIntensity: 0.28,
    hemiIntensity: 0.34,
    nightFactor: 1.0,
    exposure: 0.96,
  },
];

const _cA = new THREE.Color();
const _cB = new THREE.Color();

function lerpHex(hexA: number, hexB: number, t: number, out: THREE.Color): void {
  _cA.setHex(hexA);
  _cB.setHex(hexB);
  out.copy(_cA).lerp(_cB, t);
}

function getPhaseLabel(hour: number): string {
  if (hour >= 5.2 && hour < 7.2) return 'Sunrise';
  if (hour >= 7.2 && hour < 11.0) return 'Morning';
  if (hour >= 11.0 && hour < 15.8) return 'Daylight';
  if (hour >= 15.8 && hour < 17.3) return 'Afternoon';
  if (hour >= 17.3 && hour < 18.6) return 'Golden Sunset';
  if (hour >= 18.6 && hour < 19.9) return 'Dusk';
  return 'Highway Night';
}

function formatClock(hour: number): string {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export class DayNightCycle {
  // Full 24-hour cycle completes very gradually (~13.5 minutes = 810s)
  // Starts at 17:32 (Golden Sunset) -> shifts smoothly into Dusk & Starlit Night over 2-3 songs -> Sunrise -> Bright Day!
  private readonly cycleDurationSeconds = 810;
  private readonly startHour = 17.55;

  public readonly state: DayCycleOutputs = {
    zenithColor: new THREE.Color(0x1e2849),
    midSkyColor: new THREE.Color(0x8e4b48),
    horizonColor: new THREE.Color(0xe3884c),
    sunColor: new THREE.Color(0xffe19c),
    sunDir: new THREE.Vector3(-0.34, 0.14, -0.93).normalize(),
    hemiSkyColor: new THREE.Color(0xf4b678),
    hemiGroundColor: new THREE.Color(0x3b2c25),
    sunLightColor: new THREE.Color(0xffb163),
    sunIntensity: 2.25,
    hemiIntensity: 0.9,
    nightFactor: 0.08,
    cabinLightIntensity: 1.35,
    exposure: 1.12,
    hours24: 17.55,
    timeLabel: '17:33',
    phaseLabel: 'Golden Sunset',
  };

  public update(elapsedSeconds: number): DayCycleOutputs {
    const hours = (this.startHour + (elapsedSeconds / this.cycleDurationSeconds) * 24) % 24;

    // Find bracketing keyframes
    let a = KEYFRAMES[0];
    let b = KEYFRAMES[KEYFRAMES.length - 1];
    for (let i = 0; i < KEYFRAMES.length - 1; i++) {
      if (hours >= KEYFRAMES[i].hour && hours <= KEYFRAMES[i + 1].hour) {
        a = KEYFRAMES[i];
        b = KEYFRAMES[i + 1];
        break;
      }
    }

    const span = Math.max(0.0001, b.hour - a.hour);
    const rawT = THREE.MathUtils.clamp((hours - a.hour) / span, 0, 1);
    // Smooth hermite interpolation so lighting transitions feel silk-smooth
    const t = rawT * rawT * (3 - 2 * rawT);

    lerpHex(a.zenith, b.zenith, t, this.state.zenithColor);
    lerpHex(a.mid, b.mid, t, this.state.midSkyColor);
    lerpHex(a.horizon, b.horizon, t, this.state.horizonColor);
    lerpHex(a.sun, b.sun, t, this.state.sunColor);
    lerpHex(a.sunLight, b.sunLight, t, this.state.sunLightColor);
    lerpHex(a.hemiSky, b.hemiSky, t, this.state.hemiSkyColor);
    lerpHex(a.hemiGround, b.hemiGround, t, this.state.hemiGroundColor);

    this.state.sunIntensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, t);
    this.state.hemiIntensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, t);
    this.state.nightFactor = THREE.MathUtils.lerp(a.nightFactor, b.nightFactor, t);
    this.state.exposure = THREE.MathUtils.lerp(a.exposure, b.exposure, t);

    // Warm fluorescent cabin tube light glows noticeably brighter at night!
    this.state.cabinLightIntensity = THREE.MathUtils.lerp(0.85, 2.25, this.state.nightFactor);

    // Smooth solar arc across the windshield horizon (Sunrise at 6:00 on front-right -> Midday high -> Sunset at 18:00 on front-left)
    const dayAngle = ((hours - 6.0) / 12.0) * Math.PI; // 0 at 6am, PI/2 at noon, PI at 6pm
    const sunElev = Math.sin(dayAngle);
    const sunAzimuthX = Math.cos(dayAngle) * 0.62;
    if (sunElev > -0.18) {
      // Sun above or just dipping below the horizon
      this.state.sunDir.set(sunAzimuthX, Math.max(-0.08, sunElev * 0.72), -0.88).normalize();
    } else {
      // Soft moonlight angle high ahead during night
      this.state.sunDir.set(0.28, 0.42, -0.86).normalize();
    }

    this.state.hours24 = hours;
    this.state.timeLabel = formatClock(hours);
    this.state.phaseLabel = getPhaseLabel(hours);

    return this.state;
  }
}
