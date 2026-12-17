import {
  closeNowPlaying,
  lyricsTabActive,
  openNowPlaying,
  toggleNowPlaying,
} from "#lib/stores/player/nowPlayingOverlay.store";

export const lyricsPanelOpened = lyricsTabActive;

export function openLyricsPanel() {
  openNowPlaying("lyrics");
}

export function closeLyricsPanel() {
  closeNowPlaying();
}

export function toggleLyricsPanel() {
  toggleNowPlaying("lyrics");
}
