import { seeded } from './frost.js'

// Rasterize each flake once. Only the small crystal sprites need rotation.
function sprite(kind, size, density) {
  const image = document.createElement('canvas')
  const side = Math.ceil(size * 2.4 + 4)
  image.width = image.height = Math.ceil(side * density)
  const pen = image.getContext('2d')
  pen.scale(image.width / side, image.height / side)
  pen.translate(side / 2, side / 2)
  pen.lineCap = 'round'
  if (kind === 'crystal') {
    const radius = size / 2
    pen.beginPath()
    for (let k = 0; k < 6; k++) {
      pen.moveTo(0, 0)
      pen.lineTo(0, -radius)
      pen.moveTo(-radius*.22, -radius*.82)
      pen.lineTo(0, -radius*.56)
      pen.lineTo(radius*.22, -radius*.82)
      pen.rotate(Math.PI / 3)
    }
    pen.lineWidth = 1.8
    pen.strokeStyle = 'rgba(116,169,211,.24)'
    pen.shadowColor = 'rgba(93,153,207,.6)'
    pen.shadowBlur = 1.7 * density
    pen.stroke()
    pen.shadowBlur = 0
    pen.lineWidth = 1.12
    pen.strokeStyle = '#fff'
    pen.stroke()
  } else {
    const soft = kind === 'soft'
    const radius = size / 2
    const light = pen.createRadialGradient(0, 0, 0, 0, 0, radius*2.3)
    light.addColorStop(0, '#fff')
    light.addColorStop(soft ? .22 : .33, soft ? '#ffffffb5' : '#fff')
    light.addColorStop(soft ? .52 : .43, soft ? '#fcffff63' : '#f4faffee')
    light.addColorStop(soft ? .78 : .61, soft ? '#eaf6ff28' : '#8fbee438')
    light.addColorStop(1, '#a8cbf400')
    pen.fillStyle = light
    pen.fillRect(-side/2, -side/2, side, side)
  }
  return {image, side}
}

const random = seeded(2727)
const particles = Array.from({length: 158}, (_, i) => {
  const type = i % 12 === 0 ? 4 : i % 12 === 7 ? 5 : i % 11 === 4 ? 3 : i % 5 === 1 ? 2 : i % 3 === 0 ? 1 : 0
  return {
    type, u: (i*.61803399 + .077 + random()*.08) % 1, v: (i*.45947 + .212 + random()*.125)%1, phase: random() * 6.28,
    speed: 15 + random() * 13 + [0,9,15,23,12,7][type],
    amplitude: 7 + random() * 15, spin: (random() - .5) * .9,
  }
})

export function snowfall(canvas) {
  const ctx = canvas.getContext('2d')
  let width, height, count, density, sprites
  function fit() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    // Keep small flakes crisp on Retina without allocating a 3x full-screen buffer.
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    if (density !== ratio) {
      density = ratio
      sprites = [['point',2.55],['point',3.8],['point',5.45],['soft',9.2],['crystal',14.5],['crystal',10.5]]
        .map(([type, size]) => sprite(type, size, Math.max(2,density)))
    }
    const w = Math.round(width * ratio), h = Math.round(height * ratio)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    }
    count = Math.min(particles.length, Math.max(26, Math.round(width * height / (width < 600 ? 7900 : 11000))))
  }
  function draw(t) {
    ctx.clearRect(0, 0, width, height)
    const breeze = Math.sin(t*.29) * 13 + Math.sin(t*.64) * 5
    for (let i=0; i<count; i++) {
      const p = particles[i]
      const {image,side} = sprites[p.type]
      const y = (p.v*(height+36) + t*p.speed) % (height+36) - 18
      const x = p.u*width + breeze + Math.sin(t*.66+p.phase) * p.amplitude + Math.cos(.022*y+p.phase) * 3
      const alpha = .91 + .08 * Math.sin(t*.95+p.phase)
      ctx.globalAlpha = p.type === 3 ? alpha*.74 : alpha
      if (p.type >= 4) {
        ctx.save()
        ctx.translate(x,y)
        ctx.rotate(p.phase+t*p.spin)
        ctx.drawImage(image,-side/2,-side/2,side,side)
        ctx.restore()
      } else {
        ctx.drawImage(image,x-side/2,y-side/2,side,side)
      }
    }
  }
  return {fit,draw}
}

