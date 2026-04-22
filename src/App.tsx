import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { localLibraryTracks, streamTracks } from './data/tracks'
import { analyzeDeckBeats, type BeatAnalysis } from './lib/beatAnalysis'
import { fetchWaveformPeaks } from './lib/waveformPeaks'
import { getEmbeddedArtworkDataUrl, getEmbeddedMusicalKey } from './lib/mp3EmbeddedArt'
import {
  ANALYSIS_CACHE_CHANGED,
  loadAnalyzedBpms,
  loadAnalyzedKeys,
} from './lib/trackKeyCache'
import { fetchSoundCloudThumbnailUrl, upscaleSoundCloudArtworkUrl } from './lib/soundcloudArtwork'
import {
  isSoundCloudPlaylistUrl,
  isSoundCloudTrackUrl,
  trackFromSoundcloudUrl,
} from './lib/soundcloudUrl'
import { BeatGlow } from './components/BeatGlow'
import { DeckAudioEngine } from './components/DeckAudioEngine'
import { DeckPartyVideoStrip } from './components/DeckPartyVideoStrip'
import { DeckPitchBpmRow } from './components/DeckPitchBpmRow'
import {
  DualDeckAudioEngine,
  effectiveDeckPlaybackRatesForWaveform,
} from './components/DualDeckAudioEngine'
import { DualDeckWaveformStack } from './components/DualDeckWaveformStack'
import { DeckSourceToggle, type DeckSource } from './components/DeckSourceToggle'
import { DJMixerPanel } from './components/DJMixerPanel'
import { CollabContactDrawer } from './components/CollabContactDrawer'
import { SoundCloudUrlBar } from './components/SoundCloudUrlBar'
import {
  SoundCloudEmbed,
  type SoundCloudBridge,
  type SoundCloudCurrentSoundInfo,
} from './components/SoundCloudEmbed'
import { VinylRecord } from './components/VinylRecord'
import { DiscoBallOverlay } from './components/DiscoBallOverlay'
import { TrackCatalogPanel } from './components/TrackCatalogPanel'

type Swap = 'none' | 'out' | 'in'

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/** Perceptual loudness for SoundCloud widget (0–100) from channel level. */
function soundcloudVolumeFromLevel(chLevel: number) {
  const raw = Math.max(0, Math.min(1, chLevel / 100))
  return Math.round(100 * Math.pow(raw, 0.52))
}

function App() {
  const [deckSource, setDeckSource] = useState<DeckSource>('stream')
  const [streamIndex, setStreamIndex] = useState(0)
  const [libraryIndexA, setLibraryIndexA] = useState(0)
  const [libraryIndexB, setLibraryIndexB] = useState(0)
  const [crossfade, setCrossfade] = useState(50)
  const [libraryPlayingA, setLibraryPlayingA] = useState(false)
  const [libraryPlayingB, setLibraryPlayingB] = useState(false)
  const [libraryDeckReadyA, setLibraryDeckReadyA] = useState(false)
  const [libraryDeckReadyB, setLibraryDeckReadyB] = useState(false)
  const [libraryBeatA, setLibraryBeatA] = useState<BeatAnalysis | null>(null)
  const [libraryBeatB, setLibraryBeatB] = useState<BeatAnalysis | null>(null)
  const [libraryBeatSyncOn, setLibraryBeatSyncOn] = useState(true)
  const [libraryDeckRateA, setLibraryDeckRateA] = useState(1)
  const [libraryDeckRateB, setLibraryDeckRateB] = useState(1)
  const [libraryScopeTimeA, setLibraryScopeTimeA] = useState(0)
  const [libraryScopeTimeB, setLibraryScopeTimeB] = useState(0)
  const [librarySeekA, setLibrarySeekA] = useState<{ time: number; id: number } | null>(null)
  const [librarySeekB, setLibrarySeekB] = useState<{ time: number; id: number } | null>(null)
  const [libraryWaveA, setLibraryWaveA] = useState<{
    peaks: Float32Array
    duration: number
  } | null>(null)
  const [libraryWaveB, setLibraryWaveB] = useState<{
    peaks: Float32Array
    duration: number
  } | null>(null)
  const [libraryWaveLoadingA, setLibraryWaveLoadingA] = useState(false)
  const [libraryWaveLoadingB, setLibraryWaveLoadingB] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [widgetReady, setWidgetReady] = useState(false)
  const [deckReadyId, setDeckReadyId] = useState<string | null>(null)
  const [swap, setSwap] = useState<Swap>('none')
  const [chLevel, setChLevel] = useState(100)
  const [fxGain, setFxGain] = useState(50)
  const [fxReverb, setFxReverb] = useState(50)
  const [fxHigh, setFxHigh] = useState(50)
  const [fxMid, setFxMid] = useState(50)
  const [fxLow, setFxLow] = useState(50)
  const [fxFilter, setFxFilter] = useState(50)
  const wasPlayingRef = useRef(false)
  const resumeWithDeckRef = useRef(false)
  const directionRef = useRef(1)
  const scRef = useRef<SoundCloudBridge | null>(null)
  const streamAutoplayAfterLoadRef = useRef(false)

  const [streamUrlDraft, setStreamUrlDraft] = useState('')
  const [streamUrlCommitted, setStreamUrlCommitted] = useState('')
  const [trackCatalogOpen, setTrackCatalogOpen] = useState(false)
  const [analysisCacheTick, setAnalysisCacheTick] = useState(0)

  useEffect(() => {
    const on = () => setAnalysisCacheTick((t) => t + 1)
    window.addEventListener(ANALYSIS_CACHE_CHANGED, on)
    window.addEventListener('storage', on)
    return () => {
      window.removeEventListener(ANALYSIS_CACHE_CHANGED, on)
      window.removeEventListener('storage', on)
    }
  }, [])

  const analyzedKeys = useMemo(() => loadAnalyzedKeys(), [analysisCacheTick])
  const analyzedBpms = useMemo(() => loadAnalyzedBpms(), [analysisCacheTick])

  const streamTracksEffective = useMemo(() => {
    const c = streamUrlCommitted.trim()
    if (c && isSoundCloudTrackUrl(c)) {
      if (isSoundCloudPlaylistUrl(c)) {
        return [trackFromSoundcloudUrl(c)]
      }
      return [trackFromSoundcloudUrl(c), ...streamTracks]
    }
    return streamTracks
  }, [streamUrlCommitted])

  const soundcloudPlaylistMode = useMemo(
    () =>
      deckSource === 'stream' &&
      streamUrlCommitted.trim() !== '' &&
      isSoundCloudPlaylistUrl(streamUrlCommitted.trim()),
    [deckSource, streamUrlCommitted],
  )

  const applyStreamUrl = useCallback(() => {
    const t = streamUrlDraft.trim()
    const next = !t ? '' : isSoundCloudTrackUrl(t) ? t : ''
    setStreamUrlCommitted((prev) => {
      if (prev === next) return prev
      queueMicrotask(() => setStreamIndex(0))
      return next
    })
  }, [streamUrlDraft])

  const trackStream =
    streamTracksEffective.length === 0
      ? null
      : streamTracksEffective[Math.min(streamIndex, streamTracksEffective.length - 1)]

  const libLen = localLibraryTracks.length
  const safeLibA = libLen === 0 ? 0 : Math.min(libraryIndexA, libLen - 1)
  const safeLibB = libLen === 0 ? 0 : Math.min(libraryIndexB, libLen - 1)
  const trackA = deckSource === 'library' && libLen > 0 ? localLibraryTracks[safeLibA] : null
  const trackB = deckSource === 'library' && libLen > 0 ? localLibraryTracks[safeLibB] : null

  const catalogKeyA = useMemo(() => {
    if (!trackA?.id) return undefined
    const k = analyzedKeys[trackA.id]
    return k?.trim() ? k.trim() : undefined
  }, [trackA?.id, analyzedKeys])

  const catalogKeyB = useMemo(() => {
    if (!trackB?.id) return undefined
    const k = analyzedKeys[trackB.id]
    return k?.trim() ? k.trim() : undefined
  }, [trackB?.id, analyzedKeys])

  const libraryDualMode =
    deckSource === 'library' && Boolean(trackA?.deckAudioUrl && trackB?.deckAudioUrl)
  const librarySingleLocal =
    deckSource === 'library' &&
    !libraryDualMode &&
    Boolean(trackA?.deckAudioUrl ?? trackB?.deckAudioUrl)
  const librarySingleTrack =
    librarySingleLocal && trackA?.deckAudioUrl ? trackA : librarySingleLocal ? trackB : null

  const track =
    deckSource === 'stream'
      ? trackStream
      : librarySingleLocal && librarySingleTrack
        ? librarySingleTrack
        : trackA

  const multi =
    (deckSource === 'stream' ? streamTracksEffective.length : localLibraryTracks.length) > 1 ||
    soundcloudPlaylistMode
  const hasLocalDeck =
    deckSource === 'stream'
      ? Boolean(track?.deckAudioUrl)
      : libraryDualMode || librarySingleLocal

  const librarySingleReady =
    Boolean(librarySingleTrack?.id) && deckReadyId === librarySingleTrack!.id

  const deckTransportReady =
    deckSource === 'stream'
      ? track
        ? hasLocalDeck
          ? deckReadyId === track.id
          : widgetReady
        : false
      : libLen > 0 && hasLocalDeck
        ? libraryDualMode
          ? libraryDeckReadyA || libraryDeckReadyB
          : librarySingleReady
        : false

  const [soundcloudArtworkUrl, setSoundcloudArtworkUrl] = useState<string | null>(null)
  /** Stream + playlist URL: current track title/artist/art from the widget. */
  const [playlistSoundInfo, setPlaylistSoundInfo] = useState<SoundCloudCurrentSoundInfo | null>(null)
  /** Library: embedded label art per deck (ID3 APIC), when dual or single. */
  const [libraryEmbeddedArtUrlA, setLibraryEmbeddedArtUrlA] = useState<string | null>(null)
  const [libraryEmbeddedArtUrlB, setLibraryEmbeddedArtUrlB] = useState<string | null>(null)
  const [libraryEmbeddedKeyA, setLibraryEmbeddedKeyA] = useState<string | null>(null)
  const [libraryEmbeddedKeyB, setLibraryEmbeddedKeyB] = useState<string | null>(null)

  useEffect(() => {
    queueMicrotask(() => setPlaylistSoundInfo(null))
  }, [streamUrlCommitted])

  const libraryArtSource =
    deckSource === 'library' && libLen > 0
      ? libraryDualMode
        ? crossfade >= 50
          ? trackB
          : trackA
        : librarySingleTrack
      : null

  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) setLibraryEmbeddedArtUrlA(null)
    })
    if (deckSource !== 'library' || !trackA?.deckAudioUrl) {
      return () => {
        cancelled = true
      }
    }
    void getEmbeddedArtworkDataUrl(trackA.deckAudioUrl).then((artUrl) => {
      if (!cancelled) setLibraryEmbeddedArtUrlA(artUrl)
    })
    return () => {
      cancelled = true
    }
  }, [deckSource, trackA?.id, trackA?.deckAudioUrl])

  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) setLibraryEmbeddedArtUrlB(null)
    })
    if (deckSource !== 'library' || !trackB?.deckAudioUrl) {
      return () => {
        cancelled = true
      }
    }
    void getEmbeddedArtworkDataUrl(trackB.deckAudioUrl).then((artUrl) => {
      if (!cancelled) setLibraryEmbeddedArtUrlB(artUrl)
    })
    return () => {
      cancelled = true
    }
  }, [deckSource, trackB?.id, trackB?.deckAudioUrl])

  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) setLibraryEmbeddedKeyA(null)
    })
    if (deckSource !== 'library' || !trackA?.deckAudioUrl || trackA.musicalKey || catalogKeyA) {
      return () => {
        cancelled = true
      }
    }
    void getEmbeddedMusicalKey(trackA.deckAudioUrl).then((k) => {
      if (!cancelled) setLibraryEmbeddedKeyA(k)
    })
    return () => {
      cancelled = true
    }
  }, [deckSource, trackA?.id, trackA?.deckAudioUrl, trackA?.musicalKey, catalogKeyA])

  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) setLibraryEmbeddedKeyB(null)
    })
    if (deckSource !== 'library' || !trackB?.deckAudioUrl || trackB.musicalKey || catalogKeyB) {
      return () => {
        cancelled = true
      }
    }
    void getEmbeddedMusicalKey(trackB.deckAudioUrl).then((k) => {
      if (!cancelled) setLibraryEmbeddedKeyB(k)
    })
    return () => {
      cancelled = true
    }
  }, [deckSource, trackB?.id, trackB?.deckAudioUrl, trackB?.musicalKey, catalogKeyB])

  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => {
      if (cancelled) return
      if (!track?.soundcloudUrl || track.soundcloudUrl.length === 0) {
        setSoundcloudArtworkUrl(null)
        return
      }
      setSoundcloudArtworkUrl(null)
      void fetchSoundCloudThumbnailUrl(track.soundcloudUrl).then((url) => {
        if (cancelled) return
        setSoundcloudArtworkUrl(url)
      })
    })
    return () => {
      cancelled = true
    }
  }, [track?.soundcloudUrl, track?.id])

  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) setLibraryBeatA(null)
    })
    if (deckSource !== 'library' || !trackA?.deckAudioUrl) {
      return () => {
        cancelled = true
      }
    }
    void analyzeDeckBeats(trackA.deckAudioUrl, trackA.bpm ?? null).then((r) => {
      if (!cancelled) setLibraryBeatA(r)
    })
    return () => {
      cancelled = true
    }
  }, [deckSource, trackA?.id, trackA?.deckAudioUrl, trackA?.bpm])

  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) setLibraryBeatB(null)
    })
    if (deckSource !== 'library' || !trackB?.deckAudioUrl) {
      return () => {
        cancelled = true
      }
    }
    void analyzeDeckBeats(trackB.deckAudioUrl, trackB.bpm ?? null).then((r) => {
      if (!cancelled) setLibraryBeatB(r)
    })
    return () => {
      cancelled = true
    }
  }, [deckSource, trackB?.id, trackB?.deckAudioUrl, trackB?.bpm])

  useEffect(() => {
    queueMicrotask(() => setLibraryDeckRateA(1))
  }, [trackA?.id])

  useEffect(() => {
    queueMicrotask(() => setLibraryDeckRateB(1))
  }, [trackB?.id])

  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) setLibraryWaveA(null)
    })
    if (deckSource !== 'library' || !trackA?.deckAudioUrl) {
      return () => {
        cancelled = true
      }
    }
    setLibraryWaveLoadingA(true)
    void fetchWaveformPeaks(trackA.deckAudioUrl)
      .then((r) => {
        if (!cancelled) setLibraryWaveA(r)
      })
      .finally(() => {
        if (!cancelled) setLibraryWaveLoadingA(false)
      })
    return () => {
      cancelled = true
    }
  }, [deckSource, trackA?.id, trackA?.deckAudioUrl])

  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) setLibraryWaveB(null)
    })
    if (deckSource !== 'library' || !trackB?.deckAudioUrl) {
      return () => {
        cancelled = true
      }
    }
    setLibraryWaveLoadingB(true)
    void fetchWaveformPeaks(trackB.deckAudioUrl)
      .then((r) => {
        if (!cancelled) setLibraryWaveB(r)
      })
      .finally(() => {
        if (!cancelled) setLibraryWaveLoadingB(false)
      })
    return () => {
      cancelled = true
    }
  }, [deckSource, trackB?.id, trackB?.deckAudioUrl])

  useEffect(() => {
    queueMicrotask(() => setLibraryDeckReadyA(false))
  }, [trackA?.id, trackA?.deckAudioUrl])

  useEffect(() => {
    queueMicrotask(() => setLibraryDeckReadyB(false))
  }, [trackB?.id, trackB?.deckAudioUrl])

  useEffect(() => {
    if (!libraryDualMode) {
      queueMicrotask(() => {
        setLibraryPlayingA(false)
        setLibraryPlayingB(false)
      })
    }
  }, [libraryDualMode])

  const vinylMetaSource =
    deckSource === 'library' && libraryArtSource ? libraryArtSource : track

  const libraryEmbedForVinylMeta = useMemo(() => {
    if (deckSource !== 'library' || !vinylMetaSource?.id) return null
    if (trackA?.id === vinylMetaSource.id) return libraryEmbeddedArtUrlA
    if (trackB?.id === vinylMetaSource.id) return libraryEmbeddedArtUrlB
    return null
  }, [
    deckSource,
    vinylMetaSource?.id,
    trackA?.id,
    trackB?.id,
    libraryEmbeddedArtUrlA,
    libraryEmbeddedArtUrlB,
  ])

  const vinylTrack = useMemo(
    () =>
      vinylMetaSource
        ? {
            ...vinylMetaSource,
            title:
              soundcloudPlaylistMode && playlistSoundInfo?.title
                ? playlistSoundInfo.title
                : vinylMetaSource.title,
            artist:
              soundcloudPlaylistMode && playlistSoundInfo?.artist
                ? playlistSoundInfo.artist
                : vinylMetaSource.artist,
            artworkUrl:
              deckSource === 'stream' &&
              soundcloudPlaylistMode &&
              playlistSoundInfo?.artworkUrl
                ? upscaleSoundCloudArtworkUrl(playlistSoundInfo.artworkUrl)
                : deckSource === 'library'
                  ? libraryEmbedForVinylMeta ?? vinylMetaSource.artworkUrl ?? undefined
                  : vinylMetaSource.artworkUrl ??
                    (deckSource === 'stream' ? soundcloudArtworkUrl ?? undefined : undefined),
          }
        : null,
    [
      vinylMetaSource,
      soundcloudArtworkUrl,
      deckSource,
      libraryEmbedForVinylMeta,
      soundcloudPlaylistMode,
      playlistSoundInfo,
    ],
  )

  const vinylTrackA = useMemo(
    () =>
      trackA && deckSource === 'library'
        ? {
            ...trackA,
            artworkUrl: libraryEmbeddedArtUrlA ?? trackA.artworkUrl,
          }
        : null,
    [deckSource, trackA, libraryEmbeddedArtUrlA],
  )

  const vinylTrackB = useMemo(
    () =>
      trackB && deckSource === 'library'
        ? {
            ...trackB,
            artworkUrl: libraryEmbeddedArtUrlB ?? trackB.artworkUrl,
          }
        : null,
    [deckSource, trackB, libraryEmbeddedArtUrlB],
  )

  const handlePlayState = useCallback((isPlaying: boolean) => {
    setPlaying(isPlaying)
  }, [])

  const handleReadyChange = useCallback((ready: boolean) => {
    setWidgetReady(ready)
  }, [])

  const handleDeckReady = useCallback(() => {
    if (track?.id) setDeckReadyId(track.id)
  }, [track])

  const handleDualDeckAReady = useCallback(() => {
    setLibraryDeckReadyA(true)
  }, [])

  const handleDualDeckBReady = useCallback(() => {
    setLibraryDeckReadyB(true)
  }, [])

  const handleLibraryPlaybackTimes = useCallback((timeA: number, timeB: number) => {
    setLibraryScopeTimeA(timeA)
    setLibraryScopeTimeB(timeB)
  }, [])

  const requestLibrarySeekA = useCallback((timeSec: number) => {
    setLibraryScopeTimeA(timeSec)
    setLibrarySeekA((prev) => ({ time: timeSec, id: (prev?.id ?? 0) + 1 }))
  }, [])

  const requestLibrarySeekB = useCallback((timeSec: number) => {
    setLibraryScopeTimeB(timeSec)
    setLibrarySeekB((prev) => ({ time: timeSec, id: (prev?.id ?? 0) + 1 }))
  }, [])

  useEffect(() => {
    setLibrarySeekA(null)
    setLibrarySeekB(null)
  }, [trackA?.id, trackB?.id])

  useEffect(() => {
    if (!widgetReady || hasLocalDeck) return
    scRef.current?.setVolume(soundcloudVolumeFromLevel(chLevel))
  }, [chLevel, widgetReady, hasLocalDeck])

  const handleDeckSourceChange = useCallback((next: DeckSource) => {
    if (next === deckSource) return
    setPlaying(false)
    setLibraryPlayingA(false)
    setLibraryPlayingB(false)
    setLibraryDeckReadyA(false)
    setLibraryDeckReadyB(false)
    scRef.current?.pause()
    setDeckReadyId(null)
    setSwap('none')
    setDeckSource(next)
  }, [deckSource])

  const togglePlayback = useCallback(() => {
    if (libraryDualMode) return
    if (!deckTransportReady) return
    if (deckSource === 'stream' && swap !== 'none') return
    if (deckSource === 'library' && libLen === 0) return
    if (deckSource === 'stream' && !track) return
    if (hasLocalDeck) {
      setPlaying((p) => !p)
    } else if (playing) {
      scRef.current?.pause()
    } else {
      scRef.current?.play()
    }
  }, [
    deckSource,
    deckTransportReady,
    swap,
    playing,
    hasLocalDeck,
    track,
    libLen,
    libraryDualMode,
  ])

  const toggleLibraryDeckA = useCallback(() => {
    if (!libraryDeckReadyA) return
    setLibraryPlayingA((p) => !p)
  }, [libraryDeckReadyA])

  const toggleLibraryDeckB = useCallback(() => {
    if (!libraryDeckReadyB) return
    setLibraryPlayingB((p) => !p)
  }, [libraryDeckReadyB])

  const advanceLibraryDeck = useCallback((deck: 'A' | 'B', delta: number) => {
    const list = localLibraryTracks
    if (list.length <= 1) return
    if (deck === 'A') {
      setLibraryIndexA((i) => (i + delta + list.length) % list.length)
    } else {
      setLibraryIndexB((i) => (i + delta + list.length) % list.length)
    }
  }, [])

  const startSwap = useCallback(
    (delta: number) => {
      if (swap !== 'none') return

      if (deckSource === 'stream' && soundcloudPlaylistMode && widgetReady) {
        if (delta > 0) scRef.current?.skipToNext()
        else scRef.current?.skipToPrevious()
        return
      }

      if (deckSource === 'library' && libraryDualMode) {
        return
      }

      const list = deckSource === 'stream' ? streamTracksEffective : localLibraryTracks
      if (list.length <= 1) return

      if (deckSource === 'library' && !libraryDualMode) {
        if (trackA?.deckAudioUrl) {
          setLibraryIndexA((i) => (i + delta + list.length) % list.length)
        } else if (trackB?.deckAudioUrl) {
          setLibraryIndexB((i) => (i + delta + list.length) % list.length)
        }
        setPlaying(false)
        setDeckReadyId(null)
        return
      }

      wasPlayingRef.current = playing
      const nextIdx = (streamIndex + delta + list.length) % list.length
      const nextIsDeck = Boolean(list[nextIdx]?.deckAudioUrl)
      streamAutoplayAfterLoadRef.current = playing && !nextIsDeck
      setDeckReadyId(null)
      scRef.current?.pause()
      setPlaying(false)
      if (prefersReducedMotion()) {
        setStreamIndex((i) => {
          const next = (i + delta + streamTracksEffective.length) % streamTracksEffective.length
          resumeWithDeckRef.current = Boolean(streamTracksEffective[next]?.deckAudioUrl)
          return next
        })
        if (wasPlayingRef.current) {
          queueMicrotask(() => {
            if (resumeWithDeckRef.current) setPlaying(true)
          })
        }
        return
      }
      directionRef.current = delta
      setSwap('out')
    },
    [
      deckSource,
      swap,
      playing,
      streamIndex,
      libraryDualMode,
      trackA?.deckAudioUrl,
      trackB?.deckAudioUrl,
      streamTracksEffective,
      soundcloudPlaylistMode,
      widgetReady,
    ],
  )

  const handleDeckAnimationEnd = useCallback(
    (e: React.AnimationEvent<HTMLDivElement>) => {
      if (e.target !== e.currentTarget) return
      if (swap === 'out') {
        if (deckSource === 'stream') {
          setStreamIndex((i) => {
            const next =
              (i + directionRef.current + streamTracksEffective.length) % streamTracksEffective.length
            resumeWithDeckRef.current = Boolean(streamTracksEffective[next]?.deckAudioUrl)
            return next
          })
        }
        setSwap('in')
        return
      }
      if (swap === 'in') {
        setSwap('none')
        if (wasPlayingRef.current) {
          queueMicrotask(() => {
            if (resumeWithDeckRef.current) setPlaying(true)
          })
        }
      }
    },
    [swap, deckSource, streamTracksEffective],
  )

  const deckClass =
    deckSource === 'library'
      ? ''
      : swap === 'out'
        ? 'record-pop-out'
        : swap === 'in'
          ? 'record-pop-in'
          : ''

  const swapActive = deckSource === 'stream' && swap !== 'none'
  const libraryAnyPlaying = libraryPlayingA || libraryPlayingB
  const recordSpinning = libraryDualMode
    ? libraryAnyPlaying && !swapActive
    : playing && !swapActive

  const showSoundCloudEmbed =
    deckSource === 'stream' &&
    track != null &&
    !track.deckAudioUrl &&
    Boolean(track.soundcloudUrl)
  const showLibraryDualEngine =
    deckSource === 'library' &&
    libraryDualMode &&
    Boolean(trackA?.deckAudioUrl && trackB?.deckAudioUrl)
  const showLibrarySingleEngine =
    deckSource === 'library' &&
    librarySingleLocal &&
    Boolean(librarySingleTrack?.deckAudioUrl)
  const showDeckEngine =
    deckSource === 'stream' ? Boolean(track?.deckAudioUrl) : showLibrarySingleEngine

  const libraryBeatSyncHint = useMemo((): 'off' | 'analyzing' | 'ready' | null => {
    if (!libraryDualMode) return null
    if (!libraryBeatSyncOn) return 'off'
    if (!libraryBeatA || !libraryBeatB) return 'analyzing'
    return 'ready'
  }, [libraryDualMode, libraryBeatSyncOn, libraryBeatA, libraryBeatB])

  const libraryScopeRates = useMemo(
    () =>
      effectiveDeckPlaybackRatesForWaveform({
        beatSyncEnabled: libraryBeatSyncOn,
        beatA: libraryBeatA,
        beatB: libraryBeatB,
        playingA: libraryPlayingA,
        playingB: libraryPlayingB,
        rateA: libraryDeckRateA,
        rateB: libraryDeckRateB,
      }),
    [
      libraryBeatSyncOn,
      libraryBeatA,
      libraryBeatB,
      libraryPlayingA,
      libraryPlayingB,
      libraryDeckRateA,
      libraryDeckRateB,
    ],
  )

  const deckFxParams = useMemo(
    () => ({
      gain: fxGain,
      reverb: fxReverb,
      high: fxHigh,
      mid: fxMid,
      low: fxLow,
      filter: fxFilter,
      chLevel,
    }),
    [fxGain, fxReverb, fxHigh, fxMid, fxLow, fxFilter, chLevel],
  )

  return (
    <div className="pioneer-deck-app kk-flock-shell text-[var(--text)]">
      <DiscoBallOverlay onOpenTrackList={() => setTrackCatalogOpen(true)} />
      <TrackCatalogPanel
        open={trackCatalogOpen}
        onClose={() => setTrackCatalogOpen(false)}
        localTracks={localLibraryTracks}
        streamTracks={streamTracksEffective}
      />
      <div className="kk-flock-shell__blob kk-flock-shell__blob--pink" aria-hidden />
      <div className="kk-flock-shell__blob kk-flock-shell__blob--amber" aria-hidden />
      <div className="pioneer-deck-bezel">
        <main className="pioneer-deck-bezel__main min-w-0 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pl-6 sm:pr-6 sm:pb-10">
        <section
          className="flex min-w-0 flex-1 flex-col items-center justify-center gap-5 text-center sm:gap-7 md:gap-8"
          aria-labelledby="hero-title"
        >
          <h1 id="hero-title" className="sr-only">
            DJ deck and mixer
          </h1>
          {showLibraryDualEngine && trackA?.deckAudioUrl && trackB?.deckAudioUrl ? (
            <DualDeckAudioEngine
              srcA={trackA.deckAudioUrl}
              srcB={trackB.deckAudioUrl}
              playingA={libraryPlayingA}
              playingB={libraryPlayingB}
              crossfade={crossfade}
              onPlayingAChange={setLibraryPlayingA}
              onPlayingBChange={setLibraryPlayingB}
              onDeckAReady={handleDualDeckAReady}
              onDeckBReady={handleDualDeckBReady}
              fx={deckFxParams}
              beatSyncEnabled={libraryBeatSyncOn}
              beatA={libraryBeatA}
              beatB={libraryBeatB}
              rateA={libraryDeckRateA}
              rateB={libraryDeckRateB}
              onPlaybackTimes={handleLibraryPlaybackTimes}
              seekA={librarySeekA}
              seekB={librarySeekB}
            />
          ) : showDeckEngine && track?.deckAudioUrl ? (
            <DeckAudioEngine
              key={track.id}
              src={track.deckAudioUrl}
              playing={playing}
              onPlayingChange={handlePlayState}
              onReady={handleDeckReady}
              fx={deckFxParams}
            />
          ) : null}

          {deckSource === 'library' ? (
            <div className="library-arena flex w-full min-w-0 flex-col items-center gap-5 md:gap-8">
              <div className="flex w-full min-w-0 max-w-5xl flex-col items-stretch gap-4 md:mx-auto xl:max-w-6xl">
              <div className="stage-deck-chassis flex w-full flex-col items-stretch gap-4 md:rounded-2xl md:border md:border-white/[0.08] md:bg-gradient-to-b md:from-[#1c1c26]/98 md:to-[#0c0c12] md:p-6 md:shadow-[0_0_56px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.05)] lg:p-8">
                {vinylTrack ? (
                  <DeckPartyVideoStrip playing={recordSpinning} className="shrink-0" />
                ) : null}
                <div className="flex w-full min-w-0 flex-col items-center gap-4 md:flex-row md:items-center md:justify-center md:gap-8 lg:gap-10">
                <div
                  className={`flex w-full max-w-[min(78vw,28rem)] shrink-0 flex-col items-center justify-center gap-3 md:max-w-[min(21.5rem,40vw)] md:self-center ${
                    libraryDualMode ? 'lg:hidden' : ''
                  }`}
                >
                  <div className="flex w-full justify-center">
                    <div
                      className={`relative isolate flex min-h-[min(78vw,22rem)] w-full max-w-[min(78vw,28rem)] items-center justify-center overflow-visible md:min-h-[17rem] md:max-w-[17.25rem] ${deckClass}`}
                      onAnimationEnd={handleDeckAnimationEnd}
                    >
                      <BeatGlow
                        active={recordSpinning}
                        reverb={
                          hasLocalDeck
                            ? Math.min(100, Math.max(0, Math.abs(fxReverb - 50) * 2))
                            : 26
                        }
                      />
                      {libraryDualMode && vinylTrack ? (
                        <div className="relative z-10">
                          <VinylRecord
                            key={`${deckSource}-${vinylTrack.artworkUrl ?? ''}-${trackA?.id ?? ''}:${trackB?.id ?? ''}-${soundcloudPlaylistMode ? (playlistSoundInfo?.title ?? '') : ''}`}
                            track={vinylTrack}
                            spinning={recordSpinning}
                            size="stage"
                          />
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={togglePlayback}
                          disabled={
                            !deckTransportReady ||
                            swapActive ||
                            (deckSource === 'library'
                              ? libLen === 0 || !hasLocalDeck
                              : !track)
                          }
                          aria-label={playing ? 'Pause playback' : 'Play playback'}
                          className="relative z-10 touch-manipulation rounded-full border-0 bg-transparent p-0 shadow-none transition enabled:cursor-pointer enabled:focus-visible:outline enabled:focus-visible:outline-2 enabled:focus-visible:outline-offset-4 enabled:focus-visible:outline-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {vinylTrack ? (
                            <VinylRecord
                              key={`${deckSource}-${vinylTrack.artworkUrl ?? ''}-${track?.id ?? ''}-${soundcloudPlaylistMode ? (playlistSoundInfo?.title ?? '') : ''}`}
                              track={vinylTrack}
                              spinning={recordSpinning}
                              size="stage"
                            />
                          ) : (
                            <div className="empty-deck-placeholder" aria-hidden />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex w-full justify-center px-1">
                    <DeckSourceToggle
                      value={deckSource}
                      onChange={handleDeckSourceChange}
                      className="deck-source-toggle--compact"
                    />
                  </div>

                  <aside className="flex w-full flex-col gap-2 text-center md:text-left">
                    {!libraryDualMode &&
                      !deckTransportReady &&
                      libLen > 0 &&
                      (deckSource !== 'library' || hasLocalDeck) && (
                        <p className="text-xs opacity-60">
                          {hasLocalDeck ? 'Loading deck audio file…' : 'Loading audio…'}
                        </p>
                      )}
                    {libraryDualMode && libLen > 0 && (
                      <div className="text-[10px] leading-snug opacity-60">
                        {!libraryDeckReadyA && <p>Loading deck A…</p>}
                        {!libraryDeckReadyB && <p>Loading deck B…</p>}
                      </div>
                    )}
                  </aside>
                </div>

                {libraryDualMode && vinylTrackA && vinylTrackB ? (
                  <div
                    className="library-dual-turntable-desktop hidden w-full min-w-0 flex-[1.35] flex-col items-stretch gap-4 self-center py-1 lg:flex xl:max-w-[56rem] xl:gap-5"
                    aria-label="Dual decks"
                  >
                    <div className="flex w-full flex-row items-center justify-center gap-1 xl:gap-5">
                    <div className="library-dual-platter flex min-w-0 flex-1 flex-col items-center gap-1">
                      <span className="library-dual-platter__tag" aria-hidden>
                        A
                      </span>
                      <div className="library-dual-platter__deck relative flex min-h-[11.5rem] w-full items-center justify-center overflow-visible xl:min-h-[13rem]">
                        <BeatGlow
                          active={libraryPlayingA}
                          reverb={
                            hasLocalDeck
                              ? Math.min(100, Math.max(0, Math.abs(fxReverb - 50) * 2))
                              : 26
                        }
                        />
                        <div className="relative z-10 flex flex-col items-center gap-1.5">
                          <VinylRecord
                            key={`dual-a-${vinylTrackA.artworkUrl ?? ''}-${trackA?.id ?? ''}`}
                            track={vinylTrackA}
                            spinning={libraryPlayingA}
                            size="stage"
                            className="library-dual-vinyl relative !mx-0 !w-[min(26vw,10.5rem)] !max-w-[10.5rem] md:!w-[10.5rem] md:!max-w-[10.5rem] xl:!w-[11.5rem] xl:!max-w-[11.5rem]"
                          />
                          <div className="library-dual-platter__transport" role="group" aria-label="Deck A transport">
                            <button
                              type="button"
                              className="library-dual-mini-pad"
                              disabled={!multi || swapActive}
                              onClick={() => advanceLibraryDeck('A', -1)}
                            >
                              prev
                            </button>
                            <button
                              type="button"
                              className="library-dual-mini-pad library-dual-mini-pad--play"
                              disabled={!libraryDeckReadyA}
                              aria-pressed={libraryPlayingA}
                              aria-label={libraryPlayingA ? 'Pause deck A' : 'Play deck A'}
                              onClick={toggleLibraryDeckA}
                            >
                              {libraryPlayingA ? 'pause' : 'play'}
                            </button>
                            <button
                              type="button"
                              className="library-dual-mini-pad"
                              disabled={!multi || swapActive}
                              onClick={() => advanceLibraryDeck('A', 1)}
                            >
                              next
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="library-dual-center-deck flex w-[min(5.5rem,16vw)] shrink-0 flex-col items-center justify-center gap-2.5 px-0.5 xl:w-[6.75rem]">
                      <div className="library-dual-center-deck__bezel" aria-hidden />
                      <div className="flex w-full justify-center">
                        <DeckSourceToggle
                          value={deckSource}
                          onChange={handleDeckSourceChange}
                          className="deck-source-toggle--compact deck-source-toggle--dual-mid"
                        />
                      </div>
                      <aside className="flex w-full flex-col gap-1 text-center">
                        {!libraryDeckReadyA && libLen > 0 && (
                          <p className="text-[10px] leading-tight opacity-60">A…</p>
                        )}
                        {!libraryDeckReadyB && libLen > 0 && (
                          <p className="text-[10px] leading-tight opacity-60">B…</p>
                        )}
                      </aside>
                    </div>

                    <div className="library-dual-platter flex min-w-0 flex-1 flex-col items-center gap-1">
                      <span className="library-dual-platter__tag" aria-hidden>
                        B
                      </span>
                      <div className="library-dual-platter__deck relative flex min-h-[11.5rem] w-full items-center justify-center overflow-visible xl:min-h-[13rem]">
                        <BeatGlow
                          active={libraryPlayingB}
                          reverb={
                            hasLocalDeck
                              ? Math.min(100, Math.max(0, Math.abs(fxReverb - 50) * 2))
                              : 26
                        }
                        />
                        <div className="relative z-10 flex flex-col items-center gap-1.5">
                          <VinylRecord
                            key={`dual-b-${vinylTrackB.artworkUrl ?? ''}-${trackB?.id ?? ''}`}
                            track={vinylTrackB}
                            spinning={libraryPlayingB}
                            size="stage"
                            className="library-dual-vinyl relative !mx-0 !w-[min(26vw,10.5rem)] !max-w-[10.5rem] md:!w-[10.5rem] md:!max-w-[10.5rem] xl:!w-[11.5rem] xl:!max-w-[11.5rem]"
                          />
                          <div className="library-dual-platter__transport" role="group" aria-label="Deck B transport">
                            <button
                              type="button"
                              className="library-dual-mini-pad"
                              disabled={!multi || swapActive}
                              onClick={() => advanceLibraryDeck('B', -1)}
                            >
                              prev
                            </button>
                            <button
                              type="button"
                              className="library-dual-mini-pad library-dual-mini-pad--play"
                              disabled={!libraryDeckReadyB}
                              aria-pressed={libraryPlayingB}
                              aria-label={libraryPlayingB ? 'Pause deck B' : 'Play deck B'}
                              onClick={toggleLibraryDeckB}
                            >
                              {libraryPlayingB ? 'pause' : 'play'}
                            </button>
                            <button
                              type="button"
                              className="library-dual-mini-pad"
                              disabled={!multi || swapActive}
                              onClick={() => advanceLibraryDeck('B', 1)}
                            >
                              next
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                    </div>

                    <div className="w-full min-w-0 space-y-3 px-0.5">
                      <DualDeckWaveformStack
                        peaksA={libraryWaveA?.peaks ?? null}
                        durationSecA={libraryWaveA?.duration ?? 0}
                        currentTimeSecA={libraryScopeTimeA}
                        beatA={libraryBeatA}
                        loadingA={libraryWaveLoadingA}
                        peaksB={libraryWaveB?.peaks ?? null}
                        durationSecB={libraryWaveB?.duration ?? 0}
                        currentTimeSecB={libraryScopeTimeB}
                        beatB={libraryBeatB}
                        loadingB={libraryWaveLoadingB}
                        crossfade={crossfade}
                        playingA={libraryPlayingA}
                        playingB={libraryPlayingB}
                        rateA={libraryScopeRates.rateA}
                        rateB={libraryScopeRates.rateB}
                        onSeekA={requestLibrarySeekA}
                        onSeekB={requestLibrarySeekB}
                      />
                      <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
                        <DeckPitchBpmRow
                          deck="A"
                          beat={libraryBeatA}
                          rate={libraryDeckRateA}
                          onRateChange={setLibraryDeckRateA}
                          beatSyncOn={libraryBeatSyncOn}
                          musicalKey={
                            trackA?.musicalKey ?? libraryEmbeddedKeyA ?? catalogKeyA ?? null
                          }
                          bpmFallback={
                            trackA?.bpm && trackA.bpm > 0
                              ? trackA.bpm
                              : trackA?.id
                                ? analyzedBpms[trackA.id]
                                : undefined
                          }
                        />
                        <DeckPitchBpmRow
                          deck="B"
                          beat={libraryBeatB}
                          rate={libraryDeckRateB}
                          onRateChange={setLibraryDeckRateB}
                          beatSyncOn={libraryBeatSyncOn}
                          musicalKey={
                            trackB?.musicalKey ?? libraryEmbeddedKeyB ?? catalogKeyB ?? null
                          }
                          bpmFallback={
                            trackB?.bpm && trackB.bpm > 0
                              ? trackB.bpm
                              : trackB?.id
                                ? analyzedBpms[trackB.id]
                                : undefined
                          }
                        />
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className="library-deck-stack w-full min-w-0 flex-1 md:max-w-none">
                  <div className="retro-soundbar-bleed px-1 sm:px-2">
                    <DJMixerPanel
                      chLevel={chLevel}
                      onChLevelChange={setChLevel}
                      widgetReady={deckTransportReady}
                      playing={libraryDualMode ? libraryAnyPlaying : playing}
                      swapLocked={swapActive}
                      multi={multi}
                      onPlayPause={togglePlayback}
                      onPrev={() => startSwap(-1)}
                      onNext={() => startSwap(1)}
                      trackTitle={
                        libraryDualMode
                          ? trackA?.title ?? null
                          : vinylTrack?.title ?? track?.title ?? null
                      }
                      trackArtist={
                        libraryDualMode
                          ? trackA?.artist ?? null
                          : vinylTrack?.artist ?? track?.artist ?? null
                      }
                      trackTitleB={libraryDualMode ? trackB?.title ?? null : null}
                      trackArtistB={libraryDualMode ? trackB?.artist ?? null : null}
                      libraryDualMode={libraryDualMode}
                      crossfade={crossfade}
                      onCrossfadeChange={setCrossfade}
                      libraryPlayingA={libraryPlayingA}
                      libraryPlayingB={libraryPlayingB}
                      libraryDeckReadyA={libraryDeckReadyA}
                      libraryDeckReadyB={libraryDeckReadyB}
                      onLibraryPlayPauseA={toggleLibraryDeckA}
                      onLibraryPlayPauseB={toggleLibraryDeckB}
                      onLibraryPrevA={() => advanceLibraryDeck('A', -1)}
                      onLibraryNextA={() => advanceLibraryDeck('A', 1)}
                      onLibraryPrevB={() => advanceLibraryDeck('B', -1)}
                      onLibraryNextB={() => advanceLibraryDeck('B', 1)}
                      beatSyncEnabled={libraryBeatSyncOn}
                      onBeatSyncEnabledChange={setLibraryBeatSyncOn}
                      beatSyncHint={libraryBeatSyncHint}
                      showLibraryMixerControls
                      fxGain={fxGain}
                      onFxGainChange={setFxGain}
                      fxReverb={fxReverb}
                      onFxReverbChange={setFxReverb}
                      fxHigh={fxHigh}
                      onFxHighChange={setFxHigh}
                      fxMid={fxMid}
                      onFxMidChange={setFxMid}
                      fxLow={fxLow}
                      onFxLowChange={setFxLow}
                      fxFilter={fxFilter}
                      onFxFilterChange={setFxFilter}
                    />
                  </div>
                </div>
                </div>
              </div>
              <CollabContactDrawer />
              </div>
            </div>
          ) : (
            <div className="stream-arena flex w-full min-w-0 flex-col items-center gap-5 md:gap-8">
              <div className="flex w-full min-w-0 max-w-5xl flex-col items-stretch gap-4 md:mx-auto xl:max-w-6xl">
                <div className="stage-deck-chassis flex w-full flex-col items-stretch gap-4 md:rounded-2xl md:border md:border-white/[0.08] md:bg-gradient-to-b md:from-[#1c1c26]/98 md:to-[#0c0c12] md:p-6 md:shadow-[0_0_56px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.05)] lg:p-8">
                  {vinylTrack ? (
                    <DeckPartyVideoStrip playing={recordSpinning} className="shrink-0" />
                  ) : null}
                  <div className="flex w-full min-w-0 flex-col items-center gap-4 md:flex-row md:items-center md:justify-center md:gap-8 lg:gap-10">
                  <div className="flex w-full max-w-[min(78vw,28rem)] shrink-0 flex-col items-center justify-center gap-3 md:max-w-[min(21.5rem,40vw)] md:self-center">
                    <div className="flex w-full justify-center">
                      <div
                        className={`relative isolate flex min-h-[min(78vw,22rem)] w-full max-w-[min(78vw,28rem)] items-center justify-center overflow-visible md:min-h-[17rem] md:max-w-[17.25rem] ${deckClass}`}
                        onAnimationEnd={handleDeckAnimationEnd}
                      >
                        <BeatGlow
                          active={recordSpinning}
                          reverb={
                            hasLocalDeck
                              ? Math.min(100, Math.max(0, Math.abs(fxReverb - 50) * 2))
                              : 26
                          }
                        />
                        <button
                          type="button"
                          onClick={togglePlayback}
                          disabled={!deckTransportReady || swap !== 'none' || !track}
                          aria-label={playing ? 'Pause playback' : 'Play playback'}
                          className="relative z-10 touch-manipulation rounded-full border-0 bg-transparent p-0 shadow-none transition enabled:cursor-pointer enabled:focus-visible:outline enabled:focus-visible:outline-2 enabled:focus-visible:outline-offset-4 enabled:focus-visible:outline-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {vinylTrack ? (
                            <VinylRecord
                              key={`${deckSource}-${vinylTrack.artworkUrl ?? ''}-${track?.id ?? ''}-${soundcloudPlaylistMode ? (playlistSoundInfo?.title ?? '') : ''}`}
                              track={vinylTrack}
                              spinning={recordSpinning}
                              size="stage"
                            />
                          ) : (
                            <div className="empty-deck-placeholder" aria-hidden />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex w-full justify-center px-1">
                      <DeckSourceToggle
                        value={deckSource}
                        onChange={handleDeckSourceChange}
                        className="deck-source-toggle--compact"
                      />
                    </div>

                    <aside className="flex w-full flex-col gap-2 text-center md:text-left">
                      {!deckTransportReady && track && (
                        <p className="text-xs opacity-60">
                          {hasLocalDeck ? 'Loading deck audio file…' : 'Loading audio…'}
                        </p>
                      )}
                    </aside>
                  </div>

                  <div className="stream-deck-stack flex w-full min-w-0 flex-1 flex-col gap-4 md:max-w-none">
                    <div className="retro-soundbar-bleed px-1 sm:px-2">
                      <DJMixerPanel
                        chLevel={chLevel}
                        onChLevelChange={setChLevel}
                        widgetReady={deckTransportReady}
                        playing={playing}
                        swapLocked={swap !== 'none'}
                        multi={multi}
                        onPlayPause={togglePlayback}
                        onPrev={() => startSwap(-1)}
                        onNext={() => startSwap(1)}
                        trackTitle={vinylTrack?.title ?? track?.title ?? null}
                        trackArtist={vinylTrack?.artist ?? track?.artist ?? null}
                        showLibraryMixerControls={false}
                        fxGain={fxGain}
                        onFxGainChange={setFxGain}
                        fxReverb={fxReverb}
                        onFxReverbChange={setFxReverb}
                        fxHigh={fxHigh}
                        onFxHighChange={setFxHigh}
                        fxMid={fxMid}
                        onFxMidChange={setFxMid}
                        fxLow={fxLow}
                        onFxLowChange={setFxLow}
                        fxFilter={fxFilter}
                        onFxFilterChange={setFxFilter}
                      />
                    </div>
                    <SoundCloudUrlBar
                      value={streamUrlDraft}
                      onChange={setStreamUrlDraft}
                      onCommit={applyStreamUrl}
                    />
                  </div>
                  </div>
                </div>

                {!multi && (
                  <p className="max-w-2xl self-center text-left text-xs leading-relaxed opacity-70">
                    Add more tracks in <code className="text-[var(--text-h)]">src/data/tracks.ts</code>{' '}
                    (or set <code className="text-[var(--text-h)]">VITE_SOUNDCLOUD_TRACK_URL</code> in{' '}
                    <code className="text-[var(--text-h)]">.env</code>) to use prev / next on the mixer.
                  </p>
                )}

                <CollabContactDrawer />
              </div>
            </div>
          )}

          {showSoundCloudEmbed && track && track.soundcloudUrl && (
            <SoundCloudEmbed
              ref={scRef}
              track={{ ...track, soundcloudUrl: track.soundcloudUrl }}
              onReadyChange={handleReadyChange}
              onPlayState={handlePlayState}
              onCurrentSound={soundcloudPlaylistMode ? setPlaylistSoundInfo : undefined}
              autoplayAfterNextLoadRef={streamAutoplayAfterLoadRef}
            />
          )}
        </section>
        </main>
      </div>
    </div>
  )
}

export default App
