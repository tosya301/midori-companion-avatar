// Local point cleanup and an interior right-hair antialias backing.
// Remove only the isolated old eyelid ink exposed by the slightly raised rim.
// Its adjacent peach eyeshadow and all other crease/frame paths stay intact.
export function installPrecisionRepair(svg) {
  const hair=[...svg.querySelector('#mg4-original').children].find(n=>n.getAttribute('d')?.startsWith('M1114.87,729.92'));
  if(!hair || hair.getAttribute('fill')!=='rgb(92,77,70)')throw Error('Precision cleanup: inner hair paint changed');
  const source=svg.querySelector('#rfs-foreground [data-source-path="2591"]');
  if(!source || source.getAttribute('fill')!=='rgb(128,101,89)'
    || !source.getAttribute('d')?.startsWith('M1046.02,595.069 C1044.93,595.084')) throw Error('Precision cleanup: point source changed');
  const rows=[...svg.querySelectorAll('path')].filter(n=>n.getAttribute('d')===source.getAttribute('d')
    && n.getAttribute('fill')===source.getAttribute('fill') && !n.closest('mask,clipPath'))
    .map(node=>({node,display:node.getAttribute('display')}));
  if(rows.length!==3)throw Error('Precision cleanup: point copy count changed: '+rows.length);
  for(const {node}of rows){node.setAttribute('display','none');node.setAttribute('data-precision-point-cleanup','');}
  // A small matte wholly inside the right rear hair. Neighboring traced fills
  // are individually antialiased, and their joint coverage can fall below 1
  // at subpixel angles. Fill that coverage from behind using the native paint;
  // the original highlights, borders and silhouette remain on top, unchanged.
  // Install before pitch collection so this matte follows the same projection.
  const backing=svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg','path');
  for(const[k,v]of Object.entries({'data-precision-repair':'right-hair-interior',d:'M1093 783 C1114 784 1142 790 1175 796 L1175 935 L1100 925 Z',fill:hair.getAttribute('fill'),'pointer-events':'none','aria-hidden':'true'}))backing.setAttribute(k,v);
  svg.querySelector('#mg4-rotation').prepend(backing);
  return {pointCopies:rows.length,backing,dispose(){backing.remove();for(const{node,display}of rows){if(display===null)node.removeAttribute('display');else node.setAttribute('display',display);node.removeAttribute('data-precision-point-cleanup');}}};
}
