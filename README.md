<p align="center">
  <img src="./public/logo.svg" alt="NH-44 Roadways Logo" width="104" height="104" />
</p>

<h1 align="center">NH-44 Roadways — 3D Indian Bus Ride &amp; Bus Driver Songs Playlist</h1>

<p align="center">
  Take an interactive first-person 3D Indian roadways bus ride down National Highway 44 with 30 classic 90s bus driver songs, truck driver Hindi hits (Kumar Sanu, Alka Yagnik, Udit Narayan, Kishore Kumar), sweeping highway curves, mobile gyroscope, and a slow 24-hour sunset-to-sunrise cycle.
</p>

<p align="center">
  <a href="https://nh-44-roadways-first-person-bus-ride-90968592105.asia-east1.run.app/">
    <strong>Live App</strong>
  </a>
  &nbsp;·&nbsp;
  <a href="https://github.com/divyamsharma184/Bus-Driver-Playlist-">
    <strong>GitHub Repository</strong>
  </a>
</p>

<p align="center">
  <code>https://nh-44-roadways-first-person-bus-ride-90968592105.asia-east1.run.app/</code>
</p>

---

## Features

- **First-Person Indian Roadways Cabin (Three.js / WebGL):** Seated at the front-left passenger seat with a riveted roadways interior, split windshield sun-banner (`शुभ लाभ · ALL INDIA PERMIT · NH-44`), swaying marigold garland & nimbu-mirchi, dashboard brass shrine with flickering diya, spinning chrome cabin fan, fluttering window curtain, and quilted engine bonnet.
- **Interactive Articulated Bus Driver:** Sculpted 3D driver in a woven khaki uniform with draped checkered gamcha, gold-rimmed aviators, and two-bone inverse-kinematics arms that grip the steering wheel through turns and reach over to the cassette deck when asked.
- **Simple Tactile Controls & Mobile Gyroscope:** Tap the **3D Bus Driver** (or **Next Song**) to skip to the next full-length song from *Indian Bus Driver's Playlist*, tap the **3D Cassette Stereo** (or `-` / `+`) to raise or lower volume on the current song, and move your phone around with built-in **Gyroscope** support on mobile.
- **Sweeping Curved Highway & Slow 24-Hour Cycle:** Real-time curved NH-44 tarmac, roadside neem trees, milestones, glowing roadside dhabas, overhead NH-44 gantry signs, and colorful `"HORN OK PLEASE"` Tata trucks—transitioning smoothly from Golden Sunset into Starlit Highway Night (with automatic warm bus headlights), Sunrise, and Bright Daylight.

## Controls

| Action | Input |
| --- | --- |
| Start / Next Song | Click **3D Bus Driver**, click **Next Song**, or press `Space` |
| Increase / Decrease Current Song Volume | Click **3D Stereo Deck**, click **`-` / `+`**, or press `ArrowDown` / `ArrowUp` |
| Look Around Cabin (Desktop / Mobile) | Move mouse, drag screen, or enable **Gyro** on mobile phones |
| Hide / Show Controls Dock | Click **Hide Controls** or press `H` |
| Mute / Unmute Audio | Click top-right sound button |

## Tech Stack

- **3D Engine:** Three.js (`WebGLRenderer`, procedural PBR Canvas textures, custom GLSL sky dome shader, analytical 2-bone arm IK, software-WebGL guard)
- **Audio:** YouTube IFrame Player API (full-length tracks with automatic fallback & advance) + Web Audio API (diesel engine, highway wind, mechanical cassette SFX, melodic air horn)
- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Vite

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

To override the in-app GitHub button link, set `VITE_GITHUB_URL` in `.env`:

```bash
VITE_GITHUB_URL="https://github.com/divyamsharma184/Bus-Driver-Playlist-"
```
