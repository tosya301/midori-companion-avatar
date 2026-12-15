import { paintFrost, paintRidge, ridge, seeded } from './frost.js'
import { snowfall } from './snowfall.js'

const dock = document.getElementById('midoriInputDock')
const input = document.getElementById('midoriInput')
const snow = document.getElementById('snow')
const sky = snowfall(snow)
const reduce = matchMedia('(prefers-reduced-motion: reduce)')

function decoration(name) {
  const canvas = document.createElement('canvas')
  canvas.className = name
  canvas.setAttribute('aria-hidden', 'true')
  dock.prepend(canvas)
  return canvas.getContext('2d')
}

const ice = decoration('ice-pattern')
const bank = decoration('snow-drift')
const random = seeded(97)
const powder = Array.from({length: 19}, (_, index) => ({
  u: (.15 + index * .61803399) % 1, v: random(), phase: random() * 6.28,
  radius: .55 + random() * 1.03, speed: .115 + random() * .13
}))

let active = false, enabled = !reduce.matches, night = false
let width = 0, height = 0, profile = [], last = 0, time = 0
let tappedAt = -Infinity, origin = 0
function fit(ctx, density) {
  const {canvas} = ctx
  const w = canvas.clientWidth, h = canvas.clientHeight
  canvas.width = Math.round(w * density)
  canvas.height = Math.round(h * density)
  ctx.setTransform(density,0,0,density,0,0)
  return [w,h]
}
function refreshDock() {
  if (!active) return
  const density = Math.max(2, Math.min(3, window.devicePixelRatio || 1))
  const [w,h] = fit(ice, density)
  paintFrost(ice,w,h,night)
  ;[width,height] = fit(bank, density)
  profile = ridge(width)
  drawDock(performance.now())
}
const observer = new ResizeObserver(refreshDock)

function drawDock(now) {
  if (!width || !height) return
  bank.clearRect(0,0,width,height)
  const age = enabled && !reduce.matches ? (now - tappedAt) * .001 : Infinity
  const bottom = height - 1.8
  paintRidge(bank, profile, bottom, night, age, origin)
  if (!enabled) return
  const tint = night ? '179,220,255' : '111,164,230'
  function flurry(x,y,r,alpha) {
    bank.fillStyle = 'rgba(' + tint + ',' + alpha + ')'
    bank.beginPath()
    bank.arc(x,y,r,0,Math.PI*2)
    bank.fill()
  }
  const count = Math.min(powder.length, Math.round(width / 35))
  for (let i=0; i<count; i++) {
    const p = powder[i]
    const x = 17 + p.u * (width - 34) + Math.sin(time * .94 + p.phase) * 6.5
    const progress = (p.v + time*p.speed) % 1
    const y = (bottom-3)*progress
    const opacity = Math.min(1, progress*5, (1-progress)*16) * (.37 + .23 * p.radius)
    // Soften only the dust directly over the portrait.
    flurry(x,y,p.radius, opacity * (Math.abs(x-width/2) < width*.22 ? .48 : 1))
  }
  if (age >= 0 && age < .58) {
    const f = age/.58
    for (let i=0; i<6; i++) {
      const x = origin + (i-2.5) * (3+f*8)
      const y = bottom - 3 - Math.sin(f*Math.PI) * (6+(i*17)%11)
      flurry(x,y,.65+i%3*.29,.75*(1-f))
    }
  }
}

// Preserve Midori's native IME, reply, multi-line and submission handlers.
input.addEventListener('input', event => {
  if (!active || !enabled || event.isComposing || reduce.matches) return
  const now = performance.now()
  if (now - tappedAt < 125) return
  tappedAt = now
  origin = 33 + (input.selectionStart * 13) % Math.max(1,width-66)
})

function layout({outfit, night: dark}) {
  const wasActive = active
  night = dark
  active = outfit === 'xmas' && !document.documentElement.dataset.bg
  dock.classList.toggle('is-winter',active)
  snow.hidden = !active || !enabled
  if (!active) {
    observer.disconnect()
    last = 0
    tappedAt = -Infinity
    return
  }
  if (!wasActive) observer.observe(dock)
  if (!snow.hidden) {
    sky.fit()
    sky.draw(time)
  }
  refreshDock()
}

// Share the avatar clock. No extra RAF loop survives a model change.
function draw(now) {
  if (!active || !enabled || reduce.matches || now - last < 21) return
  time += last ? Math.min(.08,(now-last)*.001) : 0
  last = now
  if (!snow.hidden) sky.draw(time)
  if (!dock.classList.contains('gachikoi-dock-hidden') && document.body.dataset.view !== 'immersive') {
    drawDock(now)
  }
}

export const winter = {
  layout, draw,
  get enabled() { return enabled },
  set enabled(value) { enabled = Boolean(value) }
}

