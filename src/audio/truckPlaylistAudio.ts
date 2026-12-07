import {
  PlaylistTrack,
  SPOTIFY_PLAYLIST_TRACKS,
} from './spotifyPlaylistData';

export type { PlaylistTrack };

export const VOLUME_STEPS = [
  { level: 0.25, label: 'Soft', percent: 25 },
  { level: 0.45, label: 'Low', percent: 45 },
  { level: 0.68, label: 'Cruise', percent: 68 },
  { level: 0.86, label: 'Loud', percent: 86 },
  { level: 1.0, label: 'Full Blast', percent: 100 },
] as const;

const DRIVER_SONG_REACTIONS = [
  'Driver nods and switches to the next song',
  'Driver reaches over and flips to the next classic',
  'Driver smiles in the mirror and queues the next track',
  'Driver taps the wheel and changes the cassette track',
  'Driver clicks in the next 90s highway hit',
];

interface YTPlayerInstance {
  loadVideoById: (arg: { videoId: string; startSeconds?: number }) => void;
  cueVideoById: (arg: { videoId: string; startSeconds?: number }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  setVolume: (vol: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    elementId: string | HTMLElement,
    options: {
      height?: string | number;
      width?: string | number;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
        onError?: (event: { data: number; target: YTPlayerInstance }) => void;
      };
    },
  ) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (window.YT && window.YT.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTNamespace>((resolve) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      if (window.YT) {
        resolve(window.YT);
      }
    };

    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      document.head.appendChild(tag);
    }
  });

  return ytApiPromise;
}

export class TruckPlaylistAudio {
  // Web Audio API layer for realistic diesel bus engine, highway wind, cassette click & air horn
  private ctx: AudioContext | null = null;
  private ambientMaster: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineLfo: OscillatorNode | null = null;

  // Hidden YouTube IFrame Player for full-length start-to-finish tracks
  private ytHostEl: HTMLDivElement | null = null;
  private ytPlayer: YTPlayerInstance | null = null;
  private ytReady = false;
  private ytPlaying = false;
  private pendingPlayAfterReady = false;
  private candidateIndex = 0;

  private isStarted = false;
  private isMuted = false;
  private trackIndex = 0;
  private volumeStepIndex = 2; // Starts at Cruise (68%)
  private stereoVolumeDir: 1 | -1 = 1;
  private onTrackAutoChange?: (track: PlaylistTrack, index: number) => void;
  private disposed = false;

  constructor() {
    this.initYouTubePlayer();
  }

  public setOnTrackAutoChange(cb: (track: PlaylistTrack, index: number) => void): void {
    this.onTrackAutoChange = cb;
  }

  public getCurrentTrack(): PlaylistTrack {
    return SPOTIFY_PLAYLIST_TRACKS[this.trackIndex];
  }

  public getTrackIndex(): number {
    return this.trackIndex;
  }

  public getTotalTracks(): number {
    return SPOTIFY_PLAYLIST_TRACKS.length;
  }

  public getVolumeStep() {
    return VOLUME_STEPS[this.volumeStepIndex];
  }

  public getIsStarted(): boolean {
    return this.isStarted;
  }

  public getIsMuted(): boolean {
    return this.isMuted;
  }

  public getPlaybackProgress(): { currentTime: number; duration: number } {
    if (!this.ytPlayer || !this.ytReady || !this.isStarted) {
      return { currentTime: 0, duration: 0 };
    }
    try {
      const currentTime = this.ytPlayer.getCurrentTime() || 0;
      const duration = this.ytPlayer.getDuration() || 0;
      return { currentTime, duration };
    } catch {
      return { currentTime: 0, duration: 0 };
    }
  }

  public getDriverReactionLine(): string {
    return DRIVER_SONG_REACTIONS[this.trackIndex % DRIVER_SONG_REACTIONS.length];
  }

  private initYouTubePlayer(): void {
    // Create discreet offscreen host element for YouTube audio playback
    const host = document.createElement('div');
    host.style.position = 'fixed';
    host.style.width = '200px';
    host.style.height = '200px';
    host.style.bottom = '-240px';
    host.style.right = '-240px';
    host.style.opacity = '0.001';
    host.style.pointerEvents = 'none';
    host.setAttribute('aria-hidden', 'true');
    const inner = document.createElement('div');
    host.appendChild(inner);
    document.body.appendChild(host);
    this.ytHostEl = host;

    loadYouTubeIframeApi().then((YT) => {
      if (this.disposed || !this.ytHostEl) return;
      const firstTrack = SPOTIFY_PLAYLIST_TRACKS[0];
      this.ytPlayer = new YT.Player(inner, {
        width: 200,
        height: 200,
        videoId: firstTrack?.youtubeIds[0] ?? '',
        playerVars: {
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: (e) => {
            if (this.disposed) return;
            this.ytReady = true;
            e.target.setVolume(VOLUME_STEPS[this.volumeStepIndex].percent);
            if (this.pendingPlayAfterReady) {
              this.pendingPlayAfterReady = false;
              this.playCurrentTrackFromStart();
            }
          },
          onStateChange: (e) => {
            if (this.disposed) return;
            // 1 = PLAYING, 0 = ENDED
            this.ytPlaying = e.data === 1;
            if (e.data === 0 && this.isStarted) {
              this.advanceTrackAutomatically();
            }
          },
          onError: () => {
            if (this.disposed || !this.isStarted) return;
            this.tryNextCandidateOrSkip();
          },
        },
      });
    });
  }

  private playCurrentTrackFromStart(): void {
    if (!this.ytPlayer || !this.ytReady) {
      this.pendingPlayAfterReady = true;
      return;
    }
    const track = this.getCurrentTrack();
    const videoId = track.youtubeIds[this.candidateIndex] ?? track.youtubeIds[0];
    if (!videoId) {
      this.advanceTrackAutomatically();
      return;
    }
    try {
      if (this.isMuted) {
        this.ytPlayer.mute();
      } else {
        this.ytPlayer.unMute();
        this.ytPlayer.setVolume(VOLUME_STEPS[this.volumeStepIndex].percent);
      }
      // Explicitly start at 0 seconds so every song plays from start to finish!
      this.ytPlayer.loadVideoById({ videoId, startSeconds: 0 });
    } catch {
      this.tryNextCandidateOrSkip();
    }
  }

  private tryNextCandidateOrSkip(): void {
    const track = this.getCurrentTrack();
    if (this.candidateIndex + 1 < track.youtubeIds.length) {
      this.candidateIndex += 1;
      this.playCurrentTrackFromStart();
      return;
    }
    // All candidate IDs for this song failed to embed -> smoothly skip to next song
    this.advanceTrackAutomatically();
  }

  private advanceTrackAutomatically(): void {
    this.trackIndex = (this.trackIndex + 1) % SPOTIFY_PLAYLIST_TRACKS.length;
    this.candidateIndex = 0;
    this.playCassetteClickSfx();
    this.playCurrentTrackFromStart();
    this.onTrackAutoChange?.(this.getCurrentTrack(), this.trackIndex);
  }

  private initAmbientWebAudio(): void {
    if (this.ctx) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx();

    // Warm pink noise buffer for highway wind & cassette deck SFX
    const length = this.ctx.sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.018) * 1.4;
    }

    this.ambientMaster = this.ctx.createGain();
    this.ambientMaster.gain.value = this.isMuted ? 0 : 0.14;
    this.ambientMaster.connect(this.ctx.destination);

    // 1. Ashok Leyland / Tata diesel engine low-frequency hum
    const engFilter = this.ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 112;
    engFilter.Q.value = 1.6;

    const engGain = this.ctx.createGain();
    engGain.gain.value = 0.34;

    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 44;

    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 88.5;

    this.engineLfo = this.ctx.createOscillator();
    this.engineLfo.type = 'sine';
    this.engineLfo.frequency.value = 12.6;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.06;
    this.engineLfo.connect(lfoGain);
    lfoGain.connect(engGain.gain);

    this.engineOsc1.connect(engFilter);
    this.engineOsc2.connect(engFilter);
    engFilter.connect(engGain);
    engGain.connect(this.ambientMaster);

    this.engineOsc1.start();
    this.engineOsc2.start();
    this.engineLfo.start();

    // 2. Soft open-window highway wind & tire hum
    const roadSource = this.ctx.createBufferSource();
    roadSource.buffer = this.noiseBuffer;
    roadSource.loop = true;

    const roadFilter = this.ctx.createBiquadFilter();
    roadFilter.type = 'bandpass';
    roadFilter.frequency.value = 300;
    roadFilter.Q.value = 0.7;

    const roadGain = this.ctx.createGain();
    roadGain.gain.value = 0.35;

    roadSource.connect(roadFilter);
    roadFilter.connect(roadGain);
    roadGain.connect(this.ambientMaster);
    roadSource.start();
  }

  /**
   * Click Bus Driver (or Next Song button):
   * - First press: starts full-length YouTube song #1 from 0:00 + diesel bus ambience.
   * - Subsequent presses: skips to the next full-length song from 0:00 while keeping current volume!
   */
  public async driverNextSong(): Promise<{
    track: PlaylistTrack;
    trackIndex: number;
    volumeStep: (typeof VOLUME_STEPS)[number];
    wasStart: boolean;
    driverLine: string;
  }> {
    this.initAmbientWebAudio();
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    const wasStart = !this.isStarted;
    if (wasStart) {
      this.isStarted = true;
      this.candidateIndex = 0;
      this.playCassetteClickSfx();
      this.playCurrentTrackFromStart();
      return {
        track: this.getCurrentTrack(),
        trackIndex: this.trackIndex,
        volumeStep: this.getVolumeStep(),
        wasStart: true,
        driverLine: 'Driver starts the playlist from the beginning',
      };
    }

    if (this.isMuted) {
      this.setMuted(false);
    }

    this.trackIndex = (this.trackIndex + 1) % SPOTIFY_PLAYLIST_TRACKS.length;
    this.candidateIndex = 0;

    this.playCassetteClickSfx();
    this.playCurrentTrackFromStart();

    return {
      track: this.getCurrentTrack(),
      trackIndex: this.trackIndex,
      volumeStep: this.getVolumeStep(),
      wasStart: false,
      driverLine: this.getDriverReactionLine(),
    };
  }

  private applyCurrentVolume(): void {
    const step = VOLUME_STEPS[this.volumeStepIndex];
    if (this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.unMute();
        this.ytPlayer.setVolume(step.percent);
      } catch {
        // Ignore transient player state
      }
    }
  }

  /**
   * Adjust volume up (+1) or down (-1) on the CURRENT song without changing tracks.
   */
  public async changeVolume(delta: 1 | -1): Promise<{
    volumeStep: (typeof VOLUME_STEPS)[number];
    direction: 'up' | 'down' | 'min' | 'max';
    wasStart: boolean;
  }> {
    this.initAmbientWebAudio();
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    if (!this.isStarted) {
      this.isStarted = true;
      this.candidateIndex = 0;
      this.playCassetteClickSfx();
      this.playCurrentTrackFromStart();
      return {
        volumeStep: this.getVolumeStep(),
        direction: delta > 0 ? 'up' : 'down',
        wasStart: true,
      };
    }

    if (this.isMuted) {
      this.setMuted(false);
    }

    const prevIndex = this.volumeStepIndex;
    const nextIndex = Math.max(0, Math.min(VOLUME_STEPS.length - 1, this.volumeStepIndex + delta));
    this.volumeStepIndex = nextIndex;
    if (nextIndex === VOLUME_STEPS.length - 1) {
      this.stereoVolumeDir = -1;
    } else if (nextIndex === 0) {
      this.stereoVolumeDir = 1;
    } else {
      this.stereoVolumeDir = delta;
    }

    this.applyCurrentVolume();
    this.playKnobClickSfx(delta > 0);

    if (nextIndex === VOLUME_STEPS.length - 1 && prevIndex !== nextIndex) {
      window.setTimeout(() => this.playIndianAirHorn(0.1), 420);
    }

    let direction: 'up' | 'down' | 'min' | 'max';
    if (nextIndex === prevIndex) {
      direction = delta > 0 ? 'max' : 'min';
    } else {
      direction = delta > 0 ? 'up' : 'down';
    }

    return {
      volumeStep: VOLUME_STEPS[this.volumeStepIndex],
      direction,
      wasStart: false,
    };
  }

  /**
   * Click 3D Stereo Deck: smoothly increases volume up to 100%, then decreases down to 25%,
   * always staying on the current song!
   */
  public async cycleStereoVolume(): Promise<{
    volumeStep: (typeof VOLUME_STEPS)[number];
    direction: 'up' | 'down' | 'min' | 'max';
    wasStart: boolean;
  }> {
    if (!this.isStarted) {
      return this.changeVolume(1);
    }
    if (this.volumeStepIndex >= VOLUME_STEPS.length - 1) {
      this.stereoVolumeDir = -1;
    } else if (this.volumeStepIndex <= 0) {
      this.stereoVolumeDir = 1;
    }
    return this.changeVolume(this.stereoVolumeDir);
  }

  private playKnobClickSfx(isUp: boolean): void {
    if (!this.ctx || !this.ambientMaster) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isUp ? 360 : 250, now);
    osc.frequency.exponentialRampToValueAtTime(isUp ? 540 : 160, now + 0.045);
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(g);
    g.connect(this.ambientMaster);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (this.ctx && this.ambientMaster) {
      const now = this.ctx.currentTime;
      this.ambientMaster.gain.cancelScheduledValues(now);
      this.ambientMaster.gain.setTargetAtTime(muted ? 0 : 0.14, now, 0.04);
    }
    if (this.ytPlayer && this.ytReady) {
      try {
        if (muted) {
          this.ytPlayer.mute();
        } else {
          this.ytPlayer.unMute();
          this.ytPlayer.setVolume(VOLUME_STEPS[this.volumeStepIndex].percent);
        }
      } catch {
        // Ignore transient player state
      }
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.isMuted);
    return this.isMuted;
  }

  public playIndianAirHorn(volume = 0.09): void {
    if (!this.ctx || !this.ambientMaster || this.isMuted || !this.isStarted) return;
    const now = this.ctx.currentTime;
    const notes = [
      { f: 415, start: 0.0, dur: 0.13 },
      { f: 523, start: 0.15, dur: 0.11 },
      { f: 415, start: 0.28, dur: 0.22 },
    ];
    for (const n of notes) {
      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      oscA.type = 'sawtooth';
      oscB.type = 'sawtooth';
      oscA.frequency.setValueAtTime(n.f, now + n.start);
      oscB.frequency.setValueAtTime(n.f * 1.008, now + n.start);
      filter.type = 'bandpass';
      filter.frequency.value = 1080;
      filter.Q.value = 1.6;

      g.gain.setValueAtTime(0.001, now + n.start);
      g.gain.linearRampToValueAtTime(volume, now + n.start + 0.02);
      g.gain.setValueAtTime(volume * 0.9, now + n.start + n.dur - 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + n.start + n.dur);

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(g);
      g.connect(this.ambientMaster);
      oscA.start(now + n.start);
      oscB.start(now + n.start);
      oscA.stop(now + n.start + n.dur + 0.02);
      oscB.stop(now + n.start + n.dur + 0.02);
    }
  }

  private playCassetteClickSfx(): void {
    if (!this.ctx || !this.ambientMaster || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const thudOsc = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thudOsc.type = 'triangle';
    thudOsc.frequency.setValueAtTime(220, now);
    thudOsc.frequency.exponentialRampToValueAtTime(64, now + 0.07);
    thudGain.gain.setValueAtTime(0.95, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    thudOsc.connect(thudGain);
    thudGain.connect(this.ambientMaster);
    thudOsc.start(now);
    thudOsc.stop(now + 0.085);

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1700, now + 0.04);
    bp.frequency.linearRampToValueAtTime(3200, now + 0.19);
    bp.Q.value = 1.5;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, now + 0.03);
    ng.gain.linearRampToValueAtTime(0.45, now + 0.08);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(this.ambientMaster);
    noise.start(now + 0.03);
    noise.stop(now + 0.26);
  }

  /**
   * Expressive volume-scaled 8-band stereo VU signal while YouTube full-length track plays.
   */
  public getAudioLevels(out: number[]): number {
    if (!this.isStarted || this.isMuted || !this.ytPlaying) {
      for (let i = 0; i < out.length; i++) out[i] = 0.05;
      return 0;
    }
    const t = performance.now() * 0.001;
    const volScale = 0.48 + VOLUME_STEPS[this.volumeStepIndex].level * 0.56;
    // Realistic 90s Bollywood dholak + melodic vocal rhythmic contour
    const beatPulse = Math.pow(0.5 + 0.5 * Math.sin(t * 9.8), 3);
    const vocalSwell = 0.5 + 0.5 * Math.sin(t * 2.4 + this.trackIndex);
    let avg = 0;
    for (let i = 0; i < out.length; i++) {
      const bandWeight = i < 3 ? beatPulse * 0.92 : i < 6 ? vocalSwell * 0.88 : 0.45 + 0.35 * Math.sin(t * 14.2 + i * 1.7);
      const wave = 0.5 + 0.5 * Math.sin(t * (6.2 + i * 1.8) + i * 0.9);
      const val = Math.max(0.08, Math.min(1, (0.2 + bandWeight * 0.55 + wave * 0.25) * volScale));
      out[i] = val;
      avg += val;
    }
    return avg / out.length;
  }

  public dispose(): void {
    this.disposed = true;
    try {
      this.ytPlayer?.destroy();
    } catch {
      // Ignore already destroyed player
    }
    this.ytPlayer = null;
    if (this.ytHostEl && this.ytHostEl.parentNode) {
      this.ytHostEl.parentNode.removeChild(this.ytHostEl);
    }
    this.ytHostEl = null;

    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.engineLfo?.stop();
    } catch {
      // Already stopped
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
