# MarkdownTables

A Vencord/Vesktop plugin that renders GitHub-style markdown tables inside Discord messages.

Inspired by [yafyx/markdownTables](https://github.com/yafyx/markdownTables) (the Equicord implementation).

## What it does

Discord's message renderer normally shows pipe tables (`| a | b |`) as raw text.
This plugin adds a markdown rule that detects pipe tables and renders them as real
HTML tables in the message body.

- Pipe tables with or without outer pipes
- Left / center / right alignment via `:` markers
- Escaped pipes (`\|`) inside cells
- Multiple tables per message
- Skips code blocks and malformed tables

## Install (Vesktop / Vencord, on Ubuntu)

This is a **Vencord plugin**, not a standalone app. It must be built into Vencord
(the client mod that Vesktop bundles).

> Tested on Ubuntu 26.04, Vencord 1.15.x + Vesktop 1.7.2. Parser + rule
> registration + React element output verified end-to-end in a running Vesktop.

### Option A — build Vencord with the plugin and point Vesktop at it

1. Prerequisites

   ```bash
   sudo apt install git nodejs npm
   sudo npm i -g pnpm
   ```

2. Clone Vencord and drop the plugin in

   ```bash
   git clone https://github.com/Vendicated/Vencord
   cd Vencord
   cp -r /path/to/markdownTables-vencord/src/* src/plugins/markdownTables/
   ```

   (Plugin folder name is arbitrary; keep `index.tsx` as the entry.)

3. Install deps and build

   ```bash
   pnpm i
   pnpm build
   ```

4. Point Vesktop at the build output

   In Vesktop: **Settings → Vencord → Vencord Location** → select the directory
   containing `dist/`. Restart Vesktop.

   The location is persisted as `vencordDir` in
   `~/.config/vesktop/state.json`, e.g.:

   ```json
   { "vencordDir": "/home/<user>/.local/share/vencord-markdowntables/dist" }
   ```

### Option B — userplugin folder (if your Vencord supports it)

Copy the plugin source into `src/userplugins/markdownTables/`, then rebuild as above.

### Enable the plugin

After Vesktop loads the build, make sure the plugin is enabled in the Vencord
settings (`plugins.MarkdownTables.enabled = true`). This repo does not force-enable it.

## Test

```bash
npm test
```

Bundles the parser test with esbuild and runs it. Covers basic tables, alignment,
escaped pipes, multiple tables, fenced code exclusion, and malformed separators.

## Notes / caveats

- The `patches` in `index.tsx` mirror the upstream Equicord plugin and target a
  Vencord build whose markdown parser still exposes `paragraph:{order:}`.
  If Vencord has moved on, adjust the `find`/`replace` strings, or rely on the
  runtime `start()` installation which adds the rule to `Parser.defaultRules`.
- Vesktop's own "Vencord Location" picker is the supported way to load a custom
  build without touching the packaged app.

## License

GPL-3.0-or-later. See [LICENSE](./LICENSE).