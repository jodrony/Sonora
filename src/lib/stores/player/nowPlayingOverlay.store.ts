import { derived, get, writable } from "svelte/store";

export type NowPlayingTab = "queue" | "lyrics";

export const nowPlayingOpened = writable<boolean>(false);
export const nowPlayingTab = writable<NowPlayingTab>("queue");

export const queueTabActive = derived(
  [nowPlayingOpened, nowPlayingTab],
  ([$open, $tab]) => $open && $tab === "queue",
);

export const lyricsTabActive = derived(
  [nowPlayingOpened, nowPlayingTab],
  ([$open, $tab]) => $open && $tab === "lyrics",
);

export function openNowPlaying(tab: NowPlayingTab = "queue") {
  nowPlayingTab.set(tab);
  nowPlayingOpened.set(true);
}

export function closeNowPlaying() {
  nowPlayingOpened.set(false);
}

export function setNowPlayingTab(tab: NowPlayingTab) {
  nowPlayingTab.set(tab);
}

export function toggleNowPlaying(tab: NowPlayingTab) {
  if (get(nowPlayingOpened) && get(nowPlayingTab) === tab) {
    nowPlayingOpened.set(false);
  } else {
    nowPlayingTab.set(tab);
    nowPlayingOpened.set(true);
  }
}
