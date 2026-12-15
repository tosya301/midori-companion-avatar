# Aurora and the Milky Green 0.7.91 update

The 12-mode Folia bundle is unchanged. **Aurora** runs separately
from [plain browser modules](../lyrics-stage/aurora/) and requires no build.
Keep its [source and notices](#aurora-original-official-folium-sample-agpl-30) with the host.
The Original renderer also runs directly from source. For a local check run
`node --test tests/lyrics-aurora.test.mjs`, then start the Python server and
open [the Aurora demo](http://127.0.0.1:5178/?lyricsFixture=1&lyricsMode=folium:aurora).
The separate [Folia build procedure](../docs/FOLIA_BUILD.md) and archive describe the bundled Folia build only.

## Aurora: original official Folium sample (AGPL-3.0)

`aurora/client.mjs` is the unchanged 1.0.1 `sample-aurora-visualizer` client from
[chthollyphile/folia-major](https://github.com/chthollyphile/folia-major/tree/6f48dab/mods/sample-aurora-visualizer),
checkout `6f48dab` (2026-10-05), by Folia Mod Samples / Folia contributors.
The original manifest is retained as `aurora/mod.json`. See
[AGPL-3.0](licenses/folia-AGPL-3.0.txt). The complete runtime source is supplied
without bundling. `aurora/index.html`, `bridge.mjs`, and `timeline.mjs` are local
host adapters, connecting the existing song clock and line lyrics, preserving
transparent composition, handling pause/seek/track changes and renderer cleanup.
No Folium loader, account integration or audio capture is installed.

Midori Companion Avatar adapts the Milky Green 0.7.91 bridge to its local
and public song clocks, stops drawing when paused, and fits the line below
the avatar. Source files are available at [client](aurora/client.mjs),
[adapter](aurora/bridge.mjs), [timeline](aurora/timeline.mjs),
[clock](clock.mjs), [page](aurora/index.html) and [manifest](aurora/mod.json).
The sample manifest references an optional upstream store preview, which is
not used or distributed by the host. Aurora is independent of the older
Folia bundle and its source archive. The web host offers Aurora as a manual selection.
