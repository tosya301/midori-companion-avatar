// Refine only the short diagonal fringe above the right eyebrow. The old
// seam stroke thickened both segments; their traced interlocking tab left a
// visible step. Keep the eyebrow silhouette and synchronize its mask copies.
const SOURCES = [{"index":2368,"d":"M1082.94,532.951 C1094.79,547.39 1095.14,543.323 1105.94,546.027 C1107.21,546.344 1107.92,547.326 1110.17,547.301 C1108.8,548.422 1107.23,548.169 1105.81,548.038 C1105.81,548.038 1095.74,547.108 1095.74,547.108 C1095.74,547.108 1104.34,555.403 1104.34,555.403 C1105.43,556.462 1106.24,556.683 1105.86,558.308 C1105.68,559.104 1104.62,559.766 1104,560.206 C1104,560.206 1090.52,546.226 1090.52,546.226 C1090.52,546.226 1092.53,545.951 1092.53,545.951 C1093.02,545.884 1093.37,544.884 1093,544.484 C1092.2,543.612 1089.33,543.789 1089.1,544.46 C1088.96,544.881 1089.93,545.635 1089.84,545.885 C1089.84,545.885 1056.36,544.668 1056.36,544.668 C1056.36,544.668 1020.97,547.838 1020.97,547.838 C1019.58,547.962 1018.28,548.514 1017.01,549.105 C1017.11,548.111 1016.3,547.602 1015.47,547.939 C1014.95,548.147 1014.04,548.995 1012.72,548.211 C1014,546.707 1016.56,546.777 1018.36,545.306 C1016.22,543.741 1014.69,544.984 1012.91,544.711 C1012.91,544.711 1019.02,542.082 1019.02,542.082 C1019.02,542.082 1025.27,541.332 1025.27,541.332 C1045.64,538.891 1066.13,539.342 1087.08,543.226 C1087.08,543.226 1078.97,534.321 1078.97,534.321 C1079.5,534.072 1080.04,531.712 1080.47,532.122 C1081.01,532.635 1081.72,533.533 1082.94,532.951 Z ","fill":"rgb(75,61,59)"},{"index":2496,"d":"M1041.2,483.635 C1040.24,484.252 1039.8,485.112 1038.55,485.48 C1038.55,485.48 1031.91,476.182 1031.91,476.182 C1030.35,473.998 1028.78,471.577 1030.64,468.904 C1030.64,468.904 1041.2,483.635 1041.2,483.635 Z ","fill":"rgb(113,98,92)"},{"index":2508,"d":"M1063.58,509.352 C1063.58,509.352 1082.94,532.951 1082.94,532.951 C1081.72,533.533 1081.01,532.635 1080.47,532.122 C1080.04,531.712 1079.5,534.072 1078.97,534.321 C1064.74,518.699 1050.81,502.637 1038.55,485.48 C1039.8,485.112 1040.24,484.252 1041.2,483.635 C1041.2,483.635 1057.07,502.698 1057.07,502.698 C1057.07,502.698 1063.58,509.352 1063.58,509.352 Z ","fill":"rgb(95,78,72)"},{"index":2493,"d":"M1031.91,476.182 C1031.91,476.182 1038.55,485.48 1038.55,485.48 C1050.81,502.637 1064.74,518.699 1078.97,534.321 C1078.97,534.321 1087.08,543.226 1087.08,543.226 C1066.13,539.342 1045.64,538.891 1025.27,541.332 C1025.27,541.332 1023.14,541.122 1023.14,541.122 C1027.28,519.624 1029.15,497.7 1029.86,475.027 C1031.07,474.966 1031.44,476.168 1031.91,476.182 Z ","fill":"rgb(250,238,238)"}];
const OLD_JOIN='C1079.5,534.072 1080.04,531.712 1080.47,532.122 C1081.01,532.635 1081.72,533.533 1082.94,532.951';
const JOIN='C1080.8,533.85 1081.45,533.55 1082.1,533.25';
const OLD_SKIN_EDGE='C1050.81,502.637 1064.74,518.699 1078.97,534.321';
const SKIN_EDGE='C1047.43,497.91 1057.43,509.05 1068.3,521.6 C1072.6,525.93 1075.3,529.6 1079.4,534.65';
const DIAGONAL='M1063.58 509.352 L1072.315 520 C1075.6 524.13 1078.8 529.2 1082.1 533.25 C1081.45 533.55 1080.8 533.85 1080.05 534.1 C1075.8 529.16 1072.6 525.93 1068.3 521.6 C1057.43 509.05 1047.43 497.91 1038.55 485.48 C1039.8 485.112 1040.24 484.252 1041.2 483.635 L1057.07 502.698 L1063.58 509.352 Z';
export function installFringeDiagonalRepair(svg){
 const original=svg.querySelector('#mg4-original'),NS='http://www.w3.org/2000/svg';
 const sources=SOURCES.map(row=>({row,node:original?.children[row.index]}));
 for(const{row,node}of sources)if(node?.getAttribute('d')!==row.d||node.getAttribute('fill')!==row.fill)throw Error('Fringe diagonal source changed: '+row.index);
 if(svg.querySelector('#mg4-fringe-diagonal-defs'))throw Error('Fringe diagonal already installed');
 const brow=sources[0],copies=[...svg.querySelectorAll('path')].filter(n=>n.getAttribute('d')===brow.row.d);
 if(copies.length!==4||copies.filter(n=>n.getAttribute('fill')==='black').length!==2||copies.filter(n=>n.getAttribute('fill')===brow.row.fill).length!==2||copies.some(n=>n!==brow.node&&n.getAttribute('data-source-path')!=='2377'))throw Error('Fringe diagonal: unexpected brow copies');
 const keys=['d','fill','stroke','stroke-width'];
 const saved=[...copies,...sources.slice(1).map(s=>s.node)].map(node=>({node,attrs:keys.map(k=>node.getAttribute(k))}));
 for(const n of copies)n.setAttribute('d',brow.row.d.replace(OLD_JOIN,JOIN).replace('M1082.94,532.951','M1082.1,533.25').replaceAll('1078.97,534.321','1080.05,534.1'));
 for(const{node}of sources.slice(1,3))node.setAttribute('stroke-width','.2');
 sources[2].node.setAttribute('d',DIAGONAL);
 sources[2].node.setAttribute('stroke-width','.3');
 // Match the face fill to the tapered ink edge so pitch cannot expose a gap.
 sources[3].node.setAttribute('d',sources[3].row.d.replace(OLD_SKIN_EDGE,SKIN_EDGE).replace('C1078.97,534.321','C1079.4,534.65'));
 const defs=svg.ownerDocument.createElementNS(NS,'defs');defs.id='mg4-fringe-diagonal-defs';
 const gradient=svg.ownerDocument.createElementNS(NS,'linearGradient');
 for(const[k,v]of Object.entries({id:'mg4-fringe-diagonal-ink',x1:0,y1:0,x2:0,y2:1,gradientUnits:'objectBoundingBox'}))gradient.setAttribute(k,v);
 for(const[offset,color]of [[0,'rgb(95,78,72)'],[.72,'rgb(95,78,72)'],[1,'rgb(75,61,59)']]){const stop=svg.ownerDocument.createElementNS(NS,'stop');stop.setAttribute('offset',offset);stop.setAttribute('stop-color',color);gradient.append(stop)}
 defs.append(gradient);svg.append(defs);
 for(const k of ['fill','stroke'])sources[2].node.setAttribute(k,'url(#mg4-fringe-diagonal-ink)');
 let disposed=false;
 return{dispose(){if(disposed)return;for(const{node,attrs}of saved)keys.forEach((k,i)=>attrs[i]===null?node.removeAttribute(k):node.setAttribute(k,attrs[i]));defs.remove();disposed=true;}};
}
