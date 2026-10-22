// Bring the left brow body to its existing, approved brown tip color.
// Install after brow-hair repair and fill-seam repair, before motion capture.
// Preserve the original contour, hand-drawn width and black protection masks.
const BODY = "M872.885,540.228 C872.551,540.614 872.187,541.366 872.529,541.622 C872.971,541.952 874.167,542.173 875.159,542.444 C874.475,542.754 873.648,543.193 873.336,543.676 C872.849,544.43 872.938,545.288 873.037,546.15 C862.524,545.039 852.134,543.798 840.94,544.939 C840.94,544.939 839.87,544.892 839.87,544.892 C839.87,544.892 828.886,545.176 828.886,545.176 C828.886,545.176 823.682,545.529 823.682,545.529 C823.682,545.529 814.31,546.349 814.31,546.349 C814.31,546.349 799.277,549.162 799.277,549.162 C798.245,549.356 797.658,549.742 796.665,550.197 C796.665,550.197 787.539,552.086 787.539,552.086 C787.476,551.956 787.096,551.55 786.95,551.433 C790.193,549.902 793.552,548.74 797.01,548.072 C797.01,548.072 827.116,542.257 827.116,542.257 C828.26,542.036 828.48,542.549 829.462,543.028 C830.319,543.446 831.09,542.685 831.176,542.054 C833.682,542.257 837.072,541.496 839.283,540.563 C840.576,540.852 842.449,540.655 844.35,540.628 C844.35,540.628 872.885,540.228 872.885,540.228 Z ";
const TIP = "M885.921,541.054 C885.921,541.054 889.915,541.844 889.915,541.844 C893.792,542.61 896.714,543.509 896.008,544.84 C895.377,544.664 893.878,543.544 892.711,545.594 C894.984,546.167 897.406,546.498 898.89,548.814 C896.587,548.111 894.967,548.32 893.066,548.185 C893.066,548.185 890.764,548.022 890.764,548.022 C890.764,548.022 873.037,546.15 873.037,546.15 C872.938,545.288 872.849,544.43 873.336,543.676 C873.648,543.193 874.475,542.754 875.159,542.444 C874.167,542.173 872.971,541.952 872.529,541.622 C872.187,541.366 872.551,540.614 872.885,540.228 C872.885,540.228 885.921,541.054 885.921,541.054 Z ";
const OLD_INK='rgb(49,33,30)',INK='rgb(69,54,50)';
const installed=new WeakMap();
export function installBrowColorRepair(svg){
 if(installed.has(svg))return installed.get(svg);
 const children=[...(svg.querySelector('#mg4-original')?.children||[])];
 const brow=children[2436],tip=children[2500];
 if(brow?.getAttribute('d')!==BODY||brow.getAttribute('fill')!==OLD_INK||
    tip?.getAttribute('d')!==TIP||tip.getAttribute('fill')!==INK)
  throw Error('Brow color repair: source body or tip changed');
 const copies=[...svg.querySelectorAll('path')].filter(n=>n.getAttribute('d')===BODY);
 const visible=copies.filter(n=>n.getAttribute('fill')===OLD_INK);
 if(copies.length!==4||visible.length!==2||!visible.includes(brow)||
    copies.filter(n=>n.getAttribute('fill')==='black').length!==2||
    copies.some(n=>n!==brow&&n.getAttribute('data-source-path')!=='2445')||
    visible.some(n=>n.hasAttribute('stroke')&&n.getAttribute('stroke')!==OLD_INK&&n.getAttribute('stroke')!=='none'))
  throw Error('Brow color repair: unexpected ink or protection copies');
 const saved=visible.map(node=>({node,stroke:node.getAttribute('stroke')}));
 for(const {node,stroke}of saved){node.setAttribute('fill',INK);if(stroke===OLD_INK)node.setAttribute('stroke',INK);node.setAttribute('data-brow-color-repair','');}
 let disposed=false;
 const api={count:saved.length,dispose(){
  if(disposed)return;
  for(const {node,stroke}of saved){node.setAttribute('fill',OLD_INK);if(stroke===null)node.removeAttribute('stroke');else node.setAttribute('stroke',stroke);node.removeAttribute('data-brow-color-repair');}
  installed.delete(svg);disposed=true;
 }};
 installed.set(svg,api);return api;
}
