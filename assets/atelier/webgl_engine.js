// Pure WebGL2 2D Deformable-Mesh + Stencil-Masking Live2D Renderer

const VERT_SRC = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aUV;

uniform vec2 uViewport;
uniform vec2 uCamOffset;
uniform float uCamScale;
uniform vec2 uCanvasSize;

out vec2 vUV;

void main() {
  // Convert model canvas pixel coordinates to screen space around viewport center
  vec2 centered = aPos - uCanvasSize * 0.5;
  vec2 screenPx = centered * uCamScale + uCamOffset + uViewport * 0.5;
  vec2 ndc = vec2(
    (screenPx.x / uViewport.x) * 2.0 - 1.0,
    1.0 - (screenPx.y / uViewport.y) * 2.0
  );
  gl_Position = vec4(ndc, 0.0, 1.0);
  vUV = aUV;
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uTex;
uniform float uOpacity;
uniform float uAlphaCutoff;
uniform vec3 uMultiplyColor;
uniform vec3 uScreenColor;
out vec4 outColor;

void main() {
  // Texture is uploaded with UNPACK_PREMULTIPLY_ALPHA_WEBGL = true so linear filtering never bleeds dark edges
  vec4 c = texture(uTex, vUV);
  if (c.a <= uAlphaCutoff) discard;
  // Live2D Cubism 4.2+ Multiply Color & Screen Color (in straight RGB, then re-premultiplied)
  vec3 rgb = c.rgb / max(c.a, 1e-5);
  rgb = rgb * uMultiplyColor;
  rgb = (rgb + uScreenColor) - (rgb * uScreenColor);
  outColor = vec4(rgb * c.a, c.a) * uOpacity;
}
`;

const WIRE_FRAG_SRC = `#version 300 es
precision highp float;
uniform vec4 uWireColor;
out vec4 outColor;
void main() {
  outColor = vec4(uWireColor.rgb * uWireColor.a, uWireColor.a);
}
`;

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error("Shader compile error: " + gl.getShaderInfoLog(s));
  }
  return s;
}

export class DeformableMesh {
  constructor(gl, texture, bbox, cols = 12, rows = 12) {
    this.gl = gl;
    this.texture = texture;
    this.bbox = bbox; // [x, y, w, h]
    this.cols = cols;
    this.rows = rows;

    const vCount = (cols + 1) * (rows + 1);
    this.baseXY = new Float32Array(vCount * 2);
    this.deformedXY = new Float32Array(vCount * 2);
    this.uvs = new Float32Array(vCount * 2);
    this.localUV = new Float32Array(vCount * 2);

    const [bx, by, bw, bh] = bbox;
    let vi = 0;
    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        this.baseXY[vi] = bx + u * bw;
        this.baseXY[vi + 1] = by + v * bh;
        this.uvs[vi] = u;
        this.uvs[vi + 1] = v;
        this.localUV[vi] = u;
        this.localUV[vi + 1] = v;
        vi += 2;
      }
    }

    const idx = [];
    const wireIdx = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i0 = r * (cols + 1) + c;
        const i1 = i0 + 1;
        const i2 = i0 + (cols + 1);
        const i3 = i2 + 1;
        idx.push(i0, i1, i2, i1, i3, i2);
        // Triangle wireframe edges (top, left, diagonal; plus right/bottom boundary edges)
        wireIdx.push(i0, i1, i0, i2, i1, i2);
        if (c === cols - 1) wireIdx.push(i1, i3);
        if (r === rows - 1) wireIdx.push(i2, i3);
      }
    }
    this.indexCount = idx.length;
    this.wireIndexCount = wireIdx.length;

    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);

    this.posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.baseXY, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.uvBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.uvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.uvs, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);

    this.ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);

    gl.bindVertexArray(null);

    // Separate VAO for wireframe lines sharing the live deformed posBuf
    this.wireVao = gl.createVertexArray();
    gl.bindVertexArray(this.wireVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.wireIbo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.wireIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(wireIdx), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }

  updateVertices(deformerFn) {
    const n = this.baseXY.length;
    const out = [0, 0];
    for (let i = 0; i < n; i += 2) {
      deformerFn(this.baseXY[i], this.baseXY[i + 1], this.localUV[i], this.localUV[i + 1], out);
      this.deformedXY[i] = out[0];
      this.deformedXY[i + 1] = out[1];
    }
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.deformedXY);
  }

  destroy() {
    const gl = this.gl;
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    if (this.texture) { gl.deleteTexture(this.texture); this.texture = null; }
    if (this.posBuf) { gl.deleteBuffer(this.posBuf); this.posBuf = null; }
    if (this.uvBuf) { gl.deleteBuffer(this.uvBuf); this.uvBuf = null; }
    if (this.ibo) { gl.deleteBuffer(this.ibo); this.ibo = null; }
    if (this.wireIbo) { gl.deleteBuffer(this.wireIbo); this.wireIbo = null; }
    if (this.vao) { gl.deleteVertexArray(this.vao); this.vao = null; }
    if (this.wireVao) { gl.deleteVertexArray(this.wireVao); this.wireVao = null; }
  }
}

export class WebGL2Live2DRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      stencil: true,
      preserveDrawingBuffer: false,
    });
    if (!gl) throw new Error("WebGL2 is required.");
    this.gl = gl;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error("Program link error: " + gl.getProgramInfoLog(prog));
    }
    this.prog = prog;

    this.uViewport = gl.getUniformLocation(prog, "uViewport");
    this.uCamOffset = gl.getUniformLocation(prog, "uCamOffset");
    this.uCamScale = gl.getUniformLocation(prog, "uCamScale");
    this.uCanvasSize = gl.getUniformLocation(prog, "uCanvasSize");
    this.uTex = gl.getUniformLocation(prog, "uTex");
    this.uOpacity = gl.getUniformLocation(prog, "uOpacity");
    this.uAlphaCutoff = gl.getUniformLocation(prog, "uAlphaCutoff");
    this.uMultiplyColor = gl.getUniformLocation(prog, "uMultiplyColor");
    this.uScreenColor = gl.getUniformLocation(prog, "uScreenColor");

    // Wireframe overlay shader program (#03 ArtMesh triangle visualization)
    const wfs = compileShader(gl, gl.FRAGMENT_SHADER, WIRE_FRAG_SRC);
    const wireProg = gl.createProgram();
    gl.attachShader(wireProg, vs);
    gl.attachShader(wireProg, wfs);
    gl.linkProgram(wireProg);
    if (!gl.getProgramParameter(wireProg, gl.LINK_STATUS)) {
      throw new Error("Wire program link error: " + gl.getProgramInfoLog(wireProg));
    }
    this.wireProg = wireProg;
    this.wViewport = gl.getUniformLocation(wireProg, "uViewport");
    this.wCamOffset = gl.getUniformLocation(wireProg, "uCamOffset");
    this.wCamScale = gl.getUniformLocation(wireProg, "uCamScale");
    this.wCanvasSize = gl.getUniformLocation(wireProg, "uCanvasSize");
    this.wWireColor = gl.getUniformLocation(wireProg, "uWireColor");

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(this.canvas.clientWidth * dpr);
    const h = Math.floor(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.dpr = dpr;
    this.gl.viewport(0, 0, w, h);
    return { width: w, height: h, dpr };
  }

  createTexture(img) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // Use pure LINEAR (no NPOT mipmap chain) to guarantee zero Metal/ANGLE mipmap artifacts when switching models
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return tex;
  }

  clearFrame() {
    const gl = this.gl;
    this.resize();
    gl.disable(gl.STENCIL_TEST);
    gl.colorMask(true, true, true, true);
    gl.clearColor(0, 0, 0, 0);
    gl.clearStencil(0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
  }

  beginFrame(canvasSize, camOffset, camScale) {
    const gl = this.gl;
    const { width, height, dpr } = this.resize();
    gl.disable(gl.STENCIL_TEST);
    gl.colorMask(true, true, true, true);
    gl.clearColor(0, 0, 0, 0);
    gl.clearStencil(0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);

    this._frameViewport = [width / dpr, height / dpr];
    this._frameCamOffset = [camOffset[0], camOffset[1]];
    this._frameCamScale = camScale;
    this._frameCanvasSize = [canvasSize[0], canvasSize[1]];

    gl.useProgram(this.prog);
    gl.uniform2f(this.uViewport, width / dpr, height / dpr);
    gl.uniform2f(this.uCamOffset, camOffset[0], camOffset[1]);
    gl.uniform1f(this.uCamScale, camScale);
    gl.uniform2f(this.uCanvasSize, canvasSize[0], canvasSize[1]);
    gl.uniform1i(this.uTex, 0);
  }

  drawWireframes(meshes, color = [0.58, 0.90, 0.48, 0.34]) {
    if (!meshes || meshes.length === 0) return;
    const gl = this.gl;
    gl.disable(gl.STENCIL_TEST);
    gl.useProgram(this.wireProg);
    gl.uniform2f(this.wViewport, this._frameViewport[0], this._frameViewport[1]);
    gl.uniform2f(this.wCamOffset, this._frameCamOffset[0], this._frameCamOffset[1]);
    gl.uniform1f(this.wCamScale, this._frameCamScale);
    gl.uniform2f(this.wCanvasSize, this._frameCanvasSize[0], this._frameCanvasSize[1]);
    gl.uniform4f(this.wWireColor, color[0], color[1], color[2], color[3]);
    for (const m of meshes) {
      if (!m || !m.wireVao) continue;
      gl.bindVertexArray(m.wireVao);
      gl.drawElements(gl.LINES, m.wireIndexCount, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindVertexArray(null);
    gl.useProgram(this.prog);
  }

  drawMesh(mesh, opacity = 1.0, alphaCutoff = 0.004, mulColor = null, scrColor = null) {
    if (!mesh || !mesh.texture || !mesh.vao || opacity <= 0.002) return;
    const gl = this.gl;
    gl.uniform1f(this.uOpacity, opacity);
    gl.uniform1f(this.uAlphaCutoff, alphaCutoff);
    if (mulColor) {
      gl.uniform3f(this.uMultiplyColor, mulColor[0], mulColor[1], mulColor[2]);
    } else {
      gl.uniform3f(this.uMultiplyColor, 1.0, 1.0, 1.0);
    }
    if (scrColor) {
      gl.uniform3f(this.uScreenColor, scrColor[0], scrColor[1], scrColor[2]);
    } else {
      gl.uniform3f(this.uScreenColor, 0.0, 0.0, 0.0);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, mesh.texture);
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  beginStencilMask(refVal = 1) {
    const gl = this.gl;
    gl.enable(gl.STENCIL_TEST);
    gl.clearStencil(0);
    gl.clear(gl.STENCIL_BUFFER_BIT);
    gl.stencilFunc(gl.ALWAYS, refVal, 0xff);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
    gl.colorMask(false, false, false, false);
  }

  useStencilMask(refVal = 1) {
    const gl = this.gl;
    gl.colorMask(true, true, true, true);
    gl.stencilFunc(gl.EQUAL, refVal, 0xff);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
  }

  endStencilMask() {
    const gl = this.gl;
    gl.colorMask(true, true, true, true);
    gl.disable(gl.STENCIL_TEST);
  }
}
