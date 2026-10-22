// The original left brow contains a short hair-edge tab painted in brow ink.
// An existing gray-brown patch covers it, but matching antialiased edges retain
// a dark fringe. Remove only that tab from the brow and its protection copies;
// keep the original hair-colored patch and the continuing hair strand intact.
// Install after all source copies exist, before expression accents and pitch.
const SOURCE_BROW = "M872.885,540.228 C872.551,540.614 872.187,541.366 872.529,541.622 C872.971,541.952 874.167,542.173 875.159,542.444 C874.475,542.754 873.648,543.193 873.336,543.676 C872.849,544.43 872.938,545.288 873.037,546.15 C862.524,545.039 852.134,543.798 840.94,544.939 C840.94,544.939 841.335,550.85 841.335,550.85 C841.335,550.85 839.976,550.999 839.976,550.999 C839.976,550.999 839.87,544.892 839.87,544.892 C839.87,544.892 828.886,545.176 828.886,545.176 C828.886,545.176 823.682,545.529 823.682,545.529 C823.682,545.529 814.31,546.349 814.31,546.349 C814.31,546.349 799.277,549.162 799.277,549.162 C798.245,549.356 797.658,549.742 796.665,550.197 C796.665,550.197 787.539,552.086 787.539,552.086 C787.476,551.956 787.096,551.55 786.95,551.433 C790.193,549.902 793.552,548.74 797.01,548.072 C797.01,548.072 827.116,542.257 827.116,542.257 C828.26,542.036 828.48,542.549 829.462,543.028 C830.319,543.446 831.09,542.685 831.176,542.054 C833.682,542.257 837.072,541.496 839.283,540.563 C840.576,540.852 842.449,540.655 844.35,540.628 C844.35,540.628 872.885,540.228 872.885,540.228 Z ";
const SOURCE_HAIR = "M841.052,590.077 C840.635,589.844 840.11,589.877 840.012,589.465 C839.877,588.896 839.981,588.359 840.058,588.005 C840.058,588.005 847.35,586.804 847.35,586.804 C847.35,586.804 844.043,574.995 844.043,574.995 C844.043,574.995 841.252,561.906 841.252,561.906 C841.252,561.906 840.669,555.493 840.669,555.493 C840.496,553.591 840.002,552.541 839.976,550.999 C839.976,550.999 841.335,550.85 841.335,550.85 C841.335,550.85 842.372,558.701 842.372,558.701 C842.372,558.701 846.352,578.695 846.352,578.695 C846.352,578.695 849.892,591.15 849.892,591.15 C847.936,589.009 845.966,588.185 842.969,589.559 C842.164,588.237 840.82,589.011 841.052,590.077 Z ";
const SOURCE_PATCH = "M840.94 544.939 C840.94 544.939 841.335 550.85 841.335 550.85 C841.335 550.85 839.976 550.999 839.976 550.999 C839.976 550.999 839.87 544.892 839.87 544.892 Z";
const TAB = "C840.94,544.939 841.335,550.85 841.335,550.85 C841.335,550.85 839.976,550.999 839.976,550.999 C839.976,550.999 839.87,544.892 839.87,544.892";
const LOWER_EDGE = "C840.94,544.939 839.87,544.892 839.87,544.892";
const installed = new WeakMap();

export function installBrowHairRepair(svg) {
  if(installed.has(svg))return installed.get(svg);
  const children=[...(svg.querySelector('#mg4-original')?.children||[])];
  const brow=children[2436],hair=children[2501],patch=svg.querySelector('#mg4-brow-hair-color-fix-left');
  if(brow?.getAttribute('d')!==SOURCE_BROW||brow.getAttribute('fill')!=='rgb(49,33,30)'||
    hair?.getAttribute('d')!==SOURCE_HAIR||hair.getAttribute('fill')!=='rgb(144,126,119)'||
    patch?.getAttribute('d')!==SOURCE_PATCH||patch.getAttribute('fill')!=='rgb(144,126,119)')
    throw Error('Brow hair repair: source brow, hair or existing color patch changed');
  const rows=[...svg.querySelectorAll('path')].filter(n=>n.getAttribute('d')===SOURCE_BROW);
  // Original ink + visible foreground ink + the two eyelid-protection masks.
  // Validate the complete set before mutating anything, so an asset revision
  // cannot silently leave a stale dark copy behind or change another strand.
  if(rows.length!==4||!rows.includes(brow)||rows.filter(n=>n.getAttribute('fill')==='rgb(49,33,30)').length!==2||
    rows.filter(n=>n.getAttribute('fill')==='black').length!==2||
    rows.some(n=>n!==brow&&n.getAttribute('data-source-path')!=='2445'))
    throw Error('Brow hair repair: unexpected source copy set');
  const corrected=SOURCE_BROW.replace(TAB,LOWER_EDGE);
  for(const node of rows)node.setAttribute('d',corrected);
  let disposed=false;
  const api={count:rows.length,dispose(){
    if(disposed)return;
    for(const node of rows)node.setAttribute('d',SOURCE_BROW);
    installed.delete(svg);disposed=true;
  }};
  installed.set(svg,api);return api;
}
