// A closed, almost level mouth form made from the approved rest lip contours.
// Mouth form is independent of speech opening: this pose is never an energy pose.
const NUMBER = /[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g;
const TOKEN = /[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g;
const cubic = (a,b,c,d,t) => {const u=1-t;return u*u*u*a+3*u*u*t*b+3*u*t*t*c+t*t*t*d;};
const rounded = x => String(+x.toFixed(7));
function segments(path) {
  const tokens=path.match(TOKEN),out=[];let index=0,point;
  if(tokens?.[index++]!=='M')throw new Error('Thoughtful mouth requires absolute M/C/Z paths');
  point=tokens.slice(index,index+2).map(Number);index+=2;
  while(index<tokens.length){
    const command=tokens[index++];if(command==='Z')break;
    if(command!=='C')throw new Error('Thoughtful mouth requires absolute cubic contours');
    const next=tokens.slice(index,index+6).map(Number);index+=6;
    if(next.length!==6||!next.every(Number.isFinite))throw new Error('Invalid thoughtful mouth source');
    out.push([...point,...next]);point=next.slice(4);
  }
  return out;
}
function yAt(curves,x) {
  if(x<=curves[0][0])return curves[0][1];
  if(x>=curves.at(-1)[6])return curves.at(-1)[7];
  const c=curves.find(c=>x<=c[6]);let lo=0,hi=1;
  for(let i=0;i<28;i++){const t=(lo+hi)/2;if(cubic(c[0],c[2],c[4],c[6],t)<x)lo=t;else hi=t;}
  return cubic(c[1],c[3],c[5],c[7],(lo+hi)/2);
}
function reshape(path,map) {
  const rows=segments(path),first=map(rows[0][0],rows[0][1]);
  let result=`M${rounded(first[0])} ${rounded(first[1])}`;
  for(const row of rows){
    const point=t=>map(cubic(row[0],row[2],row[4],row[6],t),cubic(row[1],row[3],row[5],row[7],t));
    const p0=point(0),p1=point(1/3),p2=point(2/3),p3=point(1);
    // Refit the same cubic to the warped contour at t=0,1/3,2/3,1.
    // Mapping only existing handles would leave much of the old smile arc.
    const controls=[0,1].map(axis=>{
      const a=27*p1[axis]-8*p0[axis]-p3[axis],b=27*p2[axis]-p0[axis]-8*p3[axis];
      return [(2*a-b)/18,(2*b-a)/18];
    });
    result+=` C${[controls[0][0],controls[1][0],controls[0][1],controls[1][1],...p3].map(rounded).join(' ')}`;
  }
  return result+' Z';
}

function split(c,t) {
  const lerp=(a,b)=>a.map((v,i)=>v+(b[i]-v)*t);
  const [a,b,c1,d]=[c.slice(0,2),c.slice(2,4),c.slice(4,6),c.slice(6,8)];
  const ab=lerp(a,b),bc=lerp(b,c1),cd=lerp(c1,d),abc=lerp(ab,bc),bcd=lerp(bc,cd),p=lerp(abc,bcd);
  return [[...a,...ab,...abc,...p],[...p,...bcd,...cd,...d]];
}
function trimX(c,x0,x1) {
  const at=x=>{let lo=0,hi=1;for(let i=0;i<40;i++){const t=(lo+hi)/2,value=cubic(c[0],c[2],c[4],c[6],t);if((value<x)===(c[6]>c[0]))lo=t;else hi=t;}return (lo+hi)/2;};
  const t0=at(x0),t1=at(x1);return split(split(c,t1)[0],t0/t1)[1];
}

// Keep the hand-painted upper and lower edges EXACTLY through the central
// span. Only replace the small corner loops; do not taper the whole stroke.
function cleanCorners(d) {
  const rows=segments(d);
  if(rows.length!==10)throw Error('Thoughtful cavity topology changed');
  const lower=trimX(rows[0],986.5,927),upperLeft=trimX(rows[5],927,rows[5][6]),upperRight=trimX(rows[6],rows[6][0],986.5);
  const curves=[lower.slice(2),
    [926.2,782.81,925.2,782.70,924.4,782.45],
    [923.8,782.29,923.1,782.15,922.8,781.95],
    [922.95,781.76,923.5,781.54,924.1,781.32],
    [925.0,780.98,926.0,780.7101,...upperLeft.slice(0,2)],
    upperLeft.slice(2),upperRight.slice(2),
    [987.4,780.9316,988.25,781.2,989.0,781.52],
    [989.6,781.73,990.1,781.96,990.3,782.05],
    [990.06,782.49,988.4,782.69,...lower.slice(0,2)]];
  return 'M'+lower.slice(0,2).map(rounded).join(' ')+curves.map(c=>' C'+c.map(rounded).join(' ')).join('')+' Z';
}

/** Return a nonmutating runtime extension; original asset poses remain exact. */
export function withThoughtfulMouth(data) {
  if(data.poses?.thoughtful)return data;
  const rest=data.poses?.rest;
  if(!rest?.upper_lip||!rest?.cavity)throw new Error('Thoughtful mouth needs the approved rest contour');
  const upper=segments(rest.upper_lip.d).slice(0,2);
  const lowerReverse=segments(rest.cavity.d)[0];
  const lower=[[lowerReverse[6],lowerReverse[7],lowerReverse[4],lowerReverse[5],lowerReverse[2],lowerReverse[3],lowerReverse[0],lowerReverse[1]]];
  const left=upper[0][0],right=upper.at(-1)[6],center=(left+right)/2,half=(right-left)/2;
  const warp=(x,y)=>{
    const sourceCenter=(yAt(upper,x)+yAt(lower,x))/2;
    const u=Math.max(-1.1,Math.min(1.1,(x-center)/half));
    const targetCenter=781.2+.7*u*u;
    return [center+(x-center)*.96,targetCenter+(y-sourceCenter)*.92];
  };
  const thoughtful=Object.fromEntries(data.layers.map(({key})=>{
    const source=rest[key];
    if(!source)throw new Error('Missing thoughtful mouth layer: '+key);
    const d=reshape(source.d,warp);
    if(d.match(NUMBER).length!==source.d.match(NUMBER).length)throw new Error('Thoughtful mouth topology changed');
    return [key,{...source,d}];
  }));
  const lip=cleanCorners(thoughtful.cavity.d);
  for(const key of ['cavity','inner_depth','expression_depth'])thoughtful[key].d=lip;
  // Keep the original dark paint and opacity, but bring its projecting nib
  // into the joined corner instead of leaving a separate dot outside it.
  thoughtful.left_corner.d=reshape(thoughtful.left_corner.d,(x,y)=>[924.6+(x-919.38)*.2,781.5+(y-780.2)*.25]);
  return {...data,
    poses:{...data.poses,thoughtful},
    pose_names:[...(data.pose_names??Object.keys(data.poses)),'thoughtful'],
    pose_levels:{...data.pose_levels,thoughtful:0},
  };
}
