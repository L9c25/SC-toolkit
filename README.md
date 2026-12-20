# SC Toolkit (After Effects CEP Extension)

Compact Deadlock HUD & Shapes automation panel for Adobe After Effects (2023–2026+).

## Features
- **Heroes** — 12 calibrated Deadlock Hero HUD masks + Stroke + auto-resolution scaling.
- **Score** — Left & Right Score HUD masks + Stroke.
- **Item** — Item HUD zoom anchored bottom-left with Stroke Start & End synced to Scale speed via the `Zoom` slider.
- **Map** — Minimap Zoom with custom mask saving/resetting.
- **Ability** — Deadlock Ability Highlight (Abilities 1–4, `Without Label`, `Set Out at Playhead`).
- **Time** — Match Timer zoom + native Bounce/Overshoot + reversed exit at end of clip/comp + optional Deep Glow 2.
- **Life** — Curved Health Bar zoom + reversed exit at end of clip/comp + optional Deep Glow 2.
- **Shapes** — 1-click Circle presets, Batch Trim Paths (with Stagger & Reverse), Batch Dashed/Dots/Spin Offset, and Batch FX (`Deep Glow 2`, `Roughen`, `Bounce 8f`).

## Install (with Auto-Update)
Run `install.ps1` in PowerShell:
```powershell
.\install.ps1
```
Then restart After Effects and open **Window > Extensions > SC Toolkit**.

## Auto-Update
Every time **SC Toolkit** opens in After Effects, it silently checks `origin/main` using your local Git credentials (no hardcoded tokens), pulls any new commits, reloads `host/sc_toolkit.jsx`, and refreshes the panel automatically. You can also click the `↻` button in the bottom-right footer to check manually.
