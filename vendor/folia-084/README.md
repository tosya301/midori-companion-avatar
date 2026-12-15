# Midori · four Folia scenes

Derived on 2026-12-15 from [Folia 0.8.4](https://github.com/chthollyphile/folia-major/tree/72aba91dc2cb727eead2769a7adc7b8bb4021517), by chthollyphile and contributors. See LICENSE (AGPL-3.0) and CONTRIBUTORS.md.

The selected upstream files in src/ and dev/nebbia/ provide Tune, Nebbia, Lumière and Metaphor. Midori adds the entry point, playback adapter, CSS, shell, icon selection and build config. The trimmed package and lockfile retain the release's direct renderer dependency versions. The four effects have independent lazy entry points. They do not import the desktop app, source providers or settings panels.

Use Node 24 or newer in this directory, with the surrounding source-offer layout intact.

```sh
npm ci --ignore-scripts
npm test
npm run build
```

The build emits dist/. Deploy its complete contents to lyrics-stage/folia-084/. The build uses the upstream plugin to download hash-pinned AnimCJK inputs for the stroke map. A missing map fails the build. Playback reads that map locally. Keep the accompanying license files, including Fusion Pixel and its upstream OFL notices, AnimCJK's Arphic license and modification notice, and the MIT raindrop sprite notice. Bundled package notices are in dist/licenses/dependencies.json.

## Host contract

Open index.html?visualizer=tune (or nebbia, lumiere, metaphor) inside a same-origin iframe. The child announces midori-lyrics-ready with engine folia and its mode. The host sends midori-lyrics-state with matching mode, light/night theme, track and timed lines in state. The host owns playback and can seek, pause and stop. The two shared helpers in lyrics-stage/ supply the playback clock and cue conversion. The iframe does not capture audio or run source separation. It uses the visualizers' ordinary unanalysed path. Word times take priority. Fallback glyph timing is an estimate used only for rendering.

The host offers ten other Folia effects through the separate vendor/folia/ build and its original event bridge. Both builds and their provenance are described in docs/FOLIA_BUILD.md.
