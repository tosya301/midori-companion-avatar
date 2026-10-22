/** Interior mattes for independently traced cap/hair fills. No source edits.
 * Install BEFORE installPitchWarper; paths remain outside mg4-original so source
 * child indices and controller-held references are unchanged. The pitch warper
 * sees them as normal static head paths; the common root supplies roll.
 */
export const UNDERPAINT_REGIONS=[
 // Rear hair was traced against the collar, leaving no hidden overlap. These
 // interior extensions stay behind the neck/collar as the head turns.
 {id:'rear-hair-collar-left',fill:'#655d5b',d:'M846 815 L920 815 L920 942 L850 942 Z'},
 {id:'rear-hair-collar-right',fill:'#675d5a',d:'M1005 815 L1060 815 L1060 941 L1005 941 Z'},
 {id:'right-hair',fill:'#685951',d:'M1192 665 C1195 707 1185 755 1173 797 C1167 820 1173 841 1190 852 L1224 851 C1237 817 1241 779 1245 743 L1247 687 L1222 671 Z'},
 {id:'cap-main',fill:'#73564d',d:'M696 268 C677 246 691 202 718 175 C752 139 828 115 910 102 C958 94 1009 98 1044 111 L1082 214 C1031 224 972 226 914 229 C845 226 787 240 740 263 L710 280 Z'},
 {id:'cap-right',fill:'#795b51',d:'M1069 122 C1119 151 1170 220 1207 290 C1242 346 1269 398 1280 440 L1258 433 C1229 396 1204 367 1159 333 C1122 300 1081 269 1048 252 L1097 229 Z'},
 {id:'left-hair',fill:'#877970',d:'M741 292 C715 332 687 395 668 471 C648 548 637 631 639 711 C639 764 648 802 669 828 L710 830 C714 760 728 667 741 581 C751 496 761 423 778 354 L799 266 Z'},
];
export function installLocalUnderpaint(svg){
 const root=svg.querySelector('#mg4-rotation');if(!root)throw Error('Underpaint: missing head root');
 const make=(tag,attrs)=>{const n=svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg',tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);return n;};
 const group=make('g',{'data-local-underpaint':'','opacity':'0','aria-hidden':'true','pointer-events':'none'});
 for(const row of UNDERPAINT_REGIONS)group.append(make('path',{'data-underpaint-region':row.id,d:row.d,fill:row.fill}));
 root.prepend(group);let opacity=0;
 return {group,regions:UNDERPAINT_REGIONS,setRoll(degrees){const t=Math.max(0,Math.min(1,Math.abs(degrees)/.45));opacity=t*t*(3-2*t);group.setAttribute('opacity',String(Math.round(opacity*10000)/10000));return opacity;},setOpacity(value){const next=Math.max(0,Math.min(1,Number(value)||0));if(next!==opacity){opacity=next;group.setAttribute('opacity',String(opacity));}},get opacity(){return opacity;},dispose(){group.remove()}};
}
