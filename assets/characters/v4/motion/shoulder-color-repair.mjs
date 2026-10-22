// Match the two left shoulder outlines to the existing right shoulder ink.
// Keep the original hand-drawn contours and let the existing seam repair
// sample the corrected ink; removing its coverage reopens moving edge gaps.
// Install before fill-seam repair and before motion captures source geometry.
const SOURCE = [
  {
    "index": 1752,
    "fill": "rgb(17,11,11)",
    "d": "M843.919,957.79 C844.054,958.569 843.513,958.759 843.207,959.074 C838.158,961.587 832.223,957.688 833.056,963.011 C833.254,964.279 831.998,964.943 831.855,966 C831.855,966 831.3,970.093 831.3,970.093 C829.029,974.443 828.508,979.301 827.165,984.205 C825.677,989.637 826.438,994.85 827.34,1000.03 C826.926,1000.21 826.182,1000.34 825.986,999.511 C824.222,999.829 824.281,1001.97 823.723,1002.61 C822.673,1003.82 822.343,1006.21 823.917,1007.08 C823.917,1007.08 824.015,1007.99 824.015,1007.99 C823.367,1007.89 822.882,1008.2 822.672,1008.57 C822.225,1009.37 822.749,1011.13 822.647,1011.66 C821.588,1012.66 820.493,1013.86 821.174,1015.14 C821.796,1016.31 821.577,1017.57 821.108,1018.84 C820.683,1018.75 820.164,1018.81 819.667,1019.06 C819.039,1018.28 818.044,1017.36 818.009,1016.09 C818.009,1016.09 821.955,997.015 821.955,997.015 C823.535,989.576 823.915,982.288 826.153,975.198 C828.17,968.81 828.728,962.436 832.564,955.854 C832.564,955.854 823.141,956.062 823.141,956.062 C822.646,955.293 822.773,953.728 823.919,953.658 C823.919,953.658 831.988,952.239 831.988,952.239 C831.988,952.239 839.778,953.138 839.778,953.138 C842.658,953.47 844.413,955.702 843.919,957.79 Z "
  },
  {
    "index": 1753,
    "fill": "rgb(14,11,9)",
    "d": "M817.055,958.647 C812.832,960.385 808.238,959.898 803.832,963.918 C802.472,962.508 803.128,961.757 805.245,961.292 C801.382,960.866 797.768,962.574 793.815,964.003 C793.815,964.003 792.843,961.052 792.843,961.052 C800.843,957.658 807.72,958.4 811.969,957.105 C813.338,956.687 815.024,957.076 815.999,954.777 C816.702,954.191 818.725,953.861 820.047,954.299 C818.883,955.607 817.47,956.656 817.055,958.647 Z "
  },
  {
    "index": 93,
    "fill": "rgb(143,110,101)",
    "d": "M1205,986.832 C1206.69,988.891 1210.09,988.573 1213.08,989.43 C1208.07,991.288 1202.5,988.933 1197.1,989.095 C1191.51,989.262 1187.41,987.543 1182.23,986.791 C1182.23,986.791 1163.05,984.003 1163.05,984.003 C1160.49,983.632 1159.25,983.962 1157.94,985.709 C1156,986.747 1155.84,984.589 1157.29,984.185 C1155.75,981.747 1155.2,979.841 1155.87,978.097 C1161.23,980.337 1167.27,980.871 1173.26,981.818 C1173.26,981.818 1205,986.832 1205,986.832 Z "
  }
];
const installed=new WeakMap();
export function installShoulderColorRepair(svg){
 if(installed.has(svg))return installed.get(svg);
 const children=[...(svg.querySelector('#mg4-original')?.children||[])];
 const nodes=SOURCE.map(row=>children[row.index]);
 if(SOURCE.some((row,i)=>nodes[i]?.getAttribute('d')!==row.d||nodes[i].getAttribute('fill')!==row.fill||nodes[i].hasAttribute('stroke')))
  throw Error('Shoulder color repair: source outlines changed');
 const targets=nodes.slice(0,2),paint=nodes[2].getAttribute('fill');
 if(SOURCE.slice(0,2).some(row=>[...svg.querySelectorAll('path')].filter(n=>n.getAttribute('d')===row.d).length!==1))
  throw Error('Shoulder color repair: unexpected outline copy');
 for(const node of targets)node.setAttribute('fill',paint);
 let disposed=false;
 const api={count:targets.length,dispose(){
  if(disposed)return;
  targets.forEach((node,i)=>{node.setAttribute('fill',SOURCE[i].fill);});
  installed.delete(svg);disposed=true;
 }};
 installed.set(svg,api);return api;
}
