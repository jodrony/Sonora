# SONORA — Appearance-Only Rules

## Strict Boundaries
- ONLY edit visual styling, layout markup, and visible UI branding inside `src/` (`src/app.css`, `src/routes/`, `src/lib/`).
- NEVER edit, rename, or delete anything inside `src-tauri/`.
- NEVER edit `package.json`, `Cargo.toml`, `tauri.conf.json`, Tauri `invoke()` calls, stores, or playback/click handler logic.
- Keep all existing buttons, shortcuts, and audio controls fully functional.

## Performance Rules (Low-Spec GPU Target)
- Apply `backdrop-filter: blur(16px)` to `24px` ONLY on small floating surfaces (sidebar, bottom dock, volume popover, queue, lyrics overlay).
- NEVER apply `backdrop-filter` to the main scrollable library grid or full-page containers.
- NO continuously animated background gradients, meshes, or ambient glow loops.
- Always include a solid translucent fallback background and respect `@media (prefers-reduced-motion: reduce)`.