/** Merge the small traced colour island below the left glasses into its hair
 * strand. Both shapes share the entire inner edge; keeping one contour avoids
 * a pale antialias seam when the head is projected. Source SVG stays intact.
 * Install before expression accents and pitch capture canonical geometry.
 */
export function installHairContourRepair(svg){
 const paths=[...svg.querySelector('#mg4-original').children];
 const strand=paths.find(p=>p.getAttribute('d')?.startsWith('M781.187,622.232'));
 const island=paths.find(p=>p.getAttribute('d')?.startsWith('M796.595,692.704 C796.005,692.225'));
 if(!strand||!island)throw Error('Left hair contour source is missing');
 const d=strand.getAttribute('d'),fill=island.getAttribute('fill');
 const start=d.indexOf(' C789.421,676.248'),end=d.indexOf(' C796.595,692.704 803.196,703.824');
 if(start<0||end<=start)throw Error('Left hair contour does not match its shared edge');
 strand.setAttribute('d',d.slice(0,start)+' C790.129,676.1 796.595,692.704 796.595,692.704'+d.slice(end));
 // Retain the source node and child order used by existing rig indices.
 island.setAttribute('fill','none');
 strand.setAttribute('data-hair-contour-repair','strand');
 island.setAttribute('data-hair-contour-repair','merged-island');
 return {count:1,dispose(){strand.setAttribute('d',d);island.setAttribute('fill',fill);strand.removeAttribute('data-hair-contour-repair');island.removeAttribute('data-hair-contour-repair')}};
}
