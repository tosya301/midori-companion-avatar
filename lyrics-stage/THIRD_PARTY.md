# Lyric-stage authorship, source and licenses

## Original: Tim's own renderer (MIT)

`original/` is Tim's self-developed lyric renderer, not an unrelated upstream or
third-party project. It retains five modes: `luminous`, `blueprint`, `cinema`,
`cloud`, and `mindscape`. Copyright (c) 2026 Tim and contributors.
See [the MIT notice](licenses/original-MIT.txt). Its code license does not grant
rights to independent artwork, music, lyrics or other supplied media.

## Folia: modified AGPL code, complete corresponding source

Folia is derived from [chthollyphile/folia-major](https://github.com/chthollyphile/folia-major),
base package version **0.6.16**, recorded base commit
`446e9038b8e43f44d4ed0628ce5b8fc8ad22538c`. Selected changes were backported from
[v0.7.3](https://github.com/chthollyphile/folia-major/releases/tag/v0.7.3), commit
`04d222779b2bd63fd04436cb7477c7de5dd5f008`; this is **not** a full v0.7.3 upgrade.
Upstream author chthollyphile and contributors remain credited in
`vendor/folia/package.json`, `CONTRIBUTORS.md`, `.all-contributorsrc` and the
unmodified upstream README. Folia code remains under its supplied
**AGPL-3.0** notice: [full license](licenses/folia-AGPL-3.0.txt), also retained as
`vendor/folia/LICENSE`. It is not relicensed under the host's MIT license.

Tim's Midori adaptations include the same-origin parent-message lyric transport,
transparent embedded document, ten registered visualizers, Monet geometry
and shared host motion, Pendolo Day styling, selected Sonnet/Monet/Pendolo fixes,
Tempera and the Cappella conversation pack. The source-distribution preparation
on 2026-09-08 changes build metadata only, not renderer code, timing, colors,
geometry or image pixels. See `vendor/folia/MIDORI_MODIFICATIONS.md`.

Retained modes: `classic`, `cadenza`, `partita`, `fume`, `monet`,
`pendolo`, `diorama`, `sonnet`, `cappella`, `tempera`.
Tempera retains its intentional opaque painters and default effect; its optional
editor/settings UI is not newly integrated. Monet's host-only audio rail uses
simulated breathing when no local audio analysis exists, not Spotify PCM/FFT.
Cappella retains fixed left 奶黑 and right 阿绿 with the supplied two avatars and
three stickers, without replacing them with placeholders. Day/Night adaptations
and the deployed track-transition behavior are retained.

The 2026-12-15 update adds selected Monet, Sonnet and CJK fixes to this build.
[Four additional visualizers](../vendor/folia-084/) are from chthollyphile and
contributors' [Folia 0.8.4](https://github.com/chthollyphile/folia-major/releases/tag/v0.8.4)
under AGPL-3.0. Their editable subset and Midori's separate build and playback
host are in the same source download. Tune uses a modified subset of Fusion
Pixel Font 10px (SIL OFL 1.1). Nebbia uses AnimCJK stroke data under the
Arphic Public License and a raindrop-fx sprite by SardineFish under MIT.
See the notices in `folia-084/licenses/` and the matching source tree.

**Corresponding source is included**, not an external private workspace pointer:
[`vendor/folia/`](../vendor/folia/), with lockfile, build configuration, renderer
assets, tests and upstream supporting source. A downloadable source offer is
[`source/folia-source.zip`](../source/folia-source.zip). The exact reconstruction,
verification evidence and limitations are in [FOLIA_BUILD.md](../docs/FOLIA_BUILD.md)
and [FOLIA_SOURCE_MANIFEST.json](../docs/FOLIA_SOURCE_MANIFEST.json).
No patch replay, private archive or private Git history is needed. The former
incomplete incremental patch recipe is superseded; do not apply old host/duo
patches to this already-modified source tree.

The build is a static embedded web renderer. It does not start Folia's Electron
shell, library/account services, development server or legacy localhost WebSocket
bridge. `MIDORI_LYRIC_STAGE_BUILD=1` disables PWA generation; `ELECTRON=true` sets
relative asset URLs and does not itself start Electron.

## Dependency notices

`licenses/folia-dependencies/index.json` inventories the clean-installed lockfile
packages (including development tools) and links copied package-supplied license
and notice texts. This is not a runtime-only dependency graph or a legal approval.
Some packages provide a declared license but no separate notice file; platform-
specific packages not installed on this Linux build are listed separately. The
lockfile records their pinned resolutions. Upstream dependencies may impose
additional obligations; this distribution does not certify exhaustive license
compatibility or complete source compliance for every bundled dependency.

## Character artwork and media rights

On 2026-12-15 the maintainer confirmed public distribution of new media
with Midori Companion Avatar v0.4.0. The earlier confirmation of 2026-09-08
applies to its original distribution. Neither record grants a separate
license for the artwork. See `ASSET_RIGHTS.md` in the host project.

Mingqian Nailv / 明前奶绿 character artwork and related Cappella images are
credited to Mingqian Nailv / 明前奶绿 and their respective creators and rights
holders. Other artwork, icons, photographs, music, lyrics and album covers
remain subject to their own rights. Service terms apply to remote content.

The host is a noncommercial fan project. MIT and AGPL code retain their
respective licenses. Third-party dependency terms continue to apply.

Preparing this source archive does not itself publish it or contact accounts.
