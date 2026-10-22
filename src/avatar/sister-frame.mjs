// Final portrait coordinates. Keep the original width/scale while removing
// the taller SVG portrait's empty headroom from the native mesh window.
export const SISTER_FRAMES = Object.freeze({
  'milky-white': Object.freeze({ width: 1914, height: 1989, headLeft: 540, headRight: 1430, controlsAnchor: Object.freeze([1430, 170]) }),
  'milky-black': Object.freeze({ width: 1914, height: 2025, headLeft: 540, headRight: 1430, controlsAnchor: Object.freeze([1420, 150]) }),
});

export const SISTER_SCREEN_GAP = 16;

// Match positionOverlays' headwear anchor and compact-size adjustment. Limit
// desktop travel by the toolbar's outer edge, mirrored around the art center
// on the left, so both sides retain the same space without flipping buttons.
export function sisterHorizontalFootprint(width, modelId, controlsWidth=31) {
  const frame=SISTER_FRAMES[modelId],artWidth=width-37,center=8+artWidth/2;
  const anchor=8+frame.controlsAnchor[0]*artWidth/frame.width;
  const edge=width-controlsWidth-7,compact=Math.max(0,Math.min(1,(420-width)/206));
  const x=Math.max(7,Math.min(edge,anchor+Math.max(0,edge-anchor)*compact));
  const right=x+controlsWidth;
  return {left:2*center-right,right};
}

export function sisterControlsPosition({ x, y, width, height, controlsWidth, controlsHeight, workArea }) {
  const left = Math.max(7, (workArea?.x ?? 0) + 7);
  const right = Math.min(width, workArea ? workArea.x + workArea.width : width) - controlsWidth - 7;
  const top = Math.max(8, (workArea?.y ?? 0) + 8);
  const bottom = Math.min(height, workArea ? workArea.y + workArea.height : height) - controlsHeight - 8;
  return { x: Math.max(left, Math.min(Math.max(left, right), x)),
    y: Math.max(top, Math.min(Math.max(top, bottom), y)) };
}
