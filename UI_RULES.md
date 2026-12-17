# SONORA — Appearance-Only Rules

## Strict Boundaries
- ONLY edit colors, borders, shadows, and `backdrop-filter` in `src/app.css`. NEVER edit layout, widths, padding, positioning, or `.svelte` markup.
- NEVER run `git push`. Keep all changes local unless explicitly instructed otherwise.
- NEVER edit, rename, or delete anything inside `src-tauri/`.
- NEVER edit `package.json`, `Cargo.toml`, `tauri.conf.json`, Tauri `invoke()` calls, stores, or playback/click handler logic.
- Keep all existing buttons, shortcuts, and audio controls fully functional.

## Performance Rules (Low-Spec GPU Target)
- Apply `backdrop-filter: blur(16px)` to `24px` ONLY on small floating surfaces (sidebar, bottom dock, volume popover, queue, lyrics overlay).
- NEVER apply `backdrop-filter` to the main scrollable library grid or full-page containers.
- NO continuously animated background gradients, meshes, or ambient glow loops.
- Always include a solid translucent fallback background and respect `@media (prefers-reduced-motion: reduce)`.