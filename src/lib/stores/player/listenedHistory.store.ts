// Session listened-only track history for the collapsed "Previous" accordion.
// Separate from `queueState.tracks` so the `|<` Previous button keeps the full
// queue order intact while tracks skipped within < 1s never appear in "Previous".
//
// Uses monotonic wall-clock playback time (performance.now()) plus a single
// one-shot timer (zero polling loops) so it works accurately even across seeks,
// slow frames, or backgrounded tabs where requestAnimationFrame is throttled.

import { writable, get } from "svelte/store";
import { player } from "#lib/stores/player/player.store";
import { queueState } from "#lib/stores/queue/queueState.store";

export type ListenedEntry = {
  id: string;
  path: string;
  title: string;
  artist?: string;
  duration?: number;
  cover?: string;
};

const MAX_HISTORY = 50;
const LISTEN_THRESHOLD_MS = 1000; // >= 1.0s of real active playback

const entriesWritable = writable<ListenedEntry[]>([]);

let activeKey: string | null = null;
let activeTrackSnapshot: Omit<ListenedEntry, "id"> | null = null;
let activeTrackListened = false;
let accumulatedMs = 0;
let playSegmentStartMs: number | null = null;
let qualifyTimer: ReturnType<typeof setTimeout> | null = null;
let initialized = false;
let seq = 0;

function monotonicNow(): number {
  return typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();
}

function clearQualifyTimer() {
  if (qualifyTimer !== null) {
    clearTimeout(qualifyTimer);
    qualifyTimer = null;
  }
}

function flushActiveSegment() {
  if (playSegmentStartMs === null) return;
  const elapsed = monotonicNow() - playSegmentStartMs;
  playSegmentStartMs = null;
  if (elapsed > 0) {
    accumulatedMs += elapsed;
  }
  if (accumulatedMs >= LISTEN_THRESHOLD_MS) {
    activeTrackListened = true;
    clearQualifyTimer();
  }
}

function startActiveSegment() {
  if (!activeKey || playSegmentStartMs !== null) return;
  playSegmentStartMs = monotonicNow();
  if (activeTrackListened) return;

  clearQualifyTimer();
  const remaining = Math.max(0, LISTEN_THRESHOLD_MS - accumulatedMs);
  qualifyTimer = setTimeout(() => {
    qualifyTimer = null;
    if (playSegmentStartMs !== null) {
      const elapsed = monotonicNow() - playSegmentStartMs;
      if (accumulatedMs + Math.max(0, elapsed) >= LISTEN_THRESHOLD_MS) {
        activeTrackListened = true;
      }
    }
  }, remaining);
}

function pauseActiveSegment() {
  flushActiveSegment();
  clearQualifyTimer();
}

function buildMetaFromStores(path: string): Omit<ListenedEntry, "id"> {
  const p = get(player);
  const qs = get(queueState);
  // Look up specifically by path so switching queueState.currentIndex first never mixes metadata
  const qTrack = qs.tracks.find((t) => t.path === path);
  const tags = p.pathFile === path ? p.audioFile?.tags : undefined;
  const dur =
    (p.pathFile === path && Number.isFinite(p.duration) && p.duration > 0 ? p.duration : undefined) ??
    (qTrack?.duration && Number.isFinite(qTrack.duration) && qTrack.duration > 0 ? qTrack.duration : undefined);

  return {
    path,
    title: qTrack?.title || tags?.title || path.split(/[\\/]/).pop() || "Unknown Title",
    artist: tags?.artist ?? qTrack?.artist ?? undefined,
    duration: dur,
    cover:
      (qTrack?.cover && qTrack.cover !== "/images/no-cd.png" ? qTrack.cover : undefined) ??
      tags?.attached_images?.[0]?.image_src ??
      undefined,
  };
}

/**
 * Snapshot-first commit: call BEFORE replacing activeKey / activeTrackSnapshot.
 */
function commitDepartingTrack() {
  flushActiveSegment();
  clearQualifyTimer();
  if (!activeTrackListened || !activeTrackSnapshot) return;
  const departing = activeTrackSnapshot;
  entriesWritable.update((list) => {
    // Avoid duplicating the exact same track back-to-back at the top of Previous
    if (list.length > 0 && list[0].path === departing.path) {
      return list;
    }
    const next: ListenedEntry = { ...departing, id: `lh-${++seq}` };
    return [next, ...list].slice(0, MAX_HISTORY);
  });
}

function resetActive(path: string | null) {
  clearQualifyTimer();
  playSegmentStartMs = null;
  accumulatedMs = 0;
  activeTrackListened = false;
  activeKey = path;
  activeTrackSnapshot = path ? buildMetaFromStores(path) : null;
}

export const listenedHistory = {
  subscribe: entriesWritable.subscribe,

  /** Subscribe once to `player` store (frontend-only, zero polling loops). */
  init: () => {
    if (initialized) return;
    initialized = true;

    player.subscribe((p) => {
      const path = p?.pathFile ?? null;
      const activelyPlaying = p?.status === "playing" && !p?.isPreparing;

      // Track switched (or cleared): ALWAYS commit outgoing snapshot FIRST, then reset
      if (path !== activeKey) {
        commitDepartingTrack();
        resetActive(path);
        if (path && activelyPlaying) {
          startActiveSegment();
        }
        return;
      }

      if (!path) return;

      // Enrich snapshot lazily once tags/cover/duration arrive after open_file
      if (activeTrackSnapshot && (!activeTrackSnapshot.cover || !activeTrackSnapshot.artist || !activeTrackSnapshot.duration)) {
        const fresh = buildMetaFromStores(path);
        activeTrackSnapshot = {
          path: activeTrackSnapshot.path,
          title: activeTrackSnapshot.title || fresh.title,
          artist: activeTrackSnapshot.artist ?? fresh.artist,
          duration: activeTrackSnapshot.duration ?? fresh.duration,
          cover: activeTrackSnapshot.cover ?? fresh.cover,
        };
      }

      // Start or pause the monotonic listening timer strictly based on active playback
      if (activelyPlaying) {
        startActiveSegment();
      } else {
        pauseActiveSegment();
      }
    });
  },

  /** Call on natural `playback-ended` so completed tracks always qualify. */
  markEnded: () => {
    if (!activeKey) return;
    activeTrackListened = true;
    clearQualifyTimer();
  },

  /** Call when explicitly replaying the same track path so its counter resets cleanly. */
  onReplaySameTrack: (path: string) => {
    if (path !== activeKey) return;
    commitDepartingTrack();
    resetActive(path);
    const p = get(player);
    if (p?.status === "playing" && !p?.isPreparing) {
      startActiveSegment();
    }
  },

  clear: () => {
    entriesWritable.set([]);
  },
};
