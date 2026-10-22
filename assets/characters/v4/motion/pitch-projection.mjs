// A small 2.5D head rotation. Coordinates at amount=0 are exactly the source.
// Positive amount bows toward the viewer; negative raises the chin.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=v=>{v=clamp(v);return v*v*(3-2*v)};
export const PITCH_DEGREES=3;
function surfaceProject(x,y,amount){
 if(amount===0)return [x,y];
 const cx=958,cy=650,focal=2400,angle=amount*PITCH_DEGREES*Math.PI/180;
 const radial=Math.exp(-Math.pow((x-cx)/260,4));
 const face=smooth((y-390)/140)*(1-smooth((y-790)/130));
 const crown=54*Math.exp(-Math.pow((y-400)/340,2));
 // One continuous depth surface keeps adjacent original-art fills joined.
 const cheeks=80*face*radial;
 const nose=18*Math.exp(-Math.pow((x-cx)/78,2)-Math.pow((y-716)/100,2));
 const chin=36*Math.exp(-Math.pow((y-840)/66,2))*radial;
 const depth=28+crown+cheeks+nose+chin;
 const x3=(x-cx)*(focal-depth)/focal,y3=(y-cy)*(focal-depth)/focal;
 const sy=y3*Math.cos(angle)+depth*Math.sin(angle),sz=depth*Math.cos(angle)-y3*Math.sin(angle);
 const scale=focal/(focal-sz);
 // Let the shallow projection supply the foreshortening. Extra jaw tuck,
 // widening and absolute-value chin lift distort the approved face silhouette
 // and introduce a direction change around neutral, so no corrective offset.
 return [cx+x3*scale,cy+sy*scale];
}

// Keep the crown/cap on one local plane so the traced paint shapes stay
// coherent; blend smoothly into the curved face surface below the hairline.
const crownCache=new Map();
export function projectPitch(x,y,amount){
 if(amount===0)return [x,y];
 const warped=surfaceProject(x,y,amount),blend=smooth((y-330)/130);
 if(blend===1)return warped;
 let a=crownCache.get(amount);
 if(!a){const cx=958,cy=280,p=surfaceProject(cx,cy,amount),r=surfaceProject(cx+1,cy,amount),l=surfaceProject(cx-1,cy,amount),b=surfaceProject(cx,cy+1,amount),t=surfaceProject(cx,cy-1,amount);a={p,xx:(r[0]-l[0])/2,xy:(b[0]-t[0])/2,yx:(r[1]-l[1])/2,yy:(b[1]-t[1])/2};crownCache.set(amount,a)}
 const ax=a.p[0]+a.xx*(x-958)+a.xy*(y-280),ay=a.p[1]+a.yx*(x-958)+a.yy*(y-280);
 return [ax+(warped[0]-ax)*blend,ay+(warped[1]-ay)*blend];
}
