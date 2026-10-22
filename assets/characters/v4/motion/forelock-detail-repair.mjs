// Remove the garment-colour spur that was traced into the moving forelock.
// Preserve the shared green edge; only taper the short outer brown contour.
// Install after secondary-motion signature checks and before pitch caching.
const SOURCE = {"d":"M729.088,999.025 C729.088,999.025 736.028,1023.9 736.028,1023.9 C736.028,1023.9 740.242,1040.77 740.242,1040.77 C740.242,1040.77 750.421,1078.35 750.421,1078.35 C750.421,1078.35 753.897,1096.05 753.897,1096.05 C754.416,1098.69 754.37,1100.99 757.289,1102.22 C757.289,1102.22 748.285,1142.16 748.285,1142.16 C743.971,1161.3 736.218,1178.7 728.003,1195.65 C728.003,1195.65 724.684,1195.88 724.684,1195.88 C724.684,1195.88 726.494,1186.66 726.494,1186.66 C725.046,1186.39 724.249,1186.93 723.796,1186.33 C726.135,1185.66 728.216,1184.7 729.265,1181.81 C729.265,1181.81 732.827,1180.45 732.827,1180.45 C732.827,1180.45 735.006,1175.88 735.006,1175.88 C735.006,1175.88 744.668,1149.47 744.668,1149.47 C744.668,1149.47 744.525,1148.2 744.525,1148.2 C744.525,1148.2 747.076,1137.59 747.076,1137.59 C747.076,1137.59 750.162,1124.88 750.162,1124.88 C751.519,1119.29 754.616,1113.16 753.351,1107.02 C753.351,1107.02 747.358,1077.92 747.358,1077.92 C747.358,1077.92 729.138,1007.88 729.138,1007.88 C729.138,1007.88 726.721,998.957 726.721,998.957 C726.721,998.957 729.088,999.025 729.088,999.025 Z ","fill":"rgb(80,60,52)"};
const OLD_EDGE = "C728.003,1195.65 724.684,1195.88 724.684,1195.88 C724.684,1195.88 726.494,1186.66 726.494,1186.66 C725.046,1186.39 724.249,1186.93 723.796,1186.33 C726.135,1185.66 728.216,1184.7 729.265,1181.81 C729.265,1181.81 732.827,1180.45 732.827,1180.45 C732.827,1180.45 735.006,1175.88 735.006,1175.88 C735.006,1175.88 744.668,1149.47 744.668,1149.47";
const CLEAN_EDGE = "C727.6,1196.48 727.14,1197.4 726.7,1198.29 C725.89,1198.82 725.38,1198.58 725.96,1197.18 C733.34,1180.3 739.88,1164.72 744.668,1149.47";
// Smooth the small green/brown junction at y1003–1034 and preserve the
// tapered, interleaved highlight boundary at y929–959. Adjacent
// curves share their lower cubic, with a 1.4-unit stroke overlap at the upper
// join to compensate for the original paint order. The former dark islands are covered
// by those surfaces. Other hair curves, paint and local motion stay intact.
const JUNCTION_EDGES = [{"index":389,"fill":"rgb(110,94,87)","before":"C769.471,1002.51 770.004,1000.57 769.495,998.967 C769.495,998.967 769.045,1013.04 769.045,1013.04 C769.045,1013.04 770.938,1012.04 770.938,1012.04 C770.938,1012.04 770.864,1017.02 770.864,1017.02 C770.038,1016.85 769.968,1016.16 769.517,1015.01 C768.281,1018.12 767.001,1022.61 768.292,1025.91 C769.411,1028.77 768.718,1030.78 768.307,1033.78","after":"C771.16,1013 769.56,1023.83 768.307,1033.78"},{"index":878,"fill":"rgb(169,174,121)","before":"C768.718,1030.78 769.411,1028.77 768.292,1025.91 C769.566,1025.66 770.459,1023.99 770.025,1022.08 C769.482,1019.69 770.842,1018.49 770.864,1017.02 C770.864,1017.02 770.938,1012.04 770.938,1012.04 C770.938,1012.04 771.239,1004.55 771.239,1004.55 C771.239,1004.55 773.862,1003.07 773.862,1003.07","after":"C769.56,1023.83 771.16,1013 772.404,1003 C772.9,1003.1 773.4,1003.15 773.862,1003.07"},{"index":873,"fill":"rgb(166,170,118)","before":"C784.365,931.697 783.384,932.493 782.872,931.137 C783.168,929.813 782.172,929.979 781.779,930.348 C780.412,931.629 781.039,933.736 779.985,934.552 C779.607,934.844 778.846,934.554 778.052,933.927 C778.259,937.017 778.496,939.134 777.452,941.437 C775.779,937.764 776.688,933.324 775.165,931.522 C774.506,930.743 773.249,930.692 772.656,931.278 C769.722,934.178 775.696,943.967 773.331,949.166 C774.195,951.605 772.534,953.224 774.221,958.968 ","after":"C783.88,932.22 783.06,934.3 782.84,937.45 C781.65,934.33 781.12,931.18 780.53,928.91 C780.53,935.66 780.53,943.58 779.35,948.14 C777.47,943.61 775.9,936.89 774.98,930.82 C774.63,939.55 774.68,949.9 774.221,958.968 "},{"index":876,"fill":"rgb(200,196,137)","before":"C772.534,953.224 774.195,951.605 773.331,949.166 C775.696,943.967 769.722,934.178 772.656,931.278 C773.249,930.692 774.506,930.743 775.165,931.522 C776.688,933.324 775.779,937.764 777.452,941.437 C778.496,939.134 778.259,937.017 778.052,933.927 C778.846,934.554 779.607,934.844 779.985,934.552 C781.039,933.736 780.412,931.629 781.779,930.348 C782.172,929.979 783.168,929.813 782.872,931.137 C783.384,932.493 784.365,931.697 784.763,931.31 ","after":"C774.68,949.9 774.63,939.55 774.98,930.82 C775.9,936.89 777.47,943.61 779.35,948.14 C780.53,943.58 780.53,935.66 780.53,928.91 C781.12,931.18 781.65,934.33 782.84,937.45 C783.06,934.3 783.88,932.22 784.763,931.31 "}];
const JUNCTION_ISLANDS = [{"index":880,"d":"M771.004,1003 C771.004,1003 771.239,1004.55 771.239,1004.55 C771.239,1004.55 770.938,1012.04 770.938,1012.04 C770.938,1012.04 769.045,1013.04 769.045,1013.04 C769.045,1013.04 769.495,998.967 769.495,998.967 C770.004,1000.57 769.471,1002.51 771.004,1003 Z ","fill":"rgb(91,76,68)","paint":"none"},{"index":938,"d":"M770.864,1017.02 C770.842,1018.49 769.482,1019.69 770.025,1022.08 C770.459,1023.99 769.566,1025.66 768.292,1025.91 C767.001,1022.61 768.281,1018.12 769.517,1015.01 C769.968,1016.16 770.038,1016.85 770.864,1017.02 Z ","fill":"rgb(92,78,69)","paint":"none"},{"index":1749,"d":"M772.135,1034 C772.135,1034 771.667,1038.12 771.667,1038.12 C770.61,1036.63 769.842,1035.14 769.984,1033.56 C770.536,1034.16 771.388,1034.16 772.135,1034 Z ","fill":"rgb(137,139,97)","paint":"rgb(182,191,121)"},{"index":1747,"d":"M768.422,679.015 C766.312,679.574 764.084,678.133 762.066,677.748 C762.079,676.632 761.192,674.389 762.933,673.892 C764.571,673.424 767.072,672.204 767.916,674.073 C768.621,675.633 768.32,677.723 768.422,679.015 Z ","fill":"rgb(175,181,115)","paint":"rgb(166,170,118)","strokeWidth":"1.4"}];
// Keep the short traced colour joins editable; native gradients add no blur
// or per-frame paint calculations. Bounding-box coordinates follow each lock.
const LOCAL_PAINT = [{"index":940,"fill":"rgb(208,223,95)","start":552,"end":580,"colors":["rgb(208,223,95)","rgb(185,196,114)"]},{"index":947,"fill":"rgb(185,196,114)","start":644,"end":667,"colors":["rgb(185,196,114)","rgb(166,170,118)"]},{"index":876,"fill":"rgb(200,196,137)","start":931,"end":944,"colors":["rgb(166,170,118)","rgb(200,196,137)"]},{"index":878,"fill":"rgb(169,174,121)","start":1011,"end":1027,"colors":["rgb(151,149,113)","rgb(182,191,121)"]},{"index":875,"fill":"rgb(182,191,121)","start":1011,"end":1027,"colors":["rgb(151,149,113)","rgb(182,191,121)"]}];
export function installForelockDetailRepair(sourceChildren){
 const node=sourceChildren[580];
 if(node?.getAttribute('d')!==SOURCE.d||node.getAttribute('fill')!==SOURCE.fill)throw Error('Forelock detail source changed: 580');
 const edges=JUNCTION_EDGES.map(row=>({row,node:sourceChildren[row.index]}));
 const islands=JUNCTION_ISLANDS.map(row=>({row,node:sourceChildren[row.index]}));
 for(const {row,node}of edges)if(node?.getAttribute('fill')!==row.fill||node.getAttribute('d').split(row.before).length!==2)throw Error('Forelock junction edge changed: '+row.index);
 for(const {row,node}of islands)if(node?.getAttribute('d')!==row.d||node.getAttribute('fill')!==row.fill)throw Error('Forelock junction island changed: '+row.index);
 const paints=LOCAL_PAINT.map(row=>({row,node:sourceChildren[row.index]}));
 for(const {row,node}of paints)if(node?.getAttribute('fill')!==row.fill)throw Error('Forelock local paint changed: '+row.index);
 const svg=node.ownerSVGElement,NS='http://www.w3.org/2000/svg',defs=svg.ownerDocument.createElementNS(NS,'defs');
 defs.id='mg4-forelock-local-paint';if(svg.querySelector('#'+defs.id))throw Error('Forelock local paint already installed');
 const restores=[];
 for(const {row,node}of edges){const d=node.getAttribute('d');restores.push(()=>node.setAttribute('d',d));node.setAttribute('d',d.replace(row.before,row.after))}
 for(const {row,node}of islands){
  const previous=['fill','stroke','stroke-width'].map(name=>[name,node.getAttribute(name)]);
  restores.push(()=>{for(const[name,value]of previous)value===null?node.removeAttribute(name):node.setAttribute(name,value)});
  node.setAttribute('fill',row.paint);node.setAttribute('stroke',row.paint);node.setAttribute('stroke-width',row.strokeWidth??'.2');
 }
 for(const {row,node}of paints){
  const previous=['fill','stroke'].map(name=>[name,node.getAttribute(name)]),box=node.getBBox();
  restores.push(()=>{for(const[name,value]of previous)value===null?node.removeAttribute(name):node.setAttribute(name,value)});
  const id='mg4-forelock-paint-'+row.index,gradient=svg.ownerDocument.createElementNS(NS,'linearGradient');
  for(const[k,v]of Object.entries({id,gradientUnits:'objectBoundingBox',x1:0,y1:0,x2:0,y2:1}))gradient.setAttribute(k,v);
  const start=Math.max(0,Math.min(1,(row.start-box.y)/box.height)),end=Math.max(start,Math.min(1,(row.end-box.y)/box.height));
  for(const[offset,color]of [[0,row.colors[0]],[start,row.colors[0]],[end,row.colors[1]],[1,row.colors[1]]]){const stop=svg.ownerDocument.createElementNS(NS,'stop');stop.setAttribute('offset',offset);stop.setAttribute('stop-color',color);gradient.append(stop)}
  defs.append(gradient);node.setAttribute('fill','url(#'+id+')');
  if(node.hasAttribute('stroke')&&node.getAttribute('stroke')!=='none')node.setAttribute('stroke','url(#'+id+')');
 }
 svg.append(defs);
 node.setAttribute('d',SOURCE.d.replace(OLD_EDGE,CLEAN_EDGE));
 let disposed=false;
 return{dispose(){if(disposed)return;for(const restore of restores.reverse())restore();defs.remove();node.setAttribute('d',SOURCE.d);disposed=true;}};
}
