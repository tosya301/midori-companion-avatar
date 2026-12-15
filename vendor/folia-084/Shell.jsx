// The host already owns the background, controls and song transcript.
// Nothing in the iframe needs Folia's player, media library or settings UI.
import React from 'react';
import {resolveThemeFontStack, resolveThemeFontWeight} from './src/utils/fontStacks';
import {DEFAULT_LYRIC_RENDER_QUALITY} from './src/utils/lyricRenderQuality';

export const useLyricRenderQualityPin = () => null;
export const useGlobalLyricRenderQuality = () => DEFAULT_LYRIC_RENDER_QUALITY;
export const useVideoLayerSettingsStore = select => select({videoLayerEnabled: false});
export const HarmonyTopContext = React.createContext(0);
export const useTranslation = () => ({t: () => ''});
export default function Shell({theme, className = '', children, renderBackground = true}) {
  return <div className={'relative flex h-full w-full items-center justify-center overflow-hidden ' + className}
    style={{fontFamily: resolveThemeFontStack(theme), fontWeight: resolveThemeFontWeight(theme, 400),
      background: renderBackground ? theme.backgroundColor : 'transparent'}}>
    {children}
  </div>;
}
