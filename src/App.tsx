import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Disc3, Volume2, VolumeX } from 'lucide-react';
import { SPOTIFY_PLAYLIST_TRACKS } from './audio/spotifyPlaylistData';
import {
  PlaylistTrack,
  TruckPlaylistAudio,
  VOLUME_STEPS,
} from './audio/truckPlaylistAudio';
import { BusExperienceEngine } from './scene/BusExperienceEngine';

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
  const [volumeStep, setVolumeStep] = useState<(typeof VOLUME_STEPS)[number]>(VOLUME_STEPS[1]);
  const [timeOfDay, setTimeOfDay] = useState({ clock: '17:33', phase: 'Golden Sunset' });
  const [progress, setProgress] = useState({ currentTime: 0, duration: 0 });
  const [dockVisible, setDockVisible] = useState(true);
  const [driverCaption, setDriverCaption] = useState<string | null>(null);
  const [hoverTarget, setHoverTarget] = useState<'driver' | 'stereo' | null>(null);
  const [webglLost, setWebglLost] = useState(false);
  const [buttonPressed, setButtonPressed] = useState(false);

  const showCaption = useCallback((message: string, durationMs = 2800) => {
    setDriverCaption(message);
    if (captionTimerRef.current !== null) {
      window.clearTimeout(captionTimerRef.current);
    }
    captionTimerRef.current = window.setTimeout(() => {
      setDriverCaption(null);
      captionTimerRef.current = null;
    }, durationMs);
  }, []);

  const handleDriverInteraction = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;

    setButtonPressed(true);
    window.setTimeout(() => setButtonPressed(false), 180);

    engineRef.current?.triggerDriverInteraction();

    try {
      const result = await audio.driverChangeSongAndBoostVolume();
      setAudioStarted(true);
      setIsMuted(false);
      setCurrentTrack(result.track);
      setTrackNumber(result.trackIndex + 1);
      setVolumeStep(result.volumeStep);
      setProgress({ currentTime: 0, duration: 0 });

      if (result.wasStart) {
        showCaption(`Playing from start: ${result.track.title} · Volume ${result.volumeStep.percent}%`);
      } else {
        showCaption(`${result.driverLine} · Volume ${result.volumeStep.percent}%`);
      }
    } catch {
      showCaption('Tap again to start the cassette playlist');
    }
  }, [showCaption]);

  const driverClickRef = useRef(handleDriverInteraction);
  driverClickRef.current = handleDriverInteraction;

  const handleToggleMute = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.getIsStarted()) {
      await handleDriverInteraction();
      return;
    }
    const nextMuted = audio.toggleMute();
    setIsMuted(nextMuted);
    showCaption(
      nextMuted ? 'Cabin audio muted' : `Audio restored · Volume ${audio.getVolumeStep().percent}%`,
      1800,
    );
  }, [handleDriverInteraction, showCaption]);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const audio = new TruckPlaylistAudio();
    audio.setOnTrackAutoChange((track, idx) => {
      setCurrentTrack(track);
      setTrackNumber(idx + 1);
      setProgress({ currentTime: 0, duration: 0 });
      showCaption(`Next full track: ${track.title}`, 2400);
    });
    audioRef.current = audio;

    let lastHudVuUpdate = 0;
    const engine = new BusExperienceEngine(mount, {
      onDriverClick: () => {
        driverClickRef.current();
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
      ? 'Click bus driver to change song and boost volume'
      : hoverTarget === 'stereo'
        ? 'Click cassette deck to ask driver for next song and higher volume'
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
      <header className="pointer-events-none fixed top-0 left-0 right-0 z-10 flex items-start justify-between px-6 py-5 bg-gradient-to-b from-[#120b07]/75 via-[#120b07]/25 to-transparent">
        <div className="space-y-1">
          <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#fff5e6]">
            NH-44 Roadways
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#e6cfb3]/90 font-medium">
            <span>Delhi — Jaipur</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{timeOfDay.clock}</span>
            <span>{timeOfDay.phase}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">74 km/h</span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          <a
            href={import.meta.env.VITE_GITHUB_URL || 'https://github.com/divyamsharma184/Bus-Driver-Playlist-'}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View project on GitHub"
            className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#f5e6d3] bg-[#1a120d]/85 border border-[#f5d2a4]/20 rounded-lg hover:bg-[#261a12] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5a623] whitespace-nowrap shrink-0"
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
            className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#f5e6d3] bg-[#1a120d]/85 border border-[#f5d2a4]/20 rounded-lg hover:bg-[#261a12] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5a623] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isMuted || !audioStarted ? (
              <VolumeX className="w-4 h-4 text-[#e0a96d]" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#ffb74d]" aria-hidden="true" />
            )}
            <span className="font-mono tabular-nums">
              {!audioStarted ? 'Sound Off' : isMuted ? 'Muted' : `${volumeStep.percent}%`}
            </span>
          </button>
        </div>
      </header>

      {/* Subtle Driver Interaction Caption */}
      <div
        aria-live="polite"
        className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-20 transition-all duration-200 ${
          dockVisible ? 'bottom-28 sm:bottom-24' : 'bottom-14'
        } ${promptHint ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1'}`}
      >
        {promptHint && (
          <p className="px-4 py-1.5 text-xs sm:text-sm font-medium text-[#fff4e2] bg-[#18100b]/90 border border-[#f5c27a]/25 rounded-lg whitespace-nowrap max-w-[92vw] truncate">
            {promptHint}
          </p>
        )}
      </div>

      {/* Unified Collapsible Bottom Control Dock */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center w-[min(740px,94vw)] pointer-events-none">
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
          aria-label="Bus cassette player and driver interaction"
          className={`pointer-events-auto w-full bg-[#17100b]/92 border border-[#f2c894]/20 rounded-xl px-4 py-3 sm:px-5 sm:py-3.5 shadow-2xl transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            dockVisible
              ? 'translate-y-0 opacity-100'
              : 'translate-y-[130%] opacity-0 pointer-events-none'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-5">
            {/* Left: Now Playing Full-Length Song + Live VU Equalizer */}
            <div className="flex items-center gap-3.5 min-w-0">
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
                  <span className="truncate max-w-[180px] sm:max-w-[220px]">
                    {currentTrack.artist}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums shrink-0">
                    {trackNumber}/{SPOTIFY_PLAYLIST_TRACKS.length}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-[#f0ba6e] shrink-0">
                    Vol {volumeStep.percent}%
                  </span>
                </div>
              </div>
            </div>

            {/* Right: The Single Primary Driver Interaction Button */}
            <button
              type="button"
              onClick={handleDriverInteraction}
              className={`flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#1a1008] bg-[#f2a63a] hover:bg-[#f7b857] active:scale-[0.98] rounded-lg transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd17a] whitespace-nowrap shrink-0 cursor-pointer ${
                buttonPressed ? 'scale-[0.97] bg-[#ffbe5c]' : ''
              }`}
            >
              <Disc3 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {audioStarted ? 'Next Song & Boost Volume' : 'Play Playlist & Ride'}
              </span>
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
