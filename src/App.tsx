import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Disc3,
  Minus,
  Plus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SPOTIFY_PLAYLIST_TRACKS } from './audio/spotifyPlaylistData';
import {
  PlaylistTrack,
  TruckPlaylistAudio,
  VOLUME_STEPS,
} from './audio/truckPlaylistAudio';
import { BusExperienceEngine, GyroStatus } from './scene/BusExperienceEngine';

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BusExperienceEngine | null>(null);
  const audioRef = useRef<TruckPlaylistAudio | null>(null);
  const vuBarRefs = useRef<Array<HTMLDivElement | null>>([]);
  const captionTimerRef = useRef<number | null>(null);

  const [audioStarted, setAudioStarted] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTrack, setCurrentTrack] = useState<PlaylistTrack>(SPOTIFY_PLAYLIST_TRACKS[0]);
  const [trackNumber, setTrackNumber] = useState(1);
  const [volumeStep, setVolumeStep] = useState<(typeof VOLUME_STEPS)[number]>(VOLUME_STEPS[2]);
  const [timeOfDay, setTimeOfDay] = useState({ clock: '17:33', phase: 'Golden Sunset' });
  const [progress, setProgress] = useState({ currentTime: 0, duration: 0 });
  const [dockVisible, setDockVisible] = useState(true);
  const [driverCaption, setDriverCaption] = useState<string | null>(null);
  const [hoverTarget, setHoverTarget] = useState<'driver' | 'stereo' | null>(null);
  const [gyroStatus, setGyroStatus] = useState<GyroStatus>('unsupported');
  const [webglLost, setWebglLost] = useState(false);
  const [buttonPressed, setButtonPressed] = useState(false);

  const showCaption = useCallback((message: string, durationMs = 2400) => {
    setDriverCaption(message);
    if (captionTimerRef.current !== null) {
      window.clearTimeout(captionTimerRef.current);
    }
    captionTimerRef.current = window.setTimeout(() => {
      setDriverCaption(null);
      captionTimerRef.current = null;
    }, durationMs);
  }, []);

  // Clicking the Bus Driver (or Next Song button) changes the song while keeping current volume
  const handleDriverNextSong = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;

    setButtonPressed(true);
    window.setTimeout(() => setButtonPressed(false), 180);

    engineRef.current?.triggerDriverInteraction();

    try {
      const result = await audio.driverNextSong();
      setAudioStarted(true);
      setIsMuted(false);
      setCurrentTrack(result.track);
      setTrackNumber(result.trackIndex + 1);
      setVolumeStep(result.volumeStep);
      setProgress({ currentTime: 0, duration: 0 });

      if (result.wasStart) {
        showCaption(`Playing: ${result.track.title}`);
      } else {
        showCaption(`${result.driverLine}: ${result.track.title}`);
      }
    } catch {
      showCaption('Tap again to start the playlist');
    }
  }, [showCaption]);

  // Clicking the Stereo Deck cycles volume up & down on the CURRENT song without changing tracks
  const handleStereoClick = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;

    engineRef.current?.triggerDriverInteraction();

    try {
      const result = await audio.cycleStereoVolume();
      setAudioStarted(true);
      setIsMuted(false);
      setVolumeStep(result.volumeStep);

      if (result.wasStart) {
        showCaption(`Playing: ${audio.getCurrentTrack().title} · Vol ${result.volumeStep.percent}%`);
      } else if (result.direction === 'up') {
        showCaption(`Stereo volume up · ${result.volumeStep.percent}%`, 1800);
      } else {
        showCaption(`Stereo volume down · ${result.volumeStep.percent}%`, 1800);
      }
    } catch {
      showCaption('Tap again to adjust stereo volume');
    }
  }, [showCaption]);

  // Direct Volume - / + controls for the current song
  const handleVolumeDelta = useCallback(
    async (delta: 1 | -1) => {
      const audio = audioRef.current;
      if (!audio) return;

      engineRef.current?.triggerDriverInteraction();

      try {
        const result = await audio.changeVolume(delta);
        setAudioStarted(true);
        setIsMuted(false);
        setVolumeStep(result.volumeStep);

        if (result.wasStart) {
          showCaption(`Playing: ${audio.getCurrentTrack().title} · Vol ${result.volumeStep.percent}%`);
        } else if (result.direction === 'max') {
          showCaption(`Volume at max · ${result.volumeStep.percent}%`, 1500);
        } else if (result.direction === 'min') {
          showCaption(`Volume at lowest · ${result.volumeStep.percent}%`, 1500);
        } else {
          showCaption(
            `Volume ${result.direction === 'up' ? 'up' : 'down'} · ${result.volumeStep.percent}%`,
            1500,
          );
        }
      } catch {
        showCaption('Tap again to adjust volume');
      }
    },
    [showCaption],
  );

  const handleToggleGyro = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;

    if (gyroStatus === 'active') {
      engine.disableGyroscope();
      showCaption('Gyroscope off · Drag screen to look around', 2000);
      return;
    }

    const next = await engine.enableGyroscope();
    if (next === 'active') {
      showCaption('Gyroscope on · Move phone to look around cabin', 2200);
    } else if (next === 'denied') {
      showCaption('Motion sensor permission denied in browser settings', 2600);
    } else {
      showCaption('Gyroscope is not available on this device', 2000);
    }
  }, [gyroStatus, showCaption]);

  const driverClickRef = useRef(handleDriverNextSong);
  driverClickRef.current = handleDriverNextSong;

  const stereoClickRef = useRef(handleStereoClick);
  stereoClickRef.current = handleStereoClick;

  const volumeDeltaRef = useRef(handleVolumeDelta);
  volumeDeltaRef.current = handleVolumeDelta;

  const handleToggleMute = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.getIsStarted()) {
      await handleDriverNextSong();
      return;
    }
    const nextMuted = audio.toggleMute();
    setIsMuted(nextMuted);
    showCaption(
      nextMuted ? 'Cabin audio muted' : `Audio restored · ${audio.getVolumeStep().percent}%`,
      1600,
    );
  }, [handleDriverNextSong, showCaption]);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const audio = new TruckPlaylistAudio();
    audio.setOnTrackAutoChange((track, idx) => {
      setCurrentTrack(track);
      setTrackNumber(idx + 1);
      setProgress({ currentTime: 0, duration: 0 });
      showCaption(`Next song: ${track.title}`, 2400);
    });
    audioRef.current = audio;

    let lastHudVuUpdate = 0;
    const engine = new BusExperienceEngine(mount, {
      onDriverClick: () => {
        driverClickRef.current();
      },
      onStereoClick: () => {
        stereoClickRef.current();
      },
      onHoverInteractive: (target) => {
        setHoverTarget(target);
      },
      onAudioSample: (levels) => {
        const energy = audio.getAudioLevels(levels);
        const now = performance.now();
        if (now - lastHudVuUpdate > 42) {
          lastHudVuUpdate = now;
          for (let i = 0; i < vuBarRefs.current.length; i++) {
            const el = vuBarRefs.current[i];
            if (el) {
              const scale = Math.max(0.14, Math.min(1, levels[i] ?? 0.14));
              el.style.transform = `scaleY(${scale.toFixed(2)})`;
            }
          }
        }
        return energy;
      },
      getVolumeFraction: () => audio.getVolumeStep().level,
      getIsPlaying: () => audio.getIsStarted() && !audio.getIsMuted(),
      onTimeOfDayUpdate: (clock, phase) => {
        setTimeOfDay({ clock, phase });
      },
      onPassOncomingTruck: () => {
        if (Math.random() < 0.4) {
          audio.playIndianAirHorn(0.08);
        }
      },
      onGyroStatusChange: (status) => {
        setGyroStatus(status);
      },
      onWebGlContextLost: () => {
        setWebglLost(true);
      },
    });
    engineRef.current = engine;

    const progressTimer = window.setInterval(() => {
      if (!audio.getIsStarted()) return;
      const p = audio.getPlaybackProgress();
      setProgress(p);
    }, 500);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockVisible((prev) => !prev);
      } else if (e.key === 'ArrowUp' || e.key === '+' || e.key === '=') {
        e.preventDefault();
        volumeDeltaRef.current(1);
      } else if (e.key === 'ArrowDown' || e.key === '-') {
        e.preventDefault();
        volumeDeltaRef.current(-1);
      } else if (e.key === ' ' || e.key === 'Enter') {
        if (document.activeElement === document.body) {
          e.preventDefault();
          driverClickRef.current();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearInterval(progressTimer);
      window.removeEventListener('keydown', onKeyDown);
      if (captionTimerRef.current !== null) {
        window.clearTimeout(captionTimerRef.current);
      }
      engine.dispose();
      engineRef.current = null;
      audio.dispose();
      audioRef.current = null;
    };
  }, [showCaption]);

  const promptHint =
    driverCaption ??
    (hoverTarget === 'driver'
      ? 'Click bus driver for next song'
      : hoverTarget === 'stereo'
        ? 'Click stereo to raise or lower volume'
        : null);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#140e0a]">
      {/* Isolated 3D WebGL Viewport Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        aria-label="First-person 3D view inside a moving Indian roadways bus"
      />

      {webglLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#18110c] p-8 text-center">
          <div className="max-w-md space-y-3">
            <h1 className="font-display text-2xl font-semibold text-[#f7ebd9]">
              NH-44 Roadways
            </h1>
            <p className="text-sm text-[#c7b39b]">
              The 3D graphics context was interrupted. Reload the page to resume the bus ride.
            </p>
          </div>
        </div>
      )}

      {/* Subtle Top-Left Atmospheric Scrim + Unboxed Route & Dynamic Time-of-Day Metadata */}
      <header className="pointer-events-none fixed top-0 left-0 right-0 z-10 flex items-start justify-between gap-3 px-4 sm:px-6 py-4 sm:py-5 bg-gradient-to-b from-[#120b07]/75 via-[#120b07]/25 to-transparent">
        <div className="space-y-1 min-w-0">
          <h1 className="font-display text-lg sm:text-2xl font-semibold tracking-tight text-[#fff5e6]">
            NH-44 Roadways
          </h1>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-[#e6cfb3]/90 font-medium">
            <span>Delhi — Jaipur</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{timeOfDay.clock}</span>
            <span className="hidden xs:inline sm:inline">{timeOfDay.phase}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">74 km/h</span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          {gyroStatus !== 'unsupported' && (
            <button
              type="button"
              onClick={handleToggleGyro}
              aria-label={gyroStatus === 'active' ? 'Turn off gyroscope look' : 'Turn on gyroscope look'}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium border rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5a623] whitespace-nowrap shrink-0 cursor-pointer ${
                gyroStatus === 'active'
                  ? 'text-[#1a1008] bg-[#f2a63a] border-[#ffd17a]/40 hover:bg-[#f7b857]'
                  : 'text-[#f5e6d3] bg-[#1a120d]/85 border-[#f5d2a4]/20 hover:bg-[#261a12]'
              }`}
            >
              <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{gyroStatus === 'active' ? 'Gyro On' : 'Gyro'}</span>
            </button>
          )}

          <a
            href={import.meta.env.VITE_GITHUB_URL || 'https://github.com/divyamsharma184/Bus-Driver-Playlist-'}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View project on GitHub"
            className="flex items-center gap-2 px-2.5 sm:px-3 py-2 text-xs font-medium text-[#f5e6d3] bg-[#1a120d]/85 border border-[#f5d2a4]/20 rounded-lg hover:bg-[#261a12] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5a623] whitespace-nowrap shrink-0"
          >
            <svg
              viewBox="0 0 24 24"
              className="w-4 h-4 fill-current text-[#f5e6d3]"
              aria-hidden="true"
            >
              <path d="M12 0.5C5.37 0.5 0 5.87 0 12.5c0 5.3 3.44 9.8 8.21 11.39.6.11.82-.26.82-.58 0-.29-.01-1.05-.02-2.06-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.08 1.84 1.24 1.84 1.24 1.07 1.84 2.81 1.31 3.5 1 .11-.78.42-1.31.76-1.61-2.66-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6.01 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.66.24 2.88.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.62-5.49 5.92.43.37.82 1.1.82 2.22 0 1.6-.01 2.9-.01 3.29 0 .32.22.7.83.58C20.57 22.3 24 17.8 24 12.5 24 5.87 18.63 0.5 12 0.5z" />
            </svg>
            <span className="hidden sm:inline">GitHub</span>
          </a>

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={isMuted ? 'Unmute bus audio' : 'Mute bus audio'}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium text-[#f5e6d3] bg-[#1a120d]/85 border border-[#f5d2a4]/20 rounded-lg hover:bg-[#261a12] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5a623] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isMuted || !audioStarted ? (
              <VolumeX className="w-4 h-4 text-[#e0a96d]" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#ffb74d]" aria-hidden="true" />
            )}
            <span className="hidden sm:inline font-mono tabular-nums">
              {!audioStarted ? 'Off' : isMuted ? 'Muted' : `${volumeStep.percent}%`}
            </span>
          </button>
        </div>
      </header>

      {/* Subtle Interaction Caption */}
      <div
        aria-live="polite"
        className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-20 transition-all duration-200 ${
          dockVisible ? 'bottom-36 sm:bottom-24' : 'bottom-14'
        } ${promptHint ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1'}`}
      >
        {promptHint && (
          <p className="px-4 py-1.5 text-xs sm:text-sm font-medium text-[#fff4e2] bg-[#18100b]/90 border border-[#f5c27a]/25 rounded-lg whitespace-nowrap max-w-[92vw] truncate">
            {promptHint}
          </p>
        )}
      </div>

      {/* Simple Collapsible Bottom Control Dock */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center w-[min(760px,94vw)] pointer-events-none">
        <button
          type="button"
          onClick={() => setDockVisible((v) => !v)}
          className="pointer-events-auto mb-1.5 flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium text-[#e8d5bd] bg-[#18100b]/85 border border-[#f3cca0]/20 rounded-md hover:bg-[#261911] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5a623] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {dockVisible ? (
            <>
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Hide Controls</span>
            </>
          ) : (
            <>
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Show Controls</span>
            </>
          )}
        </button>

        <section
          aria-label="Bus stereo volume and driver song controls"
          className={`pointer-events-auto w-full bg-[#17100b]/92 border border-[#f2c894]/20 rounded-xl px-4 py-3 sm:px-5 sm:py-3.5 shadow-2xl transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            dockVisible
              ? 'translate-y-0 opacity-100'
              : 'translate-y-[130%] opacity-0 pointer-events-none'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
            {/* Left: Now Playing Full-Length Song + Live VU Equalizer */}
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="flex items-end gap-[3px] h-8 px-2 py-1.5 bg-[#0e0906] border border-[#f0c080]/15 rounded-md shrink-0"
                aria-hidden="true"
              >
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div
                    key={idx}
                    ref={(el) => {
                      vuBarRefs.current[idx] = el;
                    }}
                    style={{ transform: 'scaleY(0.16)' }}
                    className={`w-[3px] h-full origin-bottom rounded-[1px] transition-transform duration-75 ${
                      idx >= 6 ? 'bg-[#e85d35]' : 'bg-[#f4a940]'
                    }`}
                  />
                ))}
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-display text-sm sm:text-base font-semibold text-[#fff4e4] truncate">
                    {currentTrack.title}
                  </span>
                  {progress.duration > 0 && (
                    <span className="font-mono text-[11px] tabular-nums text-[#c4ae92] shrink-0">
                      {formatSeconds(progress.currentTime)} / {formatSeconds(progress.duration)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-xs text-[#cbb59a] truncate">
                  <span className="truncate max-w-[170px] sm:max-w-[210px]">
                    {currentTrack.artist}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums shrink-0">
                    {trackNumber}/{SPOTIFY_PLAYLIST_TRACKS.length}
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Simple Volume (- / +) + Driver Next Song Button */}
            <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
              <div
                className="flex items-center bg-[#0f0a07] border border-[#f2c894]/20 rounded-lg overflow-hidden"
                role="group"
                aria-label="Stereo volume"
              >
                <button
                  type="button"
                  onClick={() => handleVolumeDelta(-1)}
                  aria-label="Decrease stereo volume"
                  className="p-2.5 text-[#e8d5bd] hover:bg-[#261a12] active:bg-[#332217] transition-colors cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <span className="px-2 font-mono text-xs tabular-nums text-[#f0ba6e] min-w-[44px] text-center">
                  {volumeStep.percent}%
                </span>
                <button
                  type="button"
                  onClick={() => handleVolumeDelta(1)}
                  aria-label="Increase stereo volume"
                  className="p-2.5 text-[#e8d5bd] hover:bg-[#261a12] active:bg-[#332217] transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleDriverNextSong}
                className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 text-sm font-semibold text-[#1a1008] bg-[#f2a63a] hover:bg-[#f7b857] active:scale-[0.98] rounded-lg transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd17a] whitespace-nowrap shrink-0 cursor-pointer ${
                  buttonPressed ? 'scale-[0.97] bg-[#ffbe5c]' : ''
                }`}
              >
                <Disc3 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{audioStarted ? 'Next Song' : 'Play Playlist'}</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Subtle LinkedIn Corner Watermark */}
      <a
        href="https://www.linkedin.com/in/divyamsharma184/"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Connect with Divyam Sharma on LinkedIn"
        className={`fixed right-4 xl:right-5 z-20 flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-[#f5e6d3]/85 hover:text-[#ffffff] bg-[#140e0a]/65 hover:bg-[#1a120d]/90 border border-[#f5d2a4]/15 hover:border-[#f5d2a4]/35 rounded-md transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5a623] whitespace-nowrap ${
          dockVisible ? 'bottom-[152px] sm:bottom-[104px] xl:bottom-4' : 'bottom-4'
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          className="w-3.5 h-3.5 fill-current text-[#38a3f1] shrink-0"
          aria-hidden="true"
        >
          <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
        </svg>
        <span>in/divyamsharma184</span>
      </a>
    </main>
  );
}
