// Shared helpers for queue folder picking and 3-state shuffle play counts.
// Reuses existing Tauri IPC contracts (get_tracks_paginated, get_library_dirs)
// and live stores (recent, playStats) without modifying src-tauri/.

import { invoke } from "@tauri-apps/api/core";
import { get } from "svelte/store";
import { libraryStore } from "#lib/stores/library/library.store";
import { recent } from "#lib/stores/recent/recent.store";
import { playStats } from "#lib/stores/player/playStats.store";
import type { TrackListView } from "#lib/types/ui/library/track/TrackListView";
import type { QueueTrack } from "#lib/types/db/queue/QueueTrack";
import type { OrderMode } from "#lib/stores/queue/queueState.store";

export type IndexedFolderGroup = {
  path: string;
  name: string;
  tracks: Omit<QueueTrack, "queueId" | "profilId" | "position">[];
  isCurrent: boolean;
};

function normalizePath(p: string): string {
  return p.replace(/\\/g, "/");
}

function normalizeKey(p: string): string {
  return normalizePath(p).toLowerCase();
}

export function parentDir(filePath: string): string {
  const norm = normalizePath(filePath);
  const idx = norm.lastIndexOf("/");
  if (idx <= 0) return "/";
  return norm.slice(0, idx);
}

function folderDisplayName(dirPath: string): string {
  const trimmed = normalizePath(dirPath).replace(/\/+$/, "");
  if (!trimmed) return "Library";
  const idx = trimmed.lastIndexOf("/");
  return idx >= 0 ? trimmed.slice(idx + 1) || trimmed : trimmed;
}

async function fetchLibraryTracks(libraryId: number | null): Promise<TrackListView[]> {
  if (!libraryId) return [];
  try {
    const res = await invoke<{ tracks: TrackListView[]; total: number }>("get_tracks_paginated", {
      libraryId,
      offset: 0,
      limit: 2000,
      sortBy: "title",
      sortDir: "asc",
      filter: null,
      missingCover: false,
      quality: null,
      favorites: false,
      genre: null,
    });
    if (res && Array.isArray(res.tracks)) return res.tracks;
  } catch {
    // Fallback below
  }
  try {
    const list = await invoke<TrackListView[]>("get_tracks", { libraryId });
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/**
 * Loads per-track play counts from TrackListView.play_count, supplemented by
 * recent listening history and live session playStats.
 */
export async function loadPlayCountsMap(): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const setMax = (path: string | null | undefined, count: number | null | undefined) => {
    if (!path || typeof count !== "number" || !Number.isFinite(count) || count <= 0) return;
    const key = normalizeKey(path);
    const prev = map.get(key) ?? 0;
    if (count > prev) map.set(key, count);
  };

  const libId = get(libraryStore).librarySelected?.id ?? null;
  const tracks = await fetchLibraryTracks(libId);
  for (const t of tracks) {
    setMax(t.path, t.play_count);
  }

  for (const r of get(recent)) {
    setMax(r.path, r.play_count);
  }

  const liveStats = get(playStats);
  for (const [path, st] of liveStats.entries()) {
    setMax(path, st.play_count);
  }

  return map;
}

/**
 * Groups indexed library tracks by folder without opening any OS dialog.
 * Pins the currently playing track's folder at the top when available.
 */
export async function loadIndexedFolderGroups(currentTrackPath: string | null): Promise<IndexedFolderGroup[]> {
  const libId = get(libraryStore).librarySelected?.id ?? null;
  const tracks = await fetchLibraryTracks(libId);
  const currentDirKey = currentTrackPath ? normalizeKey(parentDir(currentTrackPath)) : null;

  const groups = new Map<string, IndexedFolderGroup>();
  for (const t of tracks) {
    if (!t.path) continue;
    const dir = parentDir(t.path);
    const key = normalizeKey(dir);
    let g = groups.get(key);
    if (!g) {
      g = {
        path: dir,
        name: folderDisplayName(dir),
        tracks: [],
        isCurrent: currentDirKey === key,
      };
      groups.set(key, g);
    }
    g.tracks.push({
      path: t.path,
      title: t.title || t.filename || "Unknown Title",
      artist: t.artist ?? undefined,
      duration: t.duration ?? undefined,
      cover: t.thumbnail_path ?? undefined,
    });
  }

  return [...groups.values()].sort((a, b) => {
    if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  });
}

export function orderModeLabel(mode: OrderMode): string {
  if (mode === "shuffle") return "Order: Shuffle";
  if (mode === "most_played") return "Order: Most Played";
  return "Order: Normal";
}
