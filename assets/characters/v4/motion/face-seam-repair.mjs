// Back interior face and fixed eye-socket joins that can expose the desktop through
// independently antialiased fills. The two cheek paths are exact shared source
// cubics with a short outer-end overlap and smooth backing around tiny
// outer cheek cusps, not outlines drawn over the art.
// A smooth oval behind the nose avoids the source island's tiny cusp.
// All backing stays inside existing face paint. Install before accents/pitch.
const SOURCE_NOSE = 'M955.99,721.747 C955.967,722.07 955.574,722.163 955.423,721.796 C955.423,721.796 939.166,711.945 939.166,711.945 C939.166,711.945 937.014,706.078 937.014,706.078 C937.668,696.955 943.094,690.255 948.676,683.696 C950.998,680.969 953.141,679.272 956.552,679.191 C959.973,679.111 963.305,680.384 965.259,683.863 C965.259,683.863 973.801,699.068 973.801,699.068 C974.973,701.153 975.876,703.149 975.313,704.62 C974.469,706.826 973.636,708.332 971.822,709.821 C971.822,709.821 958.03,721.141 958.03,721.141 C957.114,720.332 956.071,720.644 955.99,721.747 Z ';
const REGIONS = [
  {
    "id": "left-socket-full",
    "fill": "none",
    "d": "M777.8 598.8 C797 591 820 586.5 841 585.5 C862 585.8 888 596.2 902.8 605.5 L911 621.5 C898 632 893 648 881 659 C869 671 855 675 841 674 C819 674 801 662 792 646 L778 634 Z"
  },
  {
    "id": "right-socket-full",
    "fill": "none",
    "d": "M998.3 608.3 C1019 597 1043 588.3 1074 584.7 C1094 586.3 1110 594.5 1126.2 598.5 L1127.5 628 C1120 649 1102 668 1076 674 C1049 679 1025 666 1010 642 Z"
  },
  {
    "id": "left-cheek-shared-lower",
    "fill": "none",
    "d": "M829.55 726.2 C829.6 725.1 829.69 724.1 829.756 723.09 C829.845 721.803 830.791 721.877 831.475 721.749 C832.979 721.467 833.829 721.964 834.706 723.02 C834.706 723.02 856.017 716.961 856.017 716.961 C866.746 715.96 873.771 710.82 880.997 701.969 C884.509 697.666 888.137 693.897 889.121 688.393 C887.137 687.153 887.832 685.33 887.107 684.281"
  },
  {
    "id": "right-cheek-shared-lower",
    "fill": "none",
    "d": "M1029.97 685.623 C1027.82 694.33 1030.57 703.688 1038.73 708.449 C1038.73 708.449 1044.32 713.525 1044.32 713.525 C1055.45 719.521 1067.23 720.953 1080.14 721.057 C1085.5 721.1 1090.5 724.3 1096.36 724.16"
  },
  {
    "id": "nose-highlight-interior",
    "fill": "#fbefef",
    "d": "M981 701 C981 716.464 969.807 729 956 729 C942.193 729 931 716.464 931 701 C931 685.536 942.193 673 956 673 C969.807 673 981 685.536 981 701 Z"
  }
];

export function installFaceSeamRepair(svg) {
  const original=svg.querySelector('#mg4-original'),root=svg.querySelector('#mg4-rotation');
  const children=[...(original?.children||[])],skin=svg.querySelector('#mg4-mouth-1059');
  if(!root||skin?.getAttribute('fill')!=='rgb(251,239,239)'||
    children[1925]?.getAttribute('fill')!=='url(#mg4-refined-left-outer)'||
    children[1926]?.getAttribute('fill')!=='url(#mg4-refined-right-outer)'||
    children[1928]?.getAttribute('d')!==SOURCE_NOSE)throw Error('Face seam repair: source face paint changed');
  const make=(tag,attrs)=>{const n=svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg',tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);return n;};
  const group=make('g',{'data-face-seam-repair':'','pointer-events':'none','aria-hidden':'true'});
  for(const row of REGIONS)group.append(make('path',{'data-face-seam-region':row.id,d:row.d,fill:row.fill,
    stroke:row.id==='nose-highlight-interior'?'none':skin.getAttribute('fill'),'stroke-width':'12','stroke-linecap':'round','stroke-linejoin':'round'}));
  // Reuse live foreground paint beneath the socket joins. Skin alone would
  // make pale hair seams; these references keep its current colors and hidden
  // foreground copies without exposing unclipped original eye artwork.
  const foreground=svg.querySelector('#rfs-foreground'),defs=svg.querySelector('defs');
  if(!foreground||!defs||svg.querySelector('#mg4-socket-live-paint'))throw Error('Face seam repair: foreground unavailable');
  const paint=make('g',{id:'mg4-socket-live-paint'});
  paint.append(...foreground.children);foreground.append(paint);
  const mask=make('mask',{id:'mg4-socket-backing-mask',maskUnits:'userSpaceOnUse',maskContentUnits:'userSpaceOnUse',x:700,y:500,width:500,height:230,style:'mask-type:luminance'});
  for(const row of REGIONS.filter(r=>r.id.includes('socket')))mask.append(make('path',{d:row.d,fill:'none',stroke:'white','stroke-width':'12','stroke-linejoin':'round','data-face-seam-region':'socket-paint-mask'}));
  defs.append(mask);
  const painted=make('g',{'mask':'url(#mg4-socket-backing-mask)'});
  painted.append(make('use',{href:'#mg4-socket-live-paint'}));group.append(painted);
  root.prepend(group);
  return {group,dispose(){group.remove();mask.remove();paint.before(...paint.children);paint.remove();}};
}
