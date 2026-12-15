import {build} from 'vite';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {existsSync, cpSync} from 'node:fs';
import {nebbiaStrokesPlugin} from './dev/nebbia/nebbiaStrokesPlugin.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
process.chdir(root);
await build({
  root, base: './', configFile: false,
  resolve: {alias: {
    '../VisualizerShell': resolve('Shell.jsx'),
    '../VisualizerSubtitleOverlay': resolve('NoSubtitles.jsx'),
    '../VisualizerHarmonyOverlay': resolve('Shell.jsx'),
    './lyricRenderQualityPin': resolve('Shell.jsx'),
    '../../../stores/useVideoLayerSettingsStore': resolve('Shell.jsx'),
    'react-i18next': resolve('Shell.jsx'),
    '../../../services/analysis/drumHits': resolve('clockOnly.mjs'),
    '../../../services/analysis/vocalEnvelope': resolve('clockOnly.mjs'),
    'lucide-react/dynamicIconImports': resolve('icons.mjs'),
    '@': resolve('src'),
  }},
  plugins: [nebbiaStrokesPlugin()],
  build: {
    license: {fileName: "licenses/dependencies.json"},
    reportCompressedSize: false, chunkSizeWarningLimit: 1100,
    rolldownOptions: {
      output: {
        // Use the static host's existing binary MIME allowlist.
        assetFileNames: asset => asset.names.some(name => name.endsWith('.fpx'))
          ? 'assets/[name]-[hash].bin' : 'assets/[name]-[hash][extname]',
      },
    },
  },
});
if (!existsSync('dist/nebbia-strokes.json')) throw Error('Missing AnimCJK data');
cpSync('src/components/visualizer/nebbia/nebbiaRaindrop.LICENSE.txt','dist/licenses/nebbiaRaindrop.LICENSE.txt');
