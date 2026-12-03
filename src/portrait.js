import { vertex, portrait, particleVertex, particleFragment } from './shaders.js'

const glyphs = '.:,-~+*<>/=01x%#@'
const clamp = (value) => Math.max(0, Math.min(1, value))

function makeAtlas() {
  const sheet = document.createElement('canvas')
  sheet.width = glyphs.length * 32
  sheet.height = 48
  const ctx = sheet.getContext('2d')
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, sheet.width, sheet.height)
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 37px monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const [index, glyph] of Array.from(glyphs).entries()) {
    ctx.fillText(glyph, index * 32 + 16, 25)
  }
  return sheet
}

function makeSubjectMap() {
  const map = document.createElement('canvas')
  map.width = 573
  map.height = 687
  const context = map.getContext('2d')
  context.fillStyle = '#000'
  context.fillRect(0, 0, map.width, map.height)
  context.filter = 'blur(14px)'
  context.scale(map.width / 1145, map.height / 1374)
  context.fillStyle = '#fff'
  const outline = new Path2D([
    'M 530 254 L 520 191 Q 518 145 564 128 Q 620 103 655 131 Q 696 145 683 203',
    'L 666 234 Q 665 278 644 311 L 716 362 Q 744 374 760 427 L 795 521 834 595',
    'L 878 722 899 765 909 805 927 821 908 864 876 875 849 853 832 777',
    'L 811 727 780 690 743 619 710 592 686 562 694 657 722 763 750 901',
    'L 779 994 762 1041 724 1083 688 1040 640 971 594 892 521 781 464 758',
    'L 409 750 396 830 383 921 407 1013 424 1069 398 1090 282 1080',
    'Q 236 1078 254 1046 L 279 1006 279 921 255 830 244 768 Q 242 685 290 637',
    'Q 329 607 381 595 L 403 525 410 478 398 404 377 353 351 296 315 290',
    'L 288 319 282 347 266 367 233 352 198 331 207 294 229 258 255 223',
    'Q 275 193 319 193 L 356 198 412 216 464 235 503 253 Z',
  ].join(' '))
  context.fill(outline)
  return map
}

function createWebGL(THREE, canvas, image) {
  const context = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
  })
  if (!context) return null

  const renderer = new THREE.WebGLRenderer({ canvas, context })
  const scene = new THREE.Scene()
  const camera = new THREE.Camera()
  const photoTexture = new THREE.Texture(image)
  photoTexture.minFilter = THREE.LinearFilter
  photoTexture.generateMipmaps = false
  photoTexture.needsUpdate = true
  const atlasTexture = new THREE.CanvasTexture(makeAtlas())
  atlasTexture.minFilter = THREE.LinearFilter
  atlasTexture.generateMipmaps = false

  const subjectTexture = new THREE.CanvasTexture(makeSubjectMap())
  subjectTexture.minFilter = THREE.LinearFilter
  subjectTexture.generateMipmaps = false

  const uniforms = {
    uSubject: { value: subjectTexture },
    uPhoto: { value: photoTexture },
    uAtlas: { value: atlasTexture },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uImage: { value: new THREE.Vector2(image.naturalWidth, image.naturalHeight) },
    uFrame: { value: new THREE.Vector4(0, 0, 1, 1) },
    uCell: { value: new THREE.Vector2(6, 8) },
    uPointer: { value: new THREE.Vector2(-2, -2) },
    uInfluence: { value: 0 },
    uTime: { value: 0 },
    uBoot: { value: 0 },
    uDecode: { value: 0 },
    uGlitch: { value: 0 },
    uGlyphCount: { value: glyphs.length },
    uRatio: { value: 1 },
  }

  const planeGeometry = new THREE.PlaneGeometry(2, 2)
  const planeMaterial = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: portrait,
    depthTest: false,
    depthWrite: false,
    uniforms,
  })
  const plane = new THREE.Mesh(planeGeometry, planeMaterial)
  plane.frustumCulled = false
  scene.add(plane)

  const count = 630
  const positions = new Float32Array(count * 3)
  const seeds = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    positions[3 * i] = Math.random()
    positions[3 * i + 1] = Math.random()
    seeds[i] = Math.random()
  }
  const particleGeometry = new THREE.BufferGeometry()
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  particleGeometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1))
  const particleMaterial = new THREE.ShaderMaterial({
    vertexShader: particleVertex,
    fragmentShader: particleFragment,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms,
  })
  const particles = new THREE.Points(particleGeometry, particleMaterial)
  particles.frustumCulled = false
  scene.add(particles)

  return {
    resize(w, h, frame) {
      const mobile = w < 720
      const pixelBudget = Math.sqrt(1600000 / (w * h))
      const ratio = Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.5, pixelBudget)
      renderer.setPixelRatio(ratio)
      renderer.setSize(w, h, false)
      uniforms.uResolution.value.set(w, h)
      uniforms.uFrame.value.set(frame.x, frame.y, frame.w, frame.h)
      uniforms.uCell.value.set(mobile ? 5.5 : 6.5, mobile ? 7.5 : 8.5)
      uniforms.uRatio.value = ratio
      return Math.floor(frame.w / uniforms.uCell.value.x) * Math.floor(frame.h / uniforms.uCell.value.y)
    },
    render(time, motion) {
      uniforms.uTime.value = time
      uniforms.uPointer.value.set(motion.x, motion.y)
      uniforms.uInfluence.value = motion.influence
      uniforms.uGlitch.value = motion.glitch
      uniforms.uBoot.value = motion.boot
      uniforms.uDecode.value = motion.decode
      renderer.render(scene, camera)
    },
    destroy() {
      for (const resource of [photoTexture, atlasTexture, subjectTexture, planeGeometry, planeMaterial, particleGeometry, particleMaterial, renderer]) {
        resource.dispose()
      }
    },
  }
}

function createCanvas(canvas, image) {
  const ctx = canvas.getContext('2d')
  const sample = document.createElement('canvas')
  const sampleContext = sample.getContext('2d', { willReadFrequently: true })
  if (!ctx || !sampleContext) return null

  let cells = []
  let frame
  let width
  let height
  let stepX
  let stepY
  let last = -1

  return {
    resize(w, h, nextFrame) {
      frame = nextFrame
      width = w
      height = h
      canvas.width = width
      canvas.height = height
      stepX = w < 720 ? 5.5 : 7
      stepY = 9
      const cols = Math.ceil(frame.w / stepX)
      const rows = Math.ceil(frame.h / stepY)
      sample.width = cols
      sample.height = rows
      const scale = Math.max(frame.w / image.naturalWidth, frame.h / image.naturalHeight)
      const scaledW = image.naturalWidth * scale
      sampleContext.drawImage(image, (frame.w - scaledW) / (2 * stepX), 0, scaledW / stepX, image.naturalHeight * scale / stepY)
      const { data } = sampleContext.getImageData(0, 0, cols, rows)
      cells = Array.from({ length: cols * rows }, (_, i) => {
        const x = (i % cols) / cols
        const y = Math.floor(i / cols) / rows
        const [r, g, b] = data.subarray(i * 4, i * 4 + 3)
        const tone = (r * 0.30 + g * 0.38 + b * 0.11) / 255 + Math.max(0, r - g) / 420
        const envelope = clamp(x * 5) * clamp((1 - x) * 5) * clamp(y * 9) * clamp((1 - y) * 6)
        return { x, y, tone, envelope, seed: Math.random() }
      })
      ctx.font = 'bold 9px monospace'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      last = -1
      return cells.length
    },
    render(time, motion) {
      const tick = Math.floor(time * 23)
      if (tick === last) return
      last = tick
      ctx.clearRect(0, 0, width, height)
      for (const { x, y, tone, seed, envelope } of cells) {
        const boot = clamp((motion.boot - y * 0.75 + (seed - 0.5) * 0.2) * 4.5)
        const decode = clamp((1.11 - motion.decode * 1.30 - y + (seed - 0.5) * 0.08) * 8)
        const alpha = boot * envelope * decode * (0.28 + tone * 0.54)
        if (alpha < 0.06) continue
        const cellX = frame.x + x * frame.w
        const cellY = frame.y + y * frame.h
        const dx = (cellX - motion.x * width) / height
        const dy = cellY / height - motion.y
        const pointer = Math.exp(-(dx * dx + dy * dy) * 31) * motion.influence
        const flicker = seed > 0.91 - pointer * 0.2 ? Math.sin(seed * 200 + tick) * 0.25 : 0
        const index = Math.floor(clamp(tone + flicker) * (glyphs.length - 1))
        ctx.globalAlpha = alpha
        ctx.fillStyle = tone > 0.6 ? '#ff7d82' : '#e72d48'
        ctx.fillText(glyphs[index],
          cellX + Math.sin(seed * 300 + time * 2) * (0.7 + motion.glitch * 3) - dx * pointer * 23,
          cellY + Math.cos(seed * 300 + time * 2) * 0.8 - dy * pointer * 23)
      }
    },
    destroy() {
      ctx.clearRect(0, 0, width, height)
    },
  }
}

export async function createPortrait({ canvas, fallback, frame, stage, image, signal }) {
  let engine
  let observer
  let lastFrame = null

  function chooseFallback() {
    engine?.destroy()
    engine = createCanvas(fallback, image)
    stage.dataset.engine = engine ? 'canvas' : 'static'
    resize()
  }

  function resize() {
    const panel = stage.getBoundingClientRect()
    const box = frame.getBoundingClientRect()
    if (!panel.width || !panel.height || !box.width || !box.height) return
    const count = engine?.resize(panel.width, panel.height, {
      x: box.x - panel.x,
      y: box.y - panel.y,
      w: box.width,
      h: box.height,
    })
    stage.dataset.characters = String(count ?? 0)
    if (lastFrame) engine?.render(lastFrame.time, lastFrame.motion)
  }

  function loseContext(event) {
    event.preventDefault()
    chooseFallback()
  }

  try {
    if ('WebGL2RenderingContext' in window) {
      const THREE = await import('three')
      if (signal.aborted) return null
      engine = createWebGL(THREE, canvas, image)
    }
  } catch (error) {
    if (signal.aborted) return null
    console.info('Using Canvas portrait rendering.', error)
  }
  if (engine) {
    stage.dataset.engine = 'webgl'
    canvas.addEventListener('webglcontextlost', loseContext)
  } else {
    chooseFallback()
  }
  observer = new ResizeObserver(resize)
  observer.observe(stage)
  observer.observe(frame)
  resize()

  return {
    render(time, motion) {
      lastFrame = { time, motion }
      engine?.render(time, motion)
    },
    destroy() {
      canvas.removeEventListener('webglcontextlost', loseContext)
      observer.disconnect()
      engine?.destroy()
    },
  }
}
