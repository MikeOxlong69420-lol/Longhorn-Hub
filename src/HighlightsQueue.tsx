import { useEffect, useMemo, useRef, useState } from "react";
import type { HighlightVideo } from "./types";

type QueueFilter = "all" | "golden" | "longform" | "allcfb" | "texas" | "legends";

const FILTERS: { value: QueueFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "golden", label: "Golden Era (80s–2000s)" },
  { value: "longform", label: "Long-Form (10m+)" },
  { value: "allcfb", label: "All-CFB Top Plays" },
  { value: "texas", label: "Texas Top Plays" },
  { value: "legends", label: "Longhorn Legends" },
];

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          videoId?: string;
          width?: string | number;
          height?: string | number;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayer }) => void;
            onStateChange?: (e: { data: number; target: YTPlayer }) => void;
            onError?: (e: { data: number; target: YTPlayer }) => void;
          };
        },
      ) => YTPlayer;
      PlayerState: { ENDED: number; PLAYING: number };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayer {
  loadVideoById: (id: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  destroy: () => void;
}

function ytWatch(id: string): string {
  return `https://www.youtube.com/watch?v=${id}`;
}

function shuffleIds(ids: string[]): string[] {
  const next = [...ids];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

let apiPromise: Promise<void> | null = null;

function loadYouTubeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      document.body.appendChild(tag);
    }
    const timer = window.setInterval(() => {
      if (window.YT?.Player) {
        window.clearInterval(timer);
        resolve();
      }
    }, 50);
  });
  return apiPromise;
}

export default function HighlightsQueue({ videos }: { videos: HighlightVideo[] }) {
  const byId = useMemo(() => Object.fromEntries(videos.map((v) => [v.id, v])), [videos]);
  const [filter, setFilter] = useState<QueueFilter>("all");
  const [queue, setQueue] = useState<string[]>(() => videos.map((v) => v.id));
  const [index, setIndex] = useState(0);
  const [autoNext, setAutoNext] = useState(true);
  const [status, setStatus] = useState("Queue ready. Tap Play All to start the TV queue.");
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const playerReady = useRef(false);
  const pendingVideo = useRef<string | null>(null);
  const autoNextRef = useRef(autoNext);
  const queueRef = useRef(queue);
  const indexRef = useRef(index);
  const skipLock = useRef(false);

  function loadOnPlayer(id: string) {
    const player = playerRef.current;
    if (playerReady.current && player && typeof player.loadVideoById === "function") {
      player.loadVideoById(id);
      player.playVideo();
      return;
    }
    pendingVideo.current = id;
  }

  autoNextRef.current = autoNext;
  queueRef.current = queue;
  indexRef.current = index;

  const filtered = useMemo(() => {
    if (filter === "all") return videos;
    if (filter === "longform") return videos.filter((v) => (v.durationSec ?? 0) >= 600);
    return videos.filter((v) => v.categories.includes(filter));
  }, [filter, videos]);

  const currentId = queue[index] ?? null;
  const current = currentId ? byId[currentId] : null;

  function playAt(nextIndex: number, nextQueue = queueRef.current) {
    if (!nextQueue.length) {
      setStatus("Queue is empty. Add videos or tap Play All.");
      return;
    }
    const clamped = ((nextIndex % nextQueue.length) + nextQueue.length) % nextQueue.length;
    setQueue(nextQueue);
    setIndex(clamped);
    const id = nextQueue[clamped];
    if (id) loadOnPlayer(id);
    const item = byId[id];
    setStatus(item ? `Now playing: ${item.title}` : "Playing next video.");
  }

  function goNext(reason: string) {
    const q = queueRef.current;
    if (!q.length) return;
    const next = indexRef.current + 1;
    if (next >= q.length) {
      setStatus("Reached the end of the queue.");
      return;
    }
    setStatus(reason);
    playAt(next, q);
  }

  useEffect(() => {
    let cancelled = false;
    loadYouTubeApi().then(() => {
      if (cancelled || !hostRef.current || !window.YT?.Player) return;
      if (playerRef.current) return;
      playerRef.current = new window.YT.Player(hostRef.current, {
        width: "100%",
        height: "100%",
        videoId: videos[0]?.id,
        playerVars: {
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (e) => {
            playerRef.current = e.target;
            playerReady.current = true;
            if (pendingVideo.current) {
              e.target.loadVideoById(pendingVideo.current);
              e.target.playVideo();
              pendingVideo.current = null;
            }
            setStatus("Player ready. Tap Play All for back-to-back TV playback.");
          },
          onStateChange: (e) => {
            if (e.data === window.YT?.PlayerState.ENDED && autoNextRef.current) {
              goNext("Auto-playing next highlight.");
            }
          },
          onError: (e) => {
            if (skipLock.current) return;
            skipLock.current = true;
            const code = e.data;
            goNext(`Video unavailable (error ${code}). Skipping to the next highlight.`);
            window.setTimeout(() => {
              skipLock.current = false;
            }, 800);
          },
        },
      });
    });
    return () => {
      cancelled = true;
      try {
        playerRef.current?.destroy();
      } catch {
        /* player node may already be gone */
      }
      playerRef.current = null;
      playerReady.current = false;
    };
    // Player is created once for this mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const youtubeQueueUrl =
    queue.length > 0 ? `https://www.youtube.com/watch_videos?video_ids=${queue.join(",")}` : "https://www.youtube.com/";

  return (
    <div className="tv-queue">
      <div className="chip-row" style={{ marginBottom: 12 }}>
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            className={filter === f.value ? "chip active" : "chip"}
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="player-shell">
        <div className="player-frame">
          <div ref={hostRef} id="longhorn-tv-queue-player" />
        </div>
      </div>
      <div className="queue-now">
        <strong>{current ? current.title : "No video selected"}</strong>
        <span className="meta">
          {current ? `${current.source}${current.duration ? ` · ${current.duration}` : ""}${current.year ? ` · ${current.year}` : ""}` : status}
        </span>
        <span className="meta">{status}</span>
      </div>

      <div className="link-row" style={{ margin: "12px 0" }}>
        <button type="button" className="primary-btn" onClick={() => playAt(0, filtered.map((v) => v.id))}>
          Play All
        </button>
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            const ids = shuffleIds(filtered.map((v) => v.id));
            playAt(0, ids);
          }}
        >
          Shuffle
        </button>
        <button type="button" className="link-btn" onClick={() => playAt(index - 1)}>
          Previous
        </button>
        <button type="button" className="link-btn" onClick={() => playAt(index + 1)}>
          Next
        </button>
        <button
          type="button"
          className={autoNext ? "chip active" : "chip"}
          aria-pressed={autoNext}
          onClick={() => setAutoNext((v) => !v)}
        >
          Auto-Play Next: {autoNext ? "On" : "Off"}
        </button>
        <a className="primary-btn" href={youtubeQueueUrl} target="_blank" rel="noopener noreferrer">
          Open Queue on YouTube ↗
        </a>
      </div>

      <div className="sub-label">Up Next ({queue.length})</div>
      <div className="stack">
        {queue.map((id, i) => {
          const v = byId[id];
          if (!v) return null;
          return (
            <div className={i === index ? "stack-row queue-row current" : "stack-row queue-row"} key={`${id}-${i}`}>
              <button type="button" className="queue-jump" onClick={() => playAt(i)}>
                <span className="meta">{i === index ? "NOW" : `#${i + 1}`}</span>
                <span style={{ fontWeight: 700 }}>{v.title}</span>
                <span className="pill">{v.source}</span>
                {v.duration ? <span className="meta">{v.duration}</span> : null}
              </button>
              <span className="row-actions">
                <a className="out-link" href={ytWatch(v.id)} target="_blank" rel="noopener noreferrer">
                  Open on YouTube ↗
                </a>
                <button
                  type="button"
                  className="chip"
                  onClick={() => {
                    const next = queue.filter((_, idx) => idx !== i);
                    const nextIndex = i < index ? index - 1 : Math.min(index, Math.max(0, next.length - 1));
                    setQueue(next);
                    setIndex(nextIndex);
                  }}
                >
                  Remove
                </button>
              </span>
            </div>
          );
        })}
      </div>

      <div className="sub-label">Add from this filter ({filtered.length})</div>
      <div className="stack">
        {filtered.map((v) => {
          const inQueue = queue.includes(v.id);
          return (
            <div className="stack-row queue-row" key={v.id}>
              <div className="stack-top">
                <span style={{ fontWeight: 700 }}>{v.title}</span>
                <span className="pill">{v.source}</span>
                {v.duration ? <span className="meta">{v.duration}</span> : <span className="meta">Duration TBD</span>}
              </div>
              <span className="row-actions">
                <a className="out-link" href={ytWatch(v.id)} target="_blank" rel="noopener noreferrer">
                  Open on YouTube ↗
                </a>
                <button
                  type="button"
                  className={inQueue ? "chip" : "chip active"}
                  onClick={() => {
                    if (inQueue) setQueue(queue.filter((id) => id !== v.id));
                    else setQueue([...queue, v.id]);
                  }}
                >
                  {inQueue ? "In Queue" : "Add to Queue"}
                </button>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
