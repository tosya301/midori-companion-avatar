/** @param {ReturnType<import('./rig.js').createRig>} engine
 * @param {object} rig */
export function createRenderer(engine, _rig) {
  const { IMG, EYES, MOUTH, CHEEKS } = engine;
  // WebGL2 renderer: textured grid meshes whose vertices are deformed on the CPU,
  // plus a fragment-shader pass for eyelids, eye balls, mouth and blush on the base layer.


  const VS = `#version 300 es
  in vec2 aPos; in vec2 aUv;
  uniform vec2 uScale; uniform vec2 uOffset;
  out vec2 vUv;
  void main() { vUv = aUv; gl_Position = vec4(aPos * uScale + uOffset, 0.0, 1.0); }`;

  const FS = `#version 300 es
  precision highp float;
  in vec2 vUv; out vec4 outColor;
  uniform sampler2D uTex;
  uniform bool uNativeGaze;
  uniform sampler2D uNativeIris;
  uniform sampler2D uNativeBackground;
  uniform sampler2D uNativeWindow;
  uniform bool uNativeBlend;
  uniform sampler2D uNativeBlendBase;
  uniform sampler2D uNativeBlendWindow;
  uniform float uNativeBlendAmount;
  uniform float uClosedLashAmount;
  uniform vec4 uClosedLashRect;
  uniform vec2 uNativeOffset;
  uniform bool uNativeAngry;
  uniform bool uNativeAngerTarget;
  uniform sampler2D uNativeAngerMask;
  uniform sampler2D uNativeAngerProtect;
  uniform vec4 uNativeAngerLid; // outer x, inner x, outer dy, inner dy
  uniform vec4 uNativeAngerBand;
  uniform float uNativeAngerAmount;
  uniform bool uAngryHead;
  uniform sampler2D uAngryHeadClean;
  uniform float uAngryHeadMix;
  uniform vec4 uRect;        // layer rect in source px
  uniform int uFace;
  uniform float uAlpha;
  uniform vec4 uEyeBox[2];   // x0, x1, -, -
  uniform float uEyeTop[48]; // 2 eyes x EYE_N samples
  uniform float uEyeBot[48];
  uniform vec4 uEyeState[2]; // open, smile, ballX(px), ballY(px)
  uniform vec4 uMouth;       // cx, cy, angle, halfLen
  uniform vec4 uMouthState;  // open, form, bow, -
  uniform vec4 uCheeks;      // x0, y0, x1, y1
  uniform float uCheek;

  const int EYE_N = 24;
  float crv(int e, bool top, float u) {
    float f = clamp(u, 0.0, 1.0) * float(EYE_N - 1);
    int i = min(int(floor(f)), EYE_N - 2);
    float t = f - float(i);
    int k = e * EYE_N + i;
    return top ? mix(uEyeTop[k], uEyeTop[k + 1], t) : mix(uEyeBot[k], uEyeBot[k + 1], t);
  }

  // Upper lid line and lower lid line of eye e at column u, for the current open/smile state.
  // Must match eyeLids() in rig.js, which moves the lash meshes to the same lines.
  // Must match eyeLidsRaw() / eyeLids() in rig.js.
  vec2 eyeLidsRaw(int e, float u) {
    u = clamp(u, 0.0, 1.0);
    vec4 st = uEyeState[e];
    float top = crv(e, true, u), bot = crv(e, false, u);
    float b = 1.0 - st.x, smile = st.y, hump = 4.0 * u * (1.0 - u);
    float H = crv(e, false, 0.5) - crv(e, true, 0.5);
    float arc = mix(uEyeTop[e * EYE_N], uEyeTop[e * EYE_N + EYE_N - 1], u) - 0.3 * H * hump;
    float closed = max(top, bot + 1.0 + (arc - bot - 1.0) * smile);
    return vec2((closed - top) * max(b, -0.07), b > 0.0 ? (closed - bot) * b * smile : 0.0);
  }

  vec2 eyeLids(int e, float u, float top, float bot) {
    vec4 box = uEyeBox[e];
    float du = 5.0 / (box.y - box.x);
    vec2 raw = eyeLidsRaw(e, u);
    vec2 d = (eyeLidsRaw(e, u - 2.0 * du) + 2.0 * eyeLidsRaw(e, u - du) + 3.0 * raw
            + 2.0 * eyeLidsRaw(e, u + du) + eyeLidsRaw(e, u + 2.0 * du)) / 9.0;
    // for hiding the ball take whichever closes more: the smoothed lash can sit a little
    // above the raw lid near the corners, and the gap must show lid skin, not eye white
    return vec2(top + max(d.x, raw.x), bot + min(d.y, raw.y));
  }

  vec4 texAt(vec2 p) { return texture(uTex, (p - uRect.xy) / uRect.zw); }

  // Warp only the authored upper-lid material. Eye window follows that material,
  // while the iris and its highlights keep their original size and gaze UVs.
  vec2 angryLidUv(vec2 p) {
    if (!uNativeAngry) return vUv;
    float inner = clamp((p.x - uNativeAngerLid.x) / (uNativeAngerLid.y - uNativeAngerLid.x), 0.0, 1.0);
    float band = smoothstep(uNativeAngerBand.x, uNativeAngerBand.y, p.y)
      * (1.0 - smoothstep(uNativeAngerBand.z, uNativeAngerBand.w, p.y));
    float dy = mix(uNativeAngerLid.z, uNativeAngerLid.w, inner) * band * uNativeAngerAmount;
    if (uNativeAngerTarget) {
      // Authored target-space weights include a smooth fixed-art distance buffer.
      // One lookup gives a single-valued UV map; source/target iteration can
      // alternate between rest and displaced coordinates at a fixed hair edge.
      float control = texture(uNativeAngerMask, vUv).r;
      float protection = texture(uNativeAngerProtect, vUv).r;
      return vUv - vec2(0.0, dy * control * (1.0 - protection) / uRect.w);
    }
    // Compatibility with the first source-space anger manifest. New authored
    // surfaces declare controlSpace: 'target' and never take this inverse loop.
    vec2 shifted = vUv - vec2(0.0, dy / uRect.w);
    float protectedTarget = texture(uNativeAngerProtect, vUv).r;
    // Looking at both ends lets the upper lid cover the old eye opening.
    // The fixed-art mask prevents either sampled end from dragging hair/glasses.
    for (int step = 0; step < 2; step++) {
      float control = max(texture(uNativeAngerMask, vUv).r, texture(uNativeAngerMask, shifted).r);
      float protection = max(protectedTarget, texture(uNativeAngerProtect, shifted).r);
      shifted = vUv - vec2(0.0, dy * control * (1.0 - protection) / uRect.w);
    }
    return shifted;
  }

  // Eye white + iris layer: shown only between the lids (the lids cover it, it never squashes);
  // the iris slides inside the opening for the gaze.
  vec4 closedLashPixel(vec2 pixel, float frame, vec2 dx, vec2 dy) {
    vec2 cell = vec2(mod(frame, 5.0), floor(frame / 5.0));
    // Tile origins share a 16-texel grid, hence identical mip footprints.
    vec2 cellSize = ceil((uClosedLashRect.zw + 8.0) / 16.0) * 16.0;
    return textureGrad(uNativeBlendBase, (cell + (pixel + 4.0) / cellSize) / 5.0, dx / (5.0 * cellSize), dy / (5.0 * cellSize));
  }
  vec4 eyeBall(int e, vec2 p) {
    vec4 box = uEyeBox[e]; vec4 st = uEyeState[e];
    float u = clamp((p.x - box.x) / (box.y - box.x), 0.0, 1.0);
    float top = crv(e, true, u), bot = crv(e, false, u);
    vec2 lids = eyeLids(e, u, top, bot);
    float v = clamp((p.y - top) / max(bot - top, 1.0), 0.0, 1.0);
    float w = sqrt(4.0 * u * (1.0 - u)) * sqrt(4.0 * v * (1.0 - v));
    vec4 c = texAt(p - vec2(st.z, st.w) * w);
      // the lash covers ~2px of the ball's upper edge, so the cut can sit under it (no seam)
    return c * smoothstep(lids.x - 1.0, lids.x + 0.5, p.y) * (1.0 - smoothstep(lids.y - 0.9, lids.y + 0.6, p.y));
  }

  vec4 mouth(vec2 p, vec4 base) {
    float open = uMouthState.x;
    if (open < 0.01) return base;
    vec2 d = vec2(cos(uMouth.z), sin(uMouth.z)), n = vec2(-d.y, d.x);
    vec2 r = p - uMouth.xy;
    float s = dot(r, d) / uMouth.w, t = dot(r, n);
    float form = uMouthState.y;                       // -1 wide "i" .. +1 round "o"
    float wf = mix(0.78, 0.46, clamp(form * 0.5 + 0.5, 0.0, 1.0));
    float k = 1.0 - (s / wf) * (s / wf);
    if (k <= 0.0) return base;
    float line = uMouthState.z * (1.0 - s * s);
    float hk = pow(k, mix(0.55, 0.85, clamp(form, 0.0, 1.0)));
    float H = mix(20.0, 26.0, clamp(form, 0.0, 1.0));
    float up = line - 0.6 - open * 2.5 * hk;
    float lo = line + open * H * hk;
    float cov = smoothstep(-0.7, 0.7, t - up) * smoothstep(-0.7, 0.7, lo - t);
    if (cov <= 0.0) return base;
    float tv = clamp((t - up) / max(lo - up, 1.0), 0.0, 1.0);
    vec3 col = mix(vec3(0.24, 0.05, 0.08), vec3(0.48, 0.15, 0.19), tv);
    float tongue = smoothstep(0.5, 0.78, tv) * (1.0 - smoothstep(0.45, 0.8, abs(s) / wf));
    col = mix(col, vec3(0.86, 0.44, 0.47), tongue * 0.9);
    float teeth = (1.0 - smoothstep(0.12, 0.22, tv)) * smoothstep(0.25, 0.45, open) * (1.0 - smoothstep(0.55, 0.85, abs(s) / wf));
    col = mix(col, vec3(0.99, 0.96, 0.94), teeth);
    float rim = 1.0 - smoothstep(0.6, 1.8, lo - t);
    col = mix(col, vec3(0.36, 0.09, 0.11), rim * 0.85);
    return vec4(mix(base.rgb, col, cov), 1.0);
  }

  void main() {
    vec2 p = uRect.xy + vUv * uRect.zw;
    vec4 c;
    if (uNativeGaze) {
      // One translated iris, clipped by this eyelid's fixed visibility field.
      // The base already contains the fixed foreground. Add only the change
      // from eye white to iris, preserving lashes/glasses and their antialiasing.
      vec2 lidUv = angryLidUv(p);
      c = uNativeAngry ? texture(uTex, lidUv) : texAt(p);
      vec4 iris = texture(uNativeIris, vUv - uNativeOffset / uRect.zw);
      vec3 background = texture(uNativeBackground, vUv).rgb;
      float visible = texture(uNativeWindow, lidUv).r;
      if (uClosedLashAmount > 0.0) {
        vec2 px = vUv * uRect.zw - uClosedLashRect.xy;
        vec2 dx = dFdx(px), dy = dFdy(px);
        vec2 margin = min(px, uClosedLashRect.zw - px);
        float edge = smoothstep(0.0, 4.0, min(margin.x, margin.y));
        if (edge > 0.0) {
          float stage = 24.0 * uClosedLashAmount;
          vec4 first = closedLashPixel(px, floor(stage), dx, dy);
          vec4 next = closedLashPixel(px, ceil(stage), dx, dy);
          vec4 reference = closedLashPixel(px, uNativeBlendAmount * 24.0, dx, dy);
          // Apply only the registered ink difference in matching sampler space.
          // Untouched skin, hair and the rectangle perimeter stay on their native texture.
          c += edge * (mix(first, next, fract(stage)) - reference);
          c = clamp(c, 0.0, 1.0);
        }
        visible = 0.0;
      } else if (uNativeBlend) {
        // Adjacent subpixel eyelid poses share one premultiplied material.
        // Interpolate its matching window before adding the single iris; do
        // not alpha-over two whole eyes or attenuate the fixed hair twice.
        c = mix(c, texture(uNativeBlendBase, lidUv), uNativeBlendAmount);
        visible = mix(visible, texture(uNativeBlendWindow, lidUv).r, uNativeBlendAmount);
      }
      c.rgb = clamp(c.rgb + visible * (iris.rgb - background * iris.a), 0.0, c.a);
    } else if (uFace == 1) {
      c = mouth(p, texAt(p));
      float blush = exp(-dot((p - uCheeks.xy) / vec2(48.0, 22.0), (p - uCheeks.xy) / vec2(48.0, 22.0)))
                  + exp(-dot((p - uCheeks.zw) / vec2(40.0, 20.0), (p - uCheeks.zw) / vec2(40.0, 20.0)));
      c.rgb = mix(c.rgb, c.rgb * vec3(1.0, 0.62, 0.64) , clamp(blush * uCheek * 0.55, 0.0, 1.0) * c.a);
    } else if (uFace >= 2) {
      c = eyeBall(uFace - 2, p);
    } else {
      c = texAt(p);
      // Both uploads are premultiplied RGBA. Mixing those samples and fading
      // the extracted brow by the same amount keeps the zero boundary continuous.
      if (uAngryHead) c = mix(c, texture(uAngryHeadClean, (p - uRect.xy) / uRect.zw), uAngryHeadMix);
    }
    outColor = c * uAlpha;
  }`;

  const LINE_VS = `#version 300 es
  in vec2 aPos; uniform vec2 uScale; uniform vec2 uOffset;
  void main() { gl_Position = vec4(aPos * uScale + uOffset, 0.0, 1.0); gl_PointSize = 7.0; }`;
  const LINE_FS = `#version 300 es
  precision mediump float; uniform vec4 uColor; out vec4 o; void main() { o = uColor; }`;

  function compile(gl, vs, fs) {
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(prog, sh);
      gl.deleteShader(sh);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    const u = {};
    const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(prog, i).name.replace('[0]', '');
      u[name] = gl.getUniformLocation(prog, name);
    }
    return { prog, u };
  }

  // Grid lines along one axis: `cell` spacing, `fine.cell` inside [fine.from, fine.to).
  function axis(start, len, cell, fine) {
    const out = [start];
    let v = start;
    while (v < start + len - 0.5) {
      const c = fine && v >= fine.from && v < fine.to ? fine.cell : cell;
      v = Math.min(start + len, v + c);
      out.push(v);
    }
    return out;
  }

  // Grid mesh over a layer rect (optionally denser inside `fine`); cells that are fully
  // transparent are dropped.
  function buildGrid(rect, cell, alpha, alphaW, fine = null) {
    const [rx, ry, rw, rh] = rect;
    const xs = axis(rx, rw, cell, fine && { from: fine.x0, to: fine.x1, cell: fine.cell });
    const ys = axis(ry, rh, cell, fine && { from: fine.y0, to: fine.y1, cell: fine.cell });
    const cols = xs.length - 1, rows = ys.length - 1;
    const nv = (cols + 1) * (rows + 1);
    const rest = new Float32Array(nv * 2), uv = new Float32Array(nv * 2);
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const k = j * (cols + 1) + i;
      rest[k * 2] = xs[i]; rest[k * 2 + 1] = ys[j];
      uv[k * 2] = (xs[i] - rx) / rw; uv[k * 2 + 1] = (ys[j] - ry) / rh;
    }
    const tris = [], lines = [];
    const alphaH = alpha.length / alphaW;
    // alpha may be a 1x1 stand-in (fully opaque quad)
    const ax = alphaW === 1 ? 0 : alphaW / rw;
    const ay = alphaH === 1 ? 0 : alphaH / rh;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x0 = Math.floor((xs[i] - rx) * ax) - 2, x1 = Math.ceil((xs[i + 1] - rx) * ax) + 2;
      const y0 = Math.floor((ys[j] - ry) * ay) - 2, y1 = Math.ceil((ys[j + 1] - ry) * ay) + 2;
      let any = false;
      for (let y = Math.max(0, y0); y < Math.min(alphaH, y1) && !any; y += 1)
        for (let x = Math.max(0, x0); x < Math.min(alphaW, x1); x += 1)
          if (alpha[y * alphaW + x] > 3) { any = true; break; }
      if (!any) continue;
      const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
      tris.push(a, b, c, b, d, c);
      lines.push(a, b, a, c, b, c);
      if (i === cols - 1) lines.push(b, d);
      if (j === rows - 1) lines.push(c, d);
    }
    return { rect, cols, rows, rest, uv, pos: new Float32Array(rest), tris: new Uint32Array(tris), lines: new Uint32Array(lines) };
  }

  // Remove only unreferenced slots, after transparent-cell rejection. Every
  // retained coordinate, UV and ordered triangle/line stays bit-for-bit intact.
  // Keep buildGrid unchanged for consumers that rely on its rectangular layout.
  function compactGrid(mesh) {
    const used = new Uint8Array(mesh.rest.length / 2);
    for (const index of mesh.tris) used[index] = 1;
    for (const index of mesh.lines) used[index] = 1;
    let count = 0;
    for (const value of used) count += value;
    if (count === used.length) return mesh;
    const remap = new Uint32Array(used.length);
    const rest = new Float32Array(count * 2), uv = new Float32Array(count * 2), pos = new Float32Array(count * 2);
    for (let old = 0, next = 0; old < used.length; old++) {
      if (!used[old]) continue;
      remap[old] = next;
      for (let axis = 0; axis < 2; axis++) {
        rest[next * 2 + axis] = mesh.rest[old * 2 + axis];
        uv[next * 2 + axis] = mesh.uv[old * 2 + axis];
        pos[next * 2 + axis] = mesh.pos[old * 2 + axis];
      }
      next++;
    }
    return { ...mesh, rest, uv, pos, tris: mesh.tris.map(index => remap[index]), lines: mesh.lines.map(index => remap[index]) };
  }

  class Renderer {
    // padTop / padSide: margin around the image, as a share of its height / width. A negative
    // padTop pushes the top of the image above the canvas (hides a cut-off top edge).
    constructor(canvas, { padTop = 0, padSide = 0 } = {}) {
      this.pad = { top: padTop, side: padSide };
      const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: true, alpha: true, preserveDrawingBuffer: true });
      if (!gl) throw new Error('WebGL2 is not available');
      this.gl = gl; this.canvas = canvas;
      this.main = compile(gl, VS, FS);
      this.line = compile(gl, LINE_VS, LINE_FS);
      this.layers = [];
      this.textures = new Set();
      this.geometries = new Map();
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }

    // `red` is reserved for native-gaze window masks, whose shader reads .r.
    // Color/alpha artwork continues to use the original RGBA upload path.
    texture(img, { red = null } = {}) {
      const gl = this.gl, t = gl.createTexture();
      this.textures.add(t);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      if (red) {
        const alignment = gl.getParameter(gl.UNPACK_ALIGNMENT);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        try {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, img.width, img.height, 0, gl.RED, gl.UNSIGNED_BYTE, red);
        } finally {
          gl.pixelStorei(gl.UNPACK_ALIGNMENT, alignment);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        }
      } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }

    // A canonical mouth changes one small patch in place; no extra visible
    // layers or per-frame textures are allocated during its shape transition.
    updateTexture(texture, image) {
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
    }

    geometry(mesh) {
      const cached = this.geometries.get(mesh);
      if (cached) return cached;
      const gl = this.gl;
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const posBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.pos, gl.DYNAMIC_DRAW);
      for (const prog of [this.main, this.line]) {
        const loc = gl.getAttribLocation(prog.prog, 'aPos');
        gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      }
      const uvBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.uv, gl.STATIC_DRAW);
      const uvLoc = gl.getAttribLocation(this.main.prog, 'aUv');
      gl.enableVertexAttribArray(uvLoc); gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 0, 0);
      const triBuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.tris, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      const lineBuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lineBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.lines, gl.STATIC_DRAW);
      const geometry = { vao, posBuf, uvBuf, triBuf, lineBuf };
      this.geometries.set(mesh, geometry);
      return geometry;
    }

    addLayer(name, img, mesh, opts = {}) {
      const geometry = this.geometry(mesh);
      const layer = { name, mesh, tex: this.texture(img), ...geometry, visible: true, face: !!opts.face, eyeBall: opts.eyeBall, color: opts.color || [1, 1, 1, 1] };
      this.layers.push(layer);
      return layer;
    }

    destroy() {
      if (this.destroyed) return;
      this.destroyed = true;
      const gl = this.gl;
      for (const texture of this.textures) gl.deleteTexture(texture);
      this.textures.clear();
      for (const geometry of this.geometries.values()) {
        gl.deleteVertexArray(geometry.vao);
        for (const buffer of [geometry.posBuf, geometry.uvBuf, geometry.triBuf, geometry.lineBuf]) gl.deleteBuffer(buffer);
      }
      this.geometries.clear();
      if (this.pointVao) gl.deleteVertexArray(this.pointVao);
      if (this.pointBuf) gl.deleteBuffer(this.pointBuf);
      gl.deleteProgram(this.main.prog);
      gl.deleteProgram(this.line.prog);
      this.layers.length = 0;
    }

    resize() {
      const c = this.canvas, dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(c.getBoundingClientRect().width * dpr), h = Math.round(c.getBoundingClientRect().height * dpr);
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      // fit the source image, anchored to the bottom so the cut-off body stays at the edge
      const s = Math.min(w / (IMG.w * (1 + 2 * this.pad.side)), h / (IMG.h * (1 + this.pad.top))) * (this.view?.zoom ?? 1);
      const ox = this.view?.center ? w * .5 - this.view.center[0] * s : (w - IMG.w * s) / 2;
      const oy = this.view?.center ? h * .47 - this.view.center[1] * s : h - IMG.h * s;
      this.scale = [2 * s / w, -2 * s / h];
      this.offset = [-1 + 2 * (ox + (this.sceneOffset?.[0] ?? 0) * s) / w, 1 - 2 * (oy + (this.sceneOffset?.[1] ?? 0) * s) / h];
      this.pxScale = s; this.pxOff = [ox, oy];
    }

    draw(state) {
      const gl = this.gl;
      this.resize();
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const m = this.main;
      gl.useProgram(m.prog);
      gl.uniform2fv(m.u.uScale, this.scale); gl.uniform2fv(m.u.uOffset, this.offset);
      gl.uniform1i(m.u.uTex, 0);
      gl.uniform1i(m.u.uNativeIris, 1);
      gl.uniform1i(m.u.uNativeBackground, 2);
      gl.uniform1i(m.u.uNativeWindow, 3);
      gl.uniform1i(m.u.uNativeAngerMask, 4);
      gl.uniform1i(m.u.uNativeAngerProtect, 5);
      gl.uniform1i(m.u.uAngryHeadClean, 6);
      gl.uniform1i(m.u.uNativeBlendBase, 7);
      gl.uniform1i(m.u.uNativeBlendWindow, 8);
      gl.uniform4fv(m.u.uEyeBox, EYES.flatMap(e => [e.x0, e.x1, 0, 0]));
      gl.uniform1fv(m.u.uEyeTop, EYES.flatMap(e => e.top));
      gl.uniform1fv(m.u.uEyeBot, EYES.flatMap(e => e.bot));
      gl.uniform4fv(m.u.uEyeState, state.eyes);
      gl.uniform4f(m.u.uMouth, MOUTH.cx, MOUTH.cy, MOUTH.angle, MOUTH.halfLen);
      gl.uniform4f(m.u.uMouthState, state.mouthOpen, state.mouthForm, MOUTH.bow, 0);
      gl.uniform4f(m.u.uCheeks, CHEEKS[0][0], CHEEKS[0][1], CHEEKS[1][0], CHEEKS[1][1]);
      gl.uniform1f(m.u.uCheek, state.cheek);
      gl.activeTexture(gl.TEXTURE0);

      for (const L of this.layers) {
        if (!L.visible || L.overlay) continue;
        this.drawLayer(L, L.alpha ?? 1);
      }
      if (this.original && state.originalAlpha > 0) this.drawLayer(this.original, state.originalAlpha);

      if (state.showMesh) {
        const l = this.line;
        gl.useProgram(l.prog);
        gl.uniform2fv(l.u.uScale, this.scale); gl.uniform2fv(l.u.uOffset, this.offset);
        for (const L of this.layers) {
          if (!L.visible || L.overlay) continue;
          gl.bindVertexArray(L.vao);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, L.lineBuf);
          gl.uniform4fv(l.u.uColor, L.color);
          gl.drawElements(gl.LINES, L.mesh.lines.length, gl.UNSIGNED_INT, 0);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, L.triBuf);
        }
        if (state.joints?.length) this.drawPoints(state.joints);
        gl.bindVertexArray(null);
      }
    }

    drawLayer(L, alpha) {
      const gl = this.gl, m = this.main;
      gl.useProgram(m.prog);
      gl.bindVertexArray(L.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, L.posBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, L.mesh.pos);
      gl.uniform1i(m.u.uNativeGaze, L.nativeGaze ? 1 : 0);
      const curve = L.nativeGaze?.closedCurve;
      gl.uniform1f(m.u.uClosedLashAmount, curve ? L.nativeGaze.curveAmount : 0);
      const blend = L.nativeGaze?.blend;
      gl.uniform1i(m.u.uNativeBlend, blend ? 1 : 0);
      const anger = L.nativeGaze?.anger;
      const angry = anger && anger.amount > 0;
      gl.uniform1i(m.u.uNativeAngry, angry ? 1 : 0);
      gl.uniform1i(m.u.uNativeAngerTarget, angry && anger.controlSpace === 'target' ? 1 : 0);
      const headMix = L.angryHead?.amount ?? 0;
      gl.uniform1i(m.u.uAngryHead, headMix > 0 ? 1 : 0);
      if (headMix > 0) {
        gl.activeTexture(gl.TEXTURE0 + 6);
        gl.bindTexture(gl.TEXTURE_2D, L.angryHead.clean);
        gl.uniform1f(m.u.uAngryHeadMix, headMix);
      }
      if (L.nativeGaze) {
        const gaze = L.nativeGaze;
        for (const [unit, texture] of [[1, gaze.iris], [2, gaze.background], [3, gaze.mask]]) {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, texture);
        }
        gl.uniform2fv(m.u.uNativeOffset, gaze.offset);
      }
      if (curve) {
        gl.activeTexture(gl.TEXTURE0 + 7);
        gl.bindTexture(gl.TEXTURE_2D, curve.texture);
        gl.uniform4fv(m.u.uClosedLashRect, curve.rect);
        gl.uniform1f(m.u.uNativeBlendAmount, L.nativeGaze.curveReference);
      } else if (blend) {
        for (const [unit, texture] of [[7, blend.base], [8, blend.mask]]) {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, texture);
        }
        gl.uniform1f(m.u.uNativeBlendAmount, blend.amount);
      }
      if (angry) {
        for (const [unit, texture] of [[4, anger.mask], [5, anger.protect]]) {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, texture);
        }
        gl.uniform4fv(m.u.uNativeAngerLid, [anger.outerX, anger.innerX, -anger.outerUp, anger.innerDown]);
        gl.uniform4fv(m.u.uNativeAngerBand, anger.verticalBand);
        gl.uniform1f(m.u.uNativeAngerAmount, anger.amount);
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, L.tex);
      gl.uniform4fv(m.u.uRect, L.mesh.rect);
      gl.uniform1i(m.u.uFace, L.eyeBall !== undefined ? 2 + L.eyeBall : L.face ? 1 : 0);
      gl.uniform1f(m.u.uAlpha, alpha);
      gl.drawElements(gl.TRIANGLES, L.mesh.tris.length, gl.UNSIGNED_INT, 0);
    }

    drawPoints(pts) {
      const gl = this.gl, l = this.line;
      if (!this.pointBuf) {
        this.pointBuf = gl.createBuffer();
        this.pointVao = gl.createVertexArray();
        gl.bindVertexArray(this.pointVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.pointBuf);
        const loc = gl.getAttribLocation(l.prog, 'aPos');
        gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      }
      gl.bindVertexArray(this.pointVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pointBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts.flat()), gl.DYNAMIC_DRAW);
      gl.uniform4f(l.u.uColor, 1, 0.85, 0.2, 1);
      gl.drawArrays(gl.POINTS, 0, pts.length);
    }

    // canvas CSS px -> source image px
    toImage(cx, cy) {
      if (!this.pxOff) return null;   // pointer moved before the first frame was drawn
      const dpr = this.canvas.width / this.canvas.clientWidth;
      return [(cx * dpr - this.pxOff[0]) / this.pxScale, (cy * dpr - this.pxOff[1]) / this.pxScale];
    }
  }
  return { Renderer, buildGrid, compactGrid };
}
