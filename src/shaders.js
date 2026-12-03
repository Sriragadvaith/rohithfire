export const vertex = `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

export const portrait = `
  uniform sampler2D uPhoto;
  uniform sampler2D uAtlas;
  uniform sampler2D uSubject;
  uniform vec2 uResolution;
  uniform vec2 uImage;
  uniform vec4 uFrame;
  uniform vec2 uPointer;
  uniform float uInfluence;
  uniform vec2 uCell;
  uniform float uTime;
  uniform float uBoot;
  uniform float uDecode;
  uniform float uGlitch;
  uniform float uGlyphCount;

  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float range(float x, float a, float b) {
    return step(a, x) * step(x, b);
  }

  vec2 imageAt(vec2 pixel) {
    float scale = max(uFrame.z / uImage.x, uFrame.w / uImage.y);
    vec2 size = uImage * scale;
    return (pixel - uFrame.xy + vec2((size.x - uFrame.z) * 0.5, 0.0)) / size;
  }

  vec3 samplePhoto(vec2 uv) {
    return texture2D(uPhoto, vec2(uv.x, 1.0 - uv.y)).rgb;
  }

  float edgeMask(vec2 p) {
    return smoothstep(0.0, 0.19, p.x) * (1.0 - smoothstep(0.85, 1.0, p.x))
      * smoothstep(0.0, 0.12, p.y) * (1.0 - smoothstep(0.79, 1.0, p.y));
  }

  void main() {
    vec2 pixel = vec2(vUv.x, 1.0 - vUv.y) * uResolution;
    vec2 centered = (pixel - uFrame.xy) / uFrame.zw;
    vec2 field = pixel / uResolution;
    vec2 imageUv = imageAt(pixel);
    float mask = edgeMask(centered);
    float fieldFade = smoothstep(0.17, 0.85, field.x);
    float aspect = uResolution.x / uResolution.y;
    vec2 distanceToPointer = (field - uPointer) * vec2(aspect, 1.0);
    float pointerFalloff = exp(-dot(distanceToPointer, distanceToPointer) * 31.0) * uInfluence;

    vec3 base = vec3(0.033, 0.024, 0.029);
    float aura = exp(-dot((centered - vec2(0.55, 0.39)) * vec2(1.35, 1.6),
                         (centered - vec2(0.55, 0.39)) * vec2(1.35, 1.6)) * 2.2);
    base += aura * vec3(0.063, 0.004, 0.015) * fieldFade;
    float grain = (hash(pixel + floor(uTime * 15.0)) - 0.5) * 0.024;
    base += grain;

    float tear = step(0.86, hash(vec2(floor(pixel.y / 7.0), floor(uTime * 18.0))));
    vec2 tornPixel = pixel;
    tornPixel.x += tear * (hash(vec2(floor(pixel.y / 7.0), 2.0)) - 0.5) * uGlitch * 61.0;
    tornPixel += distanceToPointer * pointerFalloff * -34.0;

    vec2 grid = tornPixel / uCell;
    vec2 cell = floor(grid);
    vec2 pos = fract(grid);
    float seed = hash(cell);
    vec2 origin = (cell + 0.5) * uCell;
    vec2 sampledUv = imageAt(origin);
    vec3 photo = samplePhoto(sampledUv);
    float lum = dot(photo, vec3(0.299, 0.587, 0.114));
    float reds = max(0.0, photo.r - (photo.g + photo.b) * 0.52);
    vec2 faceOffset = (sampledUv - vec2(0.529, 0.192)) * vec2(10.0, 10.5);
    float face = exp(-dot(faceOffset, faceOffset));
    float subject = texture2D(uSubject, vec2(sampledUv.x, 1.0 - sampledUv.y)).r;
    float light = pow(lum, 1.25) * 0.71 + reds * 0.53 + face * 0.12;
    float rowFlow = sin(cell.y * 0.18 - uTime * 2.0 + cell.x * 0.064) * 0.5 + 0.5;
    float scramble = step(0.90 - pointerFalloff * 0.52 - uGlitch * 0.18, hash(cell + floor(uTime * 9.0)));
    float density = clamp(light * 0.96 + subject * 0.12 + seed * 0.12, 0.0, 0.999);
    float glyphIndex = floor(mix(density, hash(cell + floor(uTime * 13.0)), scramble) * uGlyphCount);
    vec2 drift = vec2(sin(seed * 31.0 + uTime * 2.2), cos(seed * 57.1 + uTime * 1.3));
    vec2 glyphUv = (pos - 0.5) * vec2(1.0, 1.0) + 0.5;
    glyphUv -= drift * (0.09 + pointerFalloff * 0.24 + uGlitch * 0.09);
    float glyphMask = range(glyphUv.x, 0.0, 1.0) * range(glyphUv.y, 0.0, 1.0);
    float glyph = texture2D(uAtlas, vec2((glyphIndex + clamp(glyphUv.x, 0.01, 0.99)) / uGlyphCount, 1.0 - glyphUv.y)).r * glyphMask;

    float scan = pow(max(0.0, sin((centered.y - uTime * 0.10) * 13.2)), 26.0);
    float decodeEdge = 1.11 - uDecode * 1.30;
    float frontier = centered.y - decodeEdge + (seed - 0.5) * 0.085;
    float decoded = smoothstep(-0.10, 0.13, frontier) * smoothstep(0.0, 0.15, uDecode);
    float band = (1.0 - smoothstep(0.0, 0.084, abs(frontier))) * smoothstep(0.0, 0.20, uDecode);
    float boot = smoothstep(0.0, 0.21, uBoot - centered.y * 0.71 + (seed - 0.5) * 0.24);
    float level = (0.20 + light * 1.27 + rowFlow * 0.09) * (0.24 + subject * 0.72 + face * 0.27);
    vec3 hue = mix(vec3(0.94, 0.075, 0.15), vec3(1.0, 0.82, 0.74),
                    clamp(light * 0.32 + face * 0.76 + seed * 0.10, 0.0, 0.93));
    vec3 frameColor = base;
    frameColor += (samplePhoto(imageUv) * vec3(0.28, 0.067, 0.085) * (0.24 + subject * 0.85)) * mask * boot * (1.0 - decoded);
    frameColor += glyph * level * hue * mask * boot * (1.0 - decoded) * (1.04 + scan * 0.23 + band * 1.7 + pointerFalloff * 0.42);
    frameColor += glyph * vec3(0.34, 0.046, 0.082) * (0.10 + pointerFalloff * 0.65)
      * step(0.91, seed) * fieldFade * (1.0 - mask) * (1.0 - uDecode) * uBoot;
    frameColor = mix(frameColor, samplePhoto(imageUv), decoded * mask * 0.99);
    frameColor += vec3(0.56, 0.022, 0.069) * band * mask * (0.12 + tear * uGlitch * 0.65);
    gl_FragColor = vec4(frameColor, 1.0);
  }
`

export const particleVertex = `
  attribute float aSeed;

  uniform vec2 uResolution;
  uniform vec2 uPointer;
  uniform float uInfluence;
  uniform float uTime;
  uniform float uBoot;
  uniform float uDecode;
  uniform float uRatio;

  varying float vSeed;
  varying float vAlpha;

  void main() {
    vec2 point = position.xy;
    point.x += sin(uTime * 0.42 + aSeed * 56.0) * 0.014;
    point.y = fract(point.y - uTime * (0.012 + aSeed * 0.023));
    vec2 aspect = vec2(uResolution.x / uResolution.y, 1.0);
    vec2 delta = (point - uPointer) * aspect;
    float falloff = exp(-dot(delta, delta) * 27.0) * uInfluence;
    point += delta / aspect * falloff * 0.76;
    vSeed = aSeed;
    vAlpha = (0.18 + aSeed * 0.42 + falloff * 0.65) * smoothstep(0.22, 0.64, point.x)
      * (1.0 - uDecode * 0.72) * uBoot * (0.78 + sin(aSeed * 29.0 + uTime * 1.9) * 0.22);
    gl_Position = vec4(point.x * 2.0 - 1.0, 1.0 - point.y * 2.0, 0.0, 1.0);
    gl_PointSize = (1.0 + aSeed * 2.75 + falloff * 3.2) * uRatio;
  }
`

export const particleFragment = `
  varying float vSeed;
  varying float vAlpha;

  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float shape = 1.0 - smoothstep(0.23, 0.50, max(abs(p.x), abs(p.y)));
    vec3 color = mix(vec3(0.80, 0.05, 0.15), vec3(1.0, 0.38, 0.31), vSeed * vSeed);
    gl_FragColor = vec4(color, shape * vAlpha);
  }
`
