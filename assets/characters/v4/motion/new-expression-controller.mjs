import {withThoughtfulMouth} from './thoughtful-mouth.mjs?v=expressions-r15-7';
import {installRightCreaseFade} from './right-crease-fade.mjs?v=expressions-r15-7';
// Unified expression controller. The host owns every animation clock.
const SVG_NS = 'http://www.w3.org/2000/svg';
const NUMBERS = /[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g;
const TOKENS = /[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g;
const clamp = x => Math.max(0, Math.min(1, x));
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a + (b - a) * t;
const cubic = (a, b, c, d, t) => {
  const u = 1 - t;
  return u*u*u*a + 3*u*u*t*b + 3*u*t*t*c + t*t*t*d;
};

// These apertures are absolute M/C contours. Their first monotonically
// rightward chain is the moving upper lid; the returning chain is the lower lid.
function upperLid(d) {
  const tokens = d.match(TOKENS);
  if (tokens?.[0] !== 'M') throw new Error('Expected an absolute aperture M command');
  let point = [Number(tokens[1]), Number(tokens[2])], index = 3;
  const segments = [];
  while (index < tokens.length && tokens[index] === 'C') {
    const p = tokens.slice(index + 1, index + 7).map(Number);
    if (p.length !== 6 || !p.every(Number.isFinite)) throw new Error('Invalid aperture curve');
    if (p[4] <= point[0]) break;
    segments.push([point[0], point[1], ...p]);
    point = [p[4], p[5]];
    index += 7;
  }
  if (segments.length < 2) throw new Error('Cannot locate the aperture upper lid');
  return segments;
}

function lidY(segments, x) {
  if (x <= segments[0][0]) return segments[0][1];
  const last = segments[segments.length - 1];
  if (x >= last[6]) return last[7];
  const s = segments.find(s => x <= s[6]);
  let low = 0, high = 1;
  for (let i = 0; i < 19; i++) {
    const t = (low + high) / 2;
    if (cubic(s[0], s[2], s[4], s[6], t) < x) low = t;
    else high = t;
  }
  return cubic(s[1], s[3], s[5], s[7], (low + high) / 2);
}

function prepareShape(element, closedLid) {
  if (element.localName !== 'path') throw new Error('The reference lash group must contain paths');
  const d = element.getAttribute('d');
  if (!d || (d.match(/[a-df-z]/ig) ?? []).some(command => !'MCLZ'.includes(command))) {
    throw new Error('Reference lash paths must use absolute M/C/L/Z commands');
  }
  const values = d.match(NUMBERS).map(Number);
  if (values.length % 2) throw new Error('Unpaired coordinates in a reference lash path');
  const anchorY = values.filter((_, i) => i % 2 === 0).map(x => lidY(closedLid, x));
  const rigidAnchor = element.getAttribute('data-rigid-lash-anchor')?.split(/\s+/).map(Number);
  if (rigidAnchor && (rigidAnchor.length !== 2 || !rigidAnchor.every(Number.isFinite))) {
    throw new Error('Invalid rigid lash anchor');
  }
  return { element, d, values, anchorY, rigidAnchor };
}

function translatedPath(d, dy) {
  let index = 0;
  return d.replace(NUMBERS, value => String(+(Number(value) + (index++ % 2 ? dy : 0)).toFixed(5)));
}

function nativePath(row, {open, smile}) {
  let index = 0;
  return row.open.replace(NUMBERS, () => {
    const i = index++;
    return String(+(row.geometry[0][i] * open + (1 - open) * mix(row.geometry[1][i], row.geometry[2][i], smile)).toFixed(4));
  });
}

/**
 * Install the approved closed-smile eyelashes on an existing E9 ExpressionRig.
 * `closedSourceSvg` supplies upper lashes and precise closed-eye cleanup data.
 * Eyebrows, hair and the reconstructed spectacle rim stay on their E9 paths.
 *
 * rig.applyEyes remains the single state input, so both normal animation and
 * a paused timeline scrub work. This adapter starts no requestAnimationFrame.
 * To drive a deterministic comparison, stop the rig's scheduling separately.
 * Call uninstall() before rig.dispose() to restore the original structure.
 */
function installContinuousReferenceWink(svg, rig, closedSourceSvg) {
  if (!svg || !rig?.applyEyes || !closedSourceSvg) {
    throw new Error('installReferenceWink needs the live SVG, E9 rig and closed reference SVG');
  }
  const document = svg.ownerDocument;
  const originalApply = rig.applyEyes;
  const hadOwnApply = Object.hasOwn(rig, 'applyEyes');
  const sides = [];
  const foldMetadata = closedSourceSvg.querySelector('#mg4-upper-fold-cleanup-data');
  const fold = foldMetadata ? JSON.parse(foldMetadata.textContent) : null;
  if (fold) {
    const paths = [...svg.querySelectorAll('path')];
    fold.rows = [{open: fold.open, closed: fold.closed, count: fold.count}, ...(fold.morphs ?? [])];
    for (const row of fold.rows) {
      row.elements = paths.filter(path => path.getAttribute('d') === row.open);
      row.from = row.open.match(NUMBERS).map(Number);
      row.to = row.closed.match(NUMBERS).map(Number);
      if (row.elements.length !== row.count || row.from.length !== row.to.length) {
        throw new Error('Eye cleanup source/protection copies must stay synchronized');
      }
    }
    for (const row of fold.fades ?? []) {
      row.elements = paths.filter(path => path.getAttribute('d') === row.d
          && (!row.parentClip || path.parentElement.getAttribute('clip-path') === row.parentClip))
        .map(element => ({element, opacity: element.getAttribute('opacity')}));
      if (row.elements.length !== row.count) throw new Error('Missing eyelash cap cleanup copies');
    }
  }
  // Validate all inputs before moving any live elements.
  for (const side of ['left', 'right']) {
    const upper = svg.querySelector(`#mg4-lashes-${side}`);
    const lower = svg.querySelector(`#mg4-lower-lashes-${side}`);
    const source = closedSourceSvg.querySelector(`#mg4-lashes-${side}`);
    const sourceLower = closedSourceSvg.querySelector(`#mg4-lower-lashes-${side}`);
    const aperture = rig.rows[side].find(row => row.id === `mg4-aperture-${side}`);
    if (!upper || !lower || !source || !aperture || sourceLower?.children.length) {
      throw new Error(`Missing or incompatible ${side} E9/reference lash groups`);
    }
    if (svg.querySelector(`[data-reference-wink-side="${side}"]`)) {
      throw new Error(`Reference wink already installed on ${side}`);
    }
    const closedLid = upperLid(aperture.smile);
    const reference = document.createElementNS(SVG_NS, 'g');
    reference.setAttribute('data-reference-wink-side', side);
    reference.setAttribute('data-reference-wink-role', 'new-upper');
    reference.setAttribute('opacity', '0');
    for (const child of source.children) reference.append(document.importNode(child, true));
    const shapes = [...reference.children].map(element => prepareShape(element, closedLid));
    for (const shape of shapes.filter(shape => shape.rigidAnchor)) {
      shape.native = rig.rows[side].find(row => row.id === shape.element.getAttribute('data-native-lash-source'));
      if (!shape.native) throw new Error('Missing native source for rigid lash');
    }
    sides.push({ side, upper, lower, aperture, closedLid, reference, shapes });
  }

  for (const row of sides) {
    row.originalUpper = [...row.upper.childNodes];
    row.originalLower = [...row.lower.childNodes];
    row.nativeUpper = document.createElementNS(SVG_NS, 'g');
    row.nativeLower = document.createElementNS(SVG_NS, 'g');
    row.nativeUpper.setAttribute('data-reference-wink-role', 'native-upper');
    row.nativeLower.setAttribute('data-reference-wink-role', 'native-lower');
    row.originalUpper.forEach(node => row.nativeUpper.append(node));
    row.originalLower.forEach(node => row.nativeLower.append(node));
    row.upper.append(row.nativeUpper, row.reference);
    row.lower.append(row.nativeLower);
  }

  const setChanged=(node,name,value)=>{if(node.getAttribute(name)!==value)node.setAttribute(name,value);};
  let installed = true;
  function apply(eyes) {
    if (!installed) return;
    for (const row of sides) {
      const open = clamp(eyes[row.side].open);
      const smile = clamp(eyes[row.side].smile);
      // Keep the initial half of closing fully native. Then grow the new detail
      // smoothly while both contours move with the same lid, reaching its exact
      // approved closed geometry at open=0. The open opposite eye is unchanged.
      const blend = smooth(((1 - open) - 0.45) / 0.50) * smile;
      // The skin mask also references this group. A complementary alpha
      // crossfade would make the shared lash core translucent and let skin
      // paint wash it grey. Bring the moving replacement to full opacity
      // before fading its native underlay, so the common core stays opaque.
      setChanged(row.nativeUpper,'opacity', String(1 - smooth(2 * blend - 1)));
      setChanged(row.nativeLower,'opacity', String(1 - blend));
      setChanged(row.reference,'opacity', String(smooth(2 * blend)));
      const apertureD=row.aperture.element.getAttribute('d');
      // One bounded result per eye. The current canonical aperture is part of
      // the key because expression accents may alter it at unchanged weights.
      if(row.cachedOpen===open&&row.cachedSmile===smile&&row.cachedAperture===apertureD){
        for(const [node,d] of row.cachedPaths)setChanged(node,'d',d);
        continue;
      }
      row.cachedOpen=open;row.cachedSmile=smile;row.cachedAperture=apertureD;row.cachedPaths=[];
      const setPath=(node,d)=>{row.cachedPaths.push([node,d]);setChanged(node,'d',d);};
      const currentLid = upperLid(apertureD);
      for (const shape of row.shapes) {
        if (shape.rigidAnchor) {
          const [x, y] = shape.rigidAnchor;
          const native = shape.native;
          // Preserve the OPEN tip's angle, length and thickness. Both copies
          // share one moving anchor, so fading the old layer adds no second tip.
          const nativeY = native.geometry[0][1] * open
            + (1 - open) * mix(native.geometry[1][1], native.geometry[2][1], smile);
          const closedY = lidY(row.closedLid, x);
          const referenceY = lidY(currentLid, x) + (y - closedY) * (1 + 0.45 * open);
          const targetY = mix(nativeY, referenceY, blend);
          // Continuous geometry replaces the old smile > 0 branch. Both copies
          // use ONE contour at every mixed weight, so neither a branch jump nor
          // a doubled inner tip can occur when waking from a half-closed eye.
          // At smile=0 this is exactly E9 neutral; at smile=1 it is the approved
          // rigid OPEN shape translated to the current lid anchor.
          const ordinary = nativePath(native, {open, smile});
          const rigid = translatedPath(native.open, targetY - native.geometry[0][1]);
          const rigidValues = rigid.match(NUMBERS).map(Number);
          let coordinate = 0;
          const continuous = ordinary.replace(NUMBERS, value => {
            const result = mix(Number(value), rigidValues[coordinate++], smooth(smile));
            return String(+result.toFixed(5));
          });
          setPath(native.element, continuous);
          setPath(shape.element, open === 0 && smile === 1 ? shape.d : continuous);
          continue;
        }
        if (blend === 0) {
          // A hidden reference must not keep geometry from a previous reaction.
          // Restore its source contour so neutral is independent of history.
          setPath(shape.element,shape.d);
          continue;
        }
        if (open === 0 && smile === 1) {
          setPath(shape.element, shape.d);
          continue;
        }
        // Warp every path control point, highlight and tuft by the local lid
        // displacement. The new contour never sits at its final closed Y while
        // the native contour is still moving. Slightly fuller partial-open
        // thickness follows the source's open-to-closed lash compression.
        let index = 0;
        const d = shape.d.replace(NUMBERS, () => {
          const i = index++;
          if (i % 2 === 0) return String(shape.values[i]);
          const x = shape.values[i - 1], anchor = shape.anchorY[(i - 1) / 2];
          const y = lidY(currentLid, x) + (shape.values[i] - anchor) * (1 + 0.45 * open);
          return String(+y.toFixed(4));
        });
        setPath(shape.element, d);
      }
    }
    if (fold) {
      const blend = smooth(1 - clamp(eyes.right.open)) * clamp(eyes.right.smile);
      for (const row of fold.rows) {
        let index = 0;
        const d = row.cachedBlend===blend ? row.cachedD : blend === 0 ? row.open : blend === 1 ? row.closed
          : row.open.replace(NUMBERS, () => {
            const i = index++;
            return String(+mix(row.from[i], row.to[i], blend).toFixed(5));
          });
        // The obsolete eye fragments share source paths with the frame.
        // Keep their rendered and protection copies on the same exact contour.
        row.cachedBlend=blend;row.cachedD=d;
        for (const element of row.elements) setChanged(element,'d', d);
      }
      for (const row of fold.fades ?? []) for (const {element, opacity} of row.elements) {
        if (blend === 0 && opacity === null) {if(element.hasAttribute('opacity'))element.removeAttribute('opacity');}
        else setChanged(element,'opacity', blend === 0 ? opacity : String((opacity === null ? 1 : Number(opacity)) * (1 - blend)));
      }
    }
  }

  rig.applyEyes = function(eyes) {
    originalApply.call(this, eyes);
    apply(eyes);
  };
  apply(rig.lastEyes);

  return {
    apply,
    uninstall() {
      if (!installed) return;
      installed = false;
      if (hadOwnApply) rig.applyEyes = originalApply;
      else delete rig.applyEyes;
      if (fold) {
        for (const row of fold.rows) for (const element of row.elements) element.setAttribute('d', row.open);
        for (const row of fold.fades ?? []) for (const {element, opacity} of row.elements) {
          if (opacity === null) element.removeAttribute('opacity');
          else element.setAttribute('opacity', opacity);
        }
      }
      for (const row of sides) {
        for (const shape of row.shapes.filter(shape => shape.native)) {
          shape.native.element.setAttribute('d', nativePath(shape.native, rig.lastEyes[row.side]));
        }
        row.upper.replaceChildren(...row.originalUpper);
        row.lower.replaceChildren(...row.originalLower);
      }
    },
  };
}

export const sleepySegments = [
  {group:1,from:.70,to:.45,duration:1600,hold:false},
  {group:1,from:.45,to:.60,duration:1200,hold:false},
  {group:1,from:.60,to:.60,duration:2000,hold:true},
  {group:2,from:.60,to:.30,duration:1600,hold:false},
  {group:2,from:.30,to:.45,duration:1200,hold:false},
  {group:2,from:.45,to:.45,duration:2000,hold:true},
  {group:3,from:.45,to:0,duration:1600,hold:false},
  {group:3,from:0,to:.70,duration:1200,hold:false},
  {group:3,from:.70,to:.70,duration:2000,hold:true},
];
export const sleepyCycleMs = 14400;
export function sampleSleepyCycle(time) {
  const position = ((time % sleepyCycleMs) + sleepyCycleMs) % sleepyCycleMs;
  let start = 0;
  for (let index = 0; index < sleepySegments.length; index++) {
    const segment = sleepySegments[index], end = start + segment.duration;
    if (position < end) {
      const phase = (position - start) / segment.duration;
      return {...segment,index,position,phase,remaining:end-position,open:mix(segment.from,segment.to,smooth(phase))};
    }
    start = end;
  }
}
const both = (open = 1, smile = 0) => ({left:{open,smile},right:{open,smile}});
const copyEyes = eyes => Object.fromEntries(['left','right'].map(side=>[side,{...eyes[side]}]));
const blendEyes = (a,b,p) => Object.fromEntries(['left','right'].map(side=>[side,{
  open:mix(a[side].open,b[side].open,p), smile:mix(a[side].smile,b[side].smile,p),
}]));
const mouthFor = name => ({neutral:'rest',softSmile:'softSmile',thoughtful:'thoughtful',surprise:'surprise',smile:'smileReference',wink:'closedSmile',sleepy:'sleepySmall'})[name];
const persistentExpressions=['neutral','softSmile','thoughtful','smile','wink','sleepy'];
const accentsFor=name=>({softSmile:Number(name==='softSmile'),thoughtful:Number(name==='thoughtful'),surprise:Number(name==='surprise')});
const mixAccents=(from,to,p)=>Object.fromEntries(Object.keys(to).map(key=>[key,mix(from[key],to[key],p)]));
const sample = (phase,times,values) => {
  phase = clamp(phase);
  const index = times.findIndex(t=>phase<=t);
  if (index<=0) return values[0];
  return mix(values[index-1],values[index],smooth((phase-times[index-1])/(times[index]-times[index-1])));
};

/**
 * Install into ONE original E9 talking SVG. Pass constructors imported from the
 * matching companion-mouth.mjs and companion-expressions.mjs; no path layout is
 * assumed. closedSourceSvg is a parsed closed-reference.svg document element.
 *
 * This object owns eyes and expression mouth poses only. The host owns one RAF,
 * SVG/body time, pointer events, and AudioLipSync. Call update(elapsedMs) using
 * the host's pausable accumulated clock. No animation/RAF is created by this
 * controller, including during transitions or expression mouth restoration.
 */
export function installNewExpressionController({
  svg, mouthData, expressionData, closedSourceSvg, MouthRig, ExpressionRig,
  respectReducedMotion = true, autoBlink = true, time = 0,
}) {
  if (!svg || !closedSourceSvg || !MouthRig || !ExpressionRig) {
    throw new Error('A live E9 SVG, closed reference SVG and matching rig constructors are required');
  }
  if (svg.dataset.newExpressionController === 'true') throw new Error('Controller already installed');
  if (!Number.isFinite(time)) throw new Error('Initial time must be finite milliseconds');
  // Overrides are active during the base constructor, so even the first RAF is
  // never requested. Mouth transitions are also fully owned by the host clock.
  class ManualExpressionRig extends ExpressionRig {
    ensureFrame() {}
    applyMouth() {}
  }
  const mouth = new MouthRig(svg,withThoughtfulMouth(mouthData),{respectReducedMotion:false});
  const rig = new ManualExpressionRig(svg,mouth,expressionData,{respectReducedMotion:false});
  rig.media.removeEventListener('change',rig.onMotion);
  mouth.cancel();
  const inserted = [], savedAttributes = [];
  const remember = (node,name) => savedAttributes.push({node,name,value:node.getAttribute(name)});
  const append = (parent,node) => { parent.append(node); inserted.push(node); return node; };
  const document = svg.ownerDocument;
  const defs = svg.querySelector('defs');
  for (const node of closedSourceSvg.querySelector('defs').children) {
    if (!node.id || !svg.querySelector('#'+node.id)) append(defs,document.importNode(node,true));
  }
  const paint = {};
  for (const side of ['left','right']) {
    const shadow = svg.querySelector('#mg4-smile-lid-shadow-'+side);
    const lower = svg.querySelector('#mg4-lower-lashes-'+side);
    const sourceBoost = closedSourceSvg.querySelector('#mg4-lower-shadow-boost-'+side);
    if (!shadow || !lower || !sourceBoost) throw new Error('Missing latest '+side+' eye paint');
    const boost = append(shadow,document.importNode(sourceBoost,true));
    const boostOpacity = Number(boost.getAttribute('opacity') ?? 1);
    remember(lower,'opacity');
    paint[side] = {shadow,lower,boost,boostOpacity};
  }
  if (!svg.querySelector('#mg4-brow-hair-color-fix-left')) {
    const hair = document.createElementNS(SVG_NS,'path');
    hair.setAttribute('id','mg4-brow-hair-color-fix-left');
    hair.setAttribute('d','M840.94 544.939 C840.94 544.939 841.335 550.85 841.335 550.85 C841.335 550.85 839.976 550.999 839.976 550.999 C839.976 550.999 839.87 544.892 839.87 544.892 Z');
    hair.setAttribute('fill','rgb(144,126,119)');
    append(svg.querySelector('#mg4-original'),hair);
  }
  const adapter = installContinuousReferenceWink(svg,rig,closedSourceSvg);
  const rightCrease = installRightCreaseFade(svg,{closedSourceSvg});
  let accents=null;
  const corners = [...svg.querySelectorAll('[id^="mg4-corner-static-"]')];
  const sourceHide = svg.querySelector('#mg4-corner-source-hide');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const timing = expressionData.timing;
  let name = 'neutral', side = 'right', lastTime = time, started = time;
  let transition = null, accentTransition=null, mouthTransition = null, action = null, speaking = false;
  let lastAccents=accentsFor('neutral'),surpriseUntil=0;
  let lastEyes = both(), reduced = respectReducedMotion && media.matches, disposed = false;
  let targetMouth = 'rest', mouthOverride = null;
  const resolvedMouth = () => mouthOverride ?? mouthFor(name);
  svg.dataset.newExpressionController = 'true';

  function assertLive() { if (disposed) throw new Error('Expression controller was disposed'); }
  function validateTime(value) { if (!Number.isFinite(value)) throw new Error('Time must be finite milliseconds'); }
  function validateSide(value) { if (!['left','right'].includes(value)) throw new Error('Side must be left or right in viewer coordinates'); }
  function setMouthTarget(pose,duration,at) {
    targetMouth = pose;
    if (speaking) return;
    mouth.cancel();
    mouth.lastPose = pose;
    const blend=({softSmile:{rest:.28,closedSmile:.72},surprise:{round:.65,small:.35}})[pose];
    const weights = mouth.poseNames.map(value=>blend?(blend[value]??0):Number(value===pose));
    mouthTransition = duration>0 && !reduced ? {from:[...mouth.weights],to:weights,start:at,duration} : null;
    if (!mouthTransition) mouth.apply(weights);
  }
  function targetEyes(at) {
    if (name === 'smile') return both(0,1);
    if (name === 'sleepy') return both(reduced ? .70 : sampleSleepyCycle(Math.max(0,at-started)).open,0);
    if (name === 'wink') {
      if (reduced) return both();
      const elapsed = Math.max(0,at-started);
      const phase = Math.min(action ? elapsed : elapsed%2400,timing.wink_ms)/timing.wink_ms;
      const closure = sample(phase,timing.wink_times,timing.wink_closure);
      const result = both(); result[side] = {open:1-closure,smile:1}; return result;
    }
    if(name==='surprise')return both();
    let open=1;
    const phase = (((at-time)%10800)+10800)%10800/10800;
    if(!reduced&&autoBlink)open=1-sample(phase,[0,2100/10800,2190/10800,2225/10800,2380/10800,7000/10800,7090/10800,7125/10800,7280/10800,1],[0,0,1,1,0,0,1,1,0,0]);
    if(name==='softSmile')return both(open*.94,.22);
    if(name==='thoughtful')return {left:{open:open*.90,smile:0},right:{open:open*.95,smile:0}};
    return both(open);
  }
  function applyEyes(eyes) {
    assertLive();
    for (const s of ['left','right']) {
      if (!Number.isFinite(eyes?.[s]?.open) || !Number.isFinite(eyes?.[s]?.smile)) throw new Error('Each eye needs finite open and smile weights');
    }
    eyes = Object.fromEntries(['left','right'].map(s=>[s,{open:clamp(eyes[s].open),smile:clamp(eyes[s].smile)}]));
    rig.applyEyes(eyes);
    // Sleepy closure stays the neutral E9 shape. Blend its cleanup continuously
    // into smiling cleanup; new lower-shadow boost belongs only to smile/wink.
    for (const s of ['left','right']) {
      const {open,smile} = eyes[s], cleanup = smooth((.35-open)/.35)*(1-smile);
      const smileClose = (1-open)*smile;
      paint[s].shadow.setAttribute('opacity',String(smileClose+cleanup));
      paint[s].lower.setAttribute('opacity',String(1-cleanup));
      paint[s].boost.setAttribute('opacity',String(paint[s].boostOpacity*smile));
    }
    const right = eyes.right;
    const cornerCleanup = (1-right.open)*right.smile+smooth((.35-right.open)/.35)*(1-right.smile);
    for (const node of corners) node.setAttribute('opacity',String(1-cornerCleanup));
    sourceHide.setAttribute('opacity',String(cornerCleanup));
    rightCrease.apply(right);
    lastEyes = copyEyes(eyes);
    rig.lastEyes = copyEyes(eyes); rig.name = name; rig.speaking = speaking;
    rig.publish();
    svg.dataset.expression = name;
    return copyEyes(lastEyes);
  }
  function update(at = lastTime) {
    assertLive(); validateTime(at); lastTime = at;
    if (action && at >= started+action.duration) {
      const end = started+action.duration, returnTo = action.returnTo,kind=action.kind;
      const endEyes = both(); if(kind==='wink')endEyes[side].smile = 1;
      const endAccents=accentsFor(name);
      name = returnTo; started = end; action = null;
      transition = {from:endEyes,start:end,duration:kind==='surprise'?400:360};
      accentTransition={from:endAccents,start:end,duration:kind==='surprise'?400:360};
      setMouthTarget(resolvedMouth(),kind==='surprise'?400:280,end);
    }
    let eyes = targetEyes(at);
    if (transition) {
      const phase = (at-transition.start)/transition.duration;
      eyes = blendEyes(transition.from,eyes,smooth(phase));
      if (phase>=1) transition = null;
    }
    applyEyes(eyes);
    let detail=accentsFor(name);
    if(accentTransition){const phase=(at-accentTransition.start)/accentTransition.duration;detail=mixAccents(accentTransition.from,detail,smooth(phase));if(phase>=1)accentTransition=null;}
    lastAccents=detail;accents?.apply(detail);
    if (!speaking && mouthTransition) {
      const phase = (at-mouthTransition.start)/mouthTransition.duration;
      mouth.lastPose = targetMouth;
      mouth.apply(mouthTransition.from.map((value,index)=>mix(value,mouthTransition.to[index],smooth(phase))));
      if (phase>=1) mouthTransition = null;
    }
    return getState();
  }
  function setExpression(next,{side:nextSide=side,duration=420,time:at=lastTime}={}) {
    assertLive();
    if (![...persistentExpressions,'surprise'].includes(next)) throw new Error('Unknown expression: '+next);
    if (!Number.isFinite(duration) || duration<0) throw new Error('Invalid transition duration');
    validateSide(nextSide); update(at);
    const from = copyEyes(lastEyes);
    const fromAccents={...lastAccents};
    name = next; side = nextSide; action = null;surpriseUntil=0;
    duration = reduced ? 0 : duration;
    // The wink closes only after the entry blend finishes, preserving its full
    // 1320 ms action and avoiding a shortened blink when coming from sleepy.
    started = at + (name === 'wink' ? duration : 0);
    transition = duration>0 ? {from,start:at,duration} : null;
    accentTransition=duration>0?{from:fromAccents,start:at,duration}:null;
    setMouthTarget(resolvedMouth(),Math.min(duration,280),at);
    return update(at);
  }
  function playWink({side:nextSide='right',time:at=lastTime,returnTo,duration=240}={}) {
    const destination = returnTo ?? (action?.returnTo ?? (name === 'wink' ? 'neutral' : name));
    if (!persistentExpressions.includes(destination)||destination==='wink') throw new Error('Invalid wink return expression');
    // One-shot clicks retain the desktop's total 1320ms action deadline.
    // Blend the first 15% from the current eyes inside that interval.
    assertLive();validateTime(at);validateSide(nextSide);
    if (!Number.isFinite(duration) || duration<0) throw new Error('Invalid transition duration');
    update(at);const from=copyEyes(lastEyes);
    if (!reduced) {
      name='wink';side=nextSide;action={kind:'wink',duration:timing.wink_ms,returnTo:destination};started=at;surpriseUntil=0;
      transition=duration>0?{from,start:at,duration:Math.min(duration,timing.wink_ms*.15)}:null;
      accentTransition=duration>0?{from:{...lastAccents},start:at,duration:Math.min(duration,timing.wink_ms*.15)}:null;
      setMouthTarget('closedSmile',180,at);update(at);
    } else setExpression(destination,{time:at,duration:0});
    return getState();
  }
  function playSurprise({time:at=lastTime,returnTo}={}){
    assertLive();validateTime(at);
    const destination=returnTo??action?.returnTo??(persistentExpressions.includes(name)&&name!=='wink'?name:'neutral');
    if(!persistentExpressions.includes(destination)||destination==='wink')throw new Error('Invalid surprise return expression');
    if(reduced||at<surpriseUntil)return getState();
    setExpression('surprise',{time:at,duration:160});
    action={kind:'surprise',duration:500,returnTo:destination};surpriseUntil=at+900;
    return update(at);
  }
  function setSpeaking(active,{time:at=lastTime,duration=240}={}) {
    assertLive(); validateTime(at); update(at);
    speaking = Boolean(active); rig.speaking = speaking;
    mouth.cancel(); mouthTransition = null;
    // Reapply on EVERY stop callback, including duplicated pause/end events.
    if (!speaking) setMouthTarget(resolvedMouth(),duration,at);
    rig.publish(); return getState();
  }
  // Desktop mouth intent shares the expression clock; it never schedules a RAF.
  function setMouthOverride(pose,{time:at=lastTime,duration=240}={}) {
    if (pose!==null && !['round','smileReference'].includes(pose)) throw new Error('Unknown desktop mouth override');
    if (pose===mouthOverride) return;
    assertLive(); validateTime(at); mouthOverride=pose;
    setMouthTarget(resolvedMouth(),duration,at);
    return true;
  }
  function setActionReturnTo(destination) {
    if (!persistentExpressions.includes(destination) || destination==='wink') throw new Error('Invalid action return expression');
    if(action)action.returnTo=destination;
  }
  function needsFullRate(at = lastTime) {
    if (transition || accentTransition || mouthTransition || action || speaking) return true;
    // Preserve short automatic blinks, including a low-rate frame of lead-in.
    // Sleepy instead uses slow 1.2–1.6 second eyelid ramps.
    if (reduced || !autoBlink || name === 'sleepy') return false;
    const phase = (((at-time)%10800)+10800)%10800;
    return (phase >= 2000 && phase <= 2480) || (phase >= 6900 && phase <= 7380);
  }
  function getState() {
    return {expression:name,side:name==='wink'?side:null,action:action?.kind??null,reaction:lastTime<surpriseUntil?'surprise':null,reactionUntil:surpriseUntil,accents:{...lastAccents},time:lastTime,
      expressionStarted:started,eyes:copyEyes(lastEyes),mouthPose:targetMouth,speaking,reducedMotion:reduced,
      sleepy:name==='sleepy'?sampleSleepyCycle(Math.max(0,lastTime-started)):null};
  }
  function onMotion() {
    reduced = respectReducedMotion && media.matches;
    transition = null; accentTransition=null; mouthTransition = null;surpriseUntil=0;
    if (reduced && action) {name=action.returnTo;action=null;started=lastTime;}
    setMouthTarget(resolvedMouth(),0,lastTime); update(lastTime);
  }
  media.addEventListener('change',onMotion);
  function dispose() {
    if (disposed) return;
    media.removeEventListener('change',onMotion);
    mouth.cancel(); accents?.dispose();rightCrease.uninstall();adapter.uninstall(); rig.dispose();
    for (const {node,name:attribute,value} of savedAttributes) {
      if (value===null) node.removeAttribute(attribute); else node.setAttribute(attribute,value);
    }
    inserted.forEach(node=>node.remove());
    delete svg.dataset.newExpressionController;
    disposed = true;
  }
  update(time);
  return {svg,mouth,rig,adapter,rightCrease,setAccentsRig(next){accents=next;accents?.apply(lastAccents);},applyEyes,update,setExpression,playWink,playSurprise,setSpeaking,setMouthOverride,setActionReturnTo,needsFullRate,getState,dispose};
}
