// The crystalline branches stay anchored to two corners as the editor grows.
export function paintFrost(ctx, width, height, night) {
  const ink = night ? '170,213,255' : '94,155,216'
  function corner(right) {
    const random = seeded(right ? 144 : 3210)
    const reach = right ? Math.min(158, width * .31) : Math.min(78, width * .18)
    const depth = Math.min(height * (right ? 1.16 : .83), right ? 90 : 49)
    ctx.save()
    ctx.globalAlpha = night ? .87 : .79
    ctx.translate(right ? width : 0, right ? 0 : height)
    ctx.scale(right ? -1 : 1, right ? 1 : -1)
    // Edge tint and scattered fine grains taper out before reaching the text.
    ctx.save()
    ctx.scale(reach, depth)
    const haze = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    haze.addColorStop(0, 'rgba(' + ink + ',.17)')
    haze.addColorStop(.46, 'rgba(' + ink + ',.068)')
    haze.addColorStop(1, 'rgba(' + ink + ',0)')
    ctx.fillStyle = haze
    ctx.fillRect(0, 0, 1, 1)
    ctx.restore()
    for (let i = 0; i < (right ? 510 : 180); i++) {
      const x = random(), y = random() ** 1.22
      const s = 1 - Math.hypot(x, y * .86)
      if (s < 0) continue
      ctx.fillStyle = 'rgba(' + ink + ',' + (.12 + random() * .57) * s ** .85 + ')'
      ctx.beginPath()
      ctx.arc(x * reach, y * depth, .18 + .7 * random() ** 1.35, 0, Math.PI * 2)
      ctx.fill()
    }

    // Use short, irregular spurs on the six primary axes of the ice.
    function twig(x, y, angle, length, order, opacity) {
      const dx = Math.cos(angle) * length, dy = Math.sin(angle) * length
      ctx.strokeStyle = 'rgba(' + ink + ',' + opacity + ')'
      ctx.lineWidth = order === 2 ? .76 : order === 1 ? .55 : .39
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + dx, y + dy)
      ctx.stroke()
      if (!order || length < 1.4) return
      const count = order === 2 ? 4 : 2
      for (let j = 1; j <= count; j++) {
        const at = .16 + .71 * j / count
        for (const sign of [-1, 1]) {
          const size = length * (.11 + .28 * random()) * (1.26 - j * .14)
          twig(x + dx * at, y + dy * at, angle + sign * (.91 + .18 * random()), size, order - 1, opacity * .8)
        }
      }
    }
    const clusters = right
      ? [[11,2,22,.44],[1,14,17,.36],[30,-6,23,.26],[49,-3,15,.23],[69,-2,12,.18],[96,-3,12,.12],[6,34,8,.16]]
      : [[9,1,16,.34],[1,9,14,.29],[26,-3,10,.22],[49,0,7,.16]]
    const scale = Math.min(1, reach / (right ? 135 : 70))
    for (const [x,y,size,strength] of clusters) {
      const axis = random() * 2
      for (let arm = 0; arm < 6; arm++) {
        twig(x*scale, y*scale, axis + arm * Math.PI / 3, size * scale * (.77 + .32 * random()), 2, strength)
      }
    }
    ctx.restore()
  }
  corner(false)
  corner(true)
}

export function seeded(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// A thin, uneven cap of snow, with tapered ends that follow the field radius.
export function ridge(width) {
  const random = seeded(4414)
  return Array.from({length: Math.max(0, width - 17)}, (_, i) => {
    const x = i + 9
    const edge = Math.min(1, i/14, (width - x - 9)/14)
    const thickness = 2.76 + .38 * Math.sin(x*.043+2) + .29 * Math.sin(x*.119)
      + .16 * Math.sin(x*.32) + .14 * Math.sin(x*.71) + .18 * random()
    return {x, edge, level: thickness * Math.sqrt(Math.max(0, edge))}
  })
}

export function paintRidge(ctx, profile, bottom, night, age, origin) {
  if (!profile.length) return
  const lift = age >= 0 && age < .65 ? 1.65 * Math.sin(age * 19) * Math.exp(-age * 4.6) : 0
  ctx.beginPath()
  for (const {x, edge, level} of profile) {
    const dx = Math.abs(x - origin)
    const tap = lift && lift * Math.exp(-dx / 68) * Math.cos(dx*.077-age*10)
    ctx.lineTo(x, bottom - level - edge * tap + (1-edge) * 1.12)
  }
  const colour = ctx.createLinearGradient(0, bottom - 4, 0, bottom)
  colour.addColorStop(0, night ? '#a5d6fc' : '#abcff7')
  colour.addColorStop(1, night ? '#638cb9' : '#c8e2ff')
  ctx.strokeStyle = night ? '#c6e6ff' : '#8ebcf0'
  ctx.lineWidth = .66
  ctx.stroke()
  ctx.lineTo(profile.at(-1).x, bottom + 1.12)
  ctx.lineTo(profile[0].x, bottom + 1.12)
  ctx.closePath()
  ctx.fillStyle = colour
  ctx.fill()
}

