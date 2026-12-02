import { useEffect, useRef } from 'react'

interface BinaryTreeSceneProps {
  /** 递增该值可触发一次中心粒子爆发（供页面按钮使用）。 */
  burstKey: number
  ariaLabel: string
  className?: string
}

type Glyph = 0 | 1
type ColorIndex = 0 | 1 | 2

interface Column {
  x: number
  seed: number
  speed: number
  phase: number
}

interface Star {
  x: number
  y: number
  radius: number
  phase: number
  speed: number
  tint: ColorIndex
}

interface Ember {
  x: number
  y: number
  speed: number
  drift: number
  phase: number
  glyph: Glyph
  color: ColorIndex
  size: number
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  glyph: Glyph
  color: ColorIndex
  size: number
  rotation: number
  spin: number
}

interface Shockwave {
  x: number
  y: number
  life: number
  maxLife: number
}

interface Tier {
  top: number
  bottom: number
  maxHalf: number
}

interface Geometry {
  cx: number
  top: number
  crownBottom: number
  crownH: number
  baseHalf: number
  trunkTop: number
  trunkBottom: number
  trunkHalf: number
  tiers: Tier[]
  cellW: number
  cellH: number
  treeTop: number
  treeBottom: number
}

interface SceneApi {
  burst: (x?: number, y?: number) => void
}

const SPRITE_SIZE = 96
const SPRITE_FONT_SIZE = 46

// 四层三角树冠：每层从顶点展开到自己的底边，层与层之间留出视觉缺口。
const TIER_LAYOUT = [
  { start: 0, end: 0.25, width: 0.44 },
  { start: 0.22, end: 0.5, width: 0.66 },
  { start: 0.46, end: 0.75, width: 0.85 },
  { start: 0.7, end: 1, width: 1 },
]

const GLYPH_COLORS = [
  { core: '#ecfff5', glow: 'rgba(86, 255, 166, 0.95)' },
  { core: '#ecffff', glow: 'rgba(80, 230, 255, 0.95)' },
  { core: '#ffffff', glow: 'rgba(220, 255, 238, 0.95)' },
]

const LIGHT_COLORS = [
  { core: 'rgba(255, 255, 255, 1)', glow: 'rgba(96, 255, 178, 0.78)' },
  { core: 'rgba(240, 255, 255, 1)', glow: 'rgba(84, 232, 255, 0.75)' },
  { core: 'rgba(255, 253, 235, 1)', glow: 'rgba(255, 242, 190, 0.7)' },
]

/** 稳定伪随机：同一 (seed, row) 始终返回同一值，保证字符纹理在流动时不闪烁错乱。 */
function hash(seed: number, row: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(row, 0xc2b2ae35)
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d)
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function computeGeometry(width: number, height: number): Geometry {
  const cx = width / 2
  const top = Math.max(54, height * 0.09)
  let crownBottom = Math.min(height * 0.6, height - 240)
  if (crownBottom - top < 110) crownBottom = Math.min(height - 150, top + 160)
  const crownH = Math.max(90, crownBottom - top)
  const baseHalf = Math.max(48, Math.min(width * 0.34, crownH * 0.5))
  const cellW = Math.max(8.5, Math.min(16, (baseHalf * 2) / 36))
  const cellH = cellW * 1.24
  const tiers = TIER_LAYOUT.map((tier) => ({
    top: top + tier.start * crownH,
    bottom: top + tier.end * crownH,
    maxHalf: baseHalf * tier.width,
  }))
  const trunkTop = top + crownH * 0.965
  const trunkBottom = top + crownH + Math.max(22, height * 0.075)

  return {
    cx,
    top,
    crownBottom: top + crownH,
    crownH,
    baseHalf,
    trunkTop,
    trunkBottom,
    trunkHalf: baseHalf * 0.11,
    tiers,
    cellW,
    cellH,
    treeTop: top - cellH,
    treeBottom: trunkBottom + cellH,
  }
}

/** 返回指定高度处的树形半宽；树冠各层取并集，树干单独计算。 */
function halfWidthAt(g: Geometry, y: number): number {
  let half = 0
  for (const tier of g.tiers) {
    if (y >= tier.top && y <= tier.bottom) {
      const progress = (y - tier.top) / Math.max(1, tier.bottom - tier.top)
      half = Math.max(half, tier.maxHalf * progress)
    }
  }
  if (y >= g.trunkTop && y <= g.trunkBottom) half = Math.max(half, g.trunkHalf)
  return half
}

function isInside(g: Geometry, x: number, y: number): boolean {
  return Math.abs(x - g.cx) <= halfWidthAt(g, y) + g.cellW * 0.08
}

function createGlyphSprites(): HTMLCanvasElement[][] {
  const sprites: HTMLCanvasElement[][] = []
  for (const color of GLYPH_COLORS) {
    const pair: HTMLCanvasElement[] = []
    for (const glyph of ['0', '1']) {
      const sprite = document.createElement('canvas')
      sprite.width = SPRITE_SIZE
      sprite.height = SPRITE_SIZE
      const g = sprite.getContext('2d')
      if (!g) continue
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = `700 ${SPRITE_FONT_SIZE}px "SFMono-Regular", "Cascadia Code", Consolas, "Liberation Mono", monospace`
      g.shadowColor = color.glow
      g.shadowBlur = 22
      g.fillStyle = color.glow
      g.fillText(glyph, SPRITE_SIZE / 2, SPRITE_SIZE / 2 + 2)
      g.shadowBlur = 6
      g.fillStyle = color.core
      g.fillText(glyph, SPRITE_SIZE / 2, SPRITE_SIZE / 2 + 2)
      pair.push(sprite)
    }
    sprites.push(pair)
  }
  return sprites
}

function createLightSprites(): HTMLCanvasElement[] {
  return LIGHT_COLORS.map((color) => {
    const sprite = document.createElement('canvas')
    sprite.width = 64
    sprite.height = 64
    const g = sprite.getContext('2d')
    if (g) {
      const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32)
      gradient.addColorStop(0, color.core)
      gradient.addColorStop(0.18, color.glow)
      gradient.addColorStop(1, 'rgba(0, 0, 0, 0)')
      g.fillStyle = gradient
      g.fillRect(0, 0, 64, 64)
    }
    return sprite
  })
}

export function BinaryTreeScene({ burstKey, ariaLabel, className }: BinaryTreeSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const burstApiRef = useRef<SceneApi['burst'] | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const host = canvas.parentElement
    if (!host) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const motionScale = reducedMotion ? 0.15 : 1
    const glyphSprites = createGlyphSprites()
    const lightSprites = createLightSprites()

    let width = 0
    let height = 0
    let geometry: Geometry | null = null
    let columns: Column[] = []
    let stars: Star[] = []
    let embers: Ember[] = []
    const particles: Particle[] = []
    const shockwaves: Shockwave[] = []
    let backgroundColumns: Column[] = []
    let backgroundGradient: CanvasGradient | null = null
    let floorGlow: CanvasGradient | null = null
    let raf = 0
    let lastTime = 0
    let pulse = 0
    const pointer = { x: 0, y: 0, active: false }

    const drawGlyph = (glyph: Glyph, color: ColorIndex, x: number, y: number, size: number, alpha: number) => {
      if (alpha <= 0.02) return
      const sprite = glyphSprites[color]?.[glyph]
      if (!sprite) return
      const dest = size * 2.8
      ctx.globalAlpha = Math.min(1, alpha)
      ctx.drawImage(sprite, x - dest / 2, y - dest / 2, dest, dest)
    }

    const drawLight = (x: number, y: number, radius: number, color: ColorIndex, alpha: number) => {
      const sprite = lightSprites[color]
      if (!sprite) return
      const dest = radius * 5.2
      ctx.globalAlpha = Math.min(1, alpha)
      ctx.drawImage(sprite, x - dest / 2, y - dest / 2, dest, dest)
    }

    const rebuildScene = () => {
      const rect = host.getBoundingClientRect()
      width = Math.max(320, rect.width)
      height = Math.max(320, rect.height)
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      const g = computeGeometry(width, height)
      geometry = g

      const baseLeft = g.cx - g.baseHalf
      const columnCount = Math.floor((g.baseHalf * 2) / g.cellW) + 1
      columns = Array.from({ length: columnCount }, (_, index) => ({
        x: baseLeft + index * g.cellW + g.cellW / 2,
        seed: (index + 1) * 7919 + Math.floor(Math.random() * 1000),
        speed: 10 + Math.random() * 26,
        phase: Math.random(),
      }))

      const starCount = Math.max(40, Math.min(120, Math.round((width * height) / 12000)))
      stars = Array.from({ length: starCount }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: 0.6 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 1.8,
        tint: (Math.floor(Math.random() * 3) as ColorIndex),
      }))

      embers = Array.from({ length: 22 }, () => ({
        x: g.cx + (Math.random() - 0.5) * g.baseHalf * 1.8,
        y: g.top + Math.random() * (g.trunkBottom - g.top),
        speed: 4 + Math.random() * 12,
        drift: 3 + Math.random() * 9,
        phase: Math.random() * Math.PI * 2,
        glyph: (Math.random() < 0.5 ? 0 : 1) as Glyph,
        color: (Math.floor(Math.random() * 3) as ColorIndex),
        size: g.cellW * (0.55 + Math.random() * 0.5),
      }))

      backgroundColumns = Array.from({ length: 14 }, () => ({
        x: Math.random() * width,
        seed: Math.floor(Math.random() * 100000),
        speed: 16 + Math.random() * 36,
        phase: Math.random(),
      }))

      backgroundGradient = ctx.createLinearGradient(0, 0, 0, height)
      backgroundGradient.addColorStop(0, '#02070b')
      backgroundGradient.addColorStop(0.55, '#031015')
      backgroundGradient.addColorStop(1, '#04181a')

      floorGlow = ctx.createRadialGradient(g.cx, g.crownBottom, 0, g.cx, g.crownBottom, Math.max(width, height) * 0.55)
      floorGlow.addColorStop(0, 'rgba(24, 140, 105, 0.2)')
      floorGlow.addColorStop(0.45, 'rgba(12, 90, 95, 0.1)')
      floorGlow.addColorStop(1, 'rgba(0, 0, 0, 0)')
    }

    const drawBackground = (g: Geometry, time: number) => {
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
      ctx.fillStyle = backgroundGradient ?? '#030a0e'
      ctx.fillRect(0, 0, width, height)
      if (floorGlow) {
        ctx.fillStyle = floorGlow
        ctx.fillRect(0, 0, width, height)
      }

      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (const star of stars) {
        const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * star.speed + star.phase))
        ctx.globalAlpha = twinkle * 0.8
        ctx.fillStyle = star.tint === 1 ? '#8ff4ff' : star.tint === 2 ? '#f2fff8' : '#9dffd0'
        ctx.fillRect(star.x, star.y, star.radius, star.radius)
      }

      const treeLeft = g.cx - g.baseHalf - g.cellW * 2
      const treeRight = g.cx + g.baseHalf + g.cellW * 2
      for (const column of backgroundColumns) {
        if (column.x > treeLeft && column.x < treeRight) continue
        const range = height + 140
        const head = ((time * column.speed * motionScale + column.phase * range) % range) - 70
        for (let index = 0; index < 9; index += 1) {
          const y = head - index * 18
          if (y < -20 || y > height + 20) continue
          const h = hash(column.seed, index + Math.floor(time * column.speed * 0.04))
          drawGlyph((h < 0.5 ? 0 : 1) as Glyph, h < 0.8 ? 0 : 1, column.x, y, g.cellW * 0.8, 0.11 * (1 - index / 9))
        }
      }
      ctx.restore()
    }

    const drawTiers = (g: Geometry) => {
      ctx.save()
      ctx.globalCompositeOperation = 'source-over'
      for (const tier of g.tiers) {
        ctx.beginPath()
        ctx.moveTo(g.cx, tier.top)
        ctx.lineTo(g.cx - tier.maxHalf, tier.bottom)
        ctx.lineTo(g.cx + tier.maxHalf, tier.bottom)
        ctx.closePath()
        ctx.fillStyle = 'rgba(22, 92, 74, 0.08)'
        ctx.fill()
        ctx.lineWidth = 1.4
        ctx.strokeStyle = 'rgba(96, 240, 255, 0.3)'
        ctx.shadowColor = 'rgba(80, 240, 255, 0.35)'
        ctx.shadowBlur = 8
        ctx.stroke()
        ctx.shadowBlur = 0

        ctx.beginPath()
        ctx.moveTo(g.cx - tier.maxHalf, tier.bottom)
        ctx.lineTo(g.cx + tier.maxHalf, tier.bottom)
        ctx.lineWidth = 1.8
        ctx.strokeStyle = 'rgba(140, 255, 210, 0.5)'
        ctx.shadowColor = 'rgba(120, 255, 200, 0.6)'
        ctx.shadowBlur = 12
        ctx.stroke()
        ctx.shadowBlur = 0
      }

      ctx.beginPath()
      ctx.moveTo(g.cx - g.trunkHalf, g.trunkTop)
      ctx.lineTo(g.cx - g.trunkHalf, g.trunkBottom)
      ctx.moveTo(g.cx + g.trunkHalf, g.trunkTop)
      ctx.lineTo(g.cx + g.trunkHalf, g.trunkBottom)
      ctx.strokeStyle = 'rgba(96, 240, 255, 0.1)'
      ctx.stroke()
      ctx.restore()
    }

    const drawTree = (g: Geometry, time: number) => {
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      const range = g.treeBottom - g.treeTop
      const pointerRadiusSq = 96 * 96

      for (const column of columns) {
        const head = g.treeTop + ((column.phase * range + time * column.speed * motionScale) % range)
        for (let y = g.treeTop + g.cellH * 0.5; y <= g.treeBottom; y += g.cellH) {
          if (!isInside(g, column.x, y)) continue
          const virtualRow = Math.floor((y - g.treeTop - time * column.speed * motionScale) / g.cellH)
          const h = hash(column.seed, virtualRow)
          const glyph: Glyph = h < 0.5 ? 0 : 1
          const color: ColorIndex = h < 0.68 ? 0 : h < 0.9 ? 1 : 2
          const twinkle = 0.5 + 0.5 * Math.sin(time * 2.1 + h * Math.PI * 2)
          let alpha = 0.22 + 0.24 * twinkle

          const behind = head - y
          if (behind >= 0) {
            alpha = Math.max(alpha, Math.max(0, 1 - behind / (g.cellH * 9)) * 0.95)
          } else if (behind > -g.cellH * 2.5) {
            alpha = Math.max(alpha, 0.92)
          }

          if (pointer.active) {
            const dx = column.x - pointer.x
            const dy = y - pointer.y
            const distSq = dx * dx + dy * dy
            if (distSq < pointerRadiusSq) {
              alpha = Math.min(1, alpha + (1 - Math.sqrt(distSq) / 96) * 0.55)
            }
          }

          alpha = Math.min(1, alpha + pulse * 0.4)
          drawGlyph(glyph, behind > -g.cellH * 2.5 ? 2 : color, column.x, y, g.cellW, alpha)
        }
      }
      ctx.restore()
    }

    const drawGarland = (g: Geometry, time: number) => {
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (let tierIndex = 0; tierIndex < g.tiers.length; tierIndex += 1) {
        const tier = g.tiers[tierIndex]
        const count = 8 + tierIndex * 3
        const span = tier.maxHalf * 2
        for (let index = 0; index < count; index += 1) {
          const x = g.cx - tier.maxHalf + ((index + 0.5) / count) * span
          const phase = index * 0.65 + tierIndex * 1.3
          const alpha = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(time * 2.3 - phase))
          const color = ((index + tierIndex) % 3) as ColorIndex
          drawLight(x, tier.bottom, 2.6 + alpha * 2, color, alpha)
        }

        const progress = (time * 0.18 * (1 + tierIndex * 0.06) + tierIndex * 0.27) % 1
        const runnerX = g.cx - tier.maxHalf + progress * span
        for (let index = 0; index < 5; index += 1) {
          const x = runnerX - index * 7
          if (x < g.cx - tier.maxHalf) continue
          drawLight(x, tier.bottom, 3.6 - index * 0.5, index === 0 ? 2 : 1, (1 - index / 5) * 0.85)
        }
      }
      ctx.restore()
    }

    const drawStar = (g: Geometry, time: number) => {
      const cx = g.cx
      const cy = g.top - g.cellH * 0.4
      const size = Math.min(30, Math.max(18, g.baseHalf * 0.16))
      const breathe = 0.88 + 0.12 * Math.sin(time * 2.1) + pulse * 0.25

      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 5)
      halo.addColorStop(0, 'rgba(180, 255, 225, 0.32)')
      halo.addColorStop(0.35, 'rgba(90, 240, 200, 0.12)')
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = halo
      ctx.fillRect(cx - size * 5, cy - size * 5, size * 10, size * 10)

      ctx.translate(cx, cy)
      ctx.rotate(Math.sin(time * 0.6) * 0.12)
      ctx.beginPath()
      const outer = size * breathe
      const inner = size * 0.28
      for (let index = 0; index < 8; index += 1) {
        const radius = index % 2 === 0 ? outer : inner
        const angle = (index / 8) * Math.PI * 2 - Math.PI / 2
        const x = Math.cos(angle) * radius
        const y = Math.sin(angle) * radius
        if (index === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.closePath()
      ctx.shadowColor = '#8dffcf'
      ctx.shadowBlur = 28
      ctx.fillStyle = '#f4fffb'
      ctx.fill()
      ctx.restore()

      ctx.save()
      ctx.fillStyle = '#0a3d2e'
      ctx.font = `800 ${Math.max(9, size * 0.7)}px "SFMono-Regular", Consolas, monospace`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('1', cx, cy + 1)
      ctx.restore()

      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (let index = 0; index < 6; index += 1) {
        const angle = time * 0.42 + index * (Math.PI / 3)
        const radius = size * 2.2 + Math.sin(time * 1.7 + index) * 2.5
        const x = cx + Math.cos(angle) * radius
        const y = cy + Math.sin(angle) * radius * 0.75
        const glyph: Glyph = index % 2 === 0 ? 0 : 1
        const color: ColorIndex = index % 3 === 0 ? 1 : 0
        drawGlyph(glyph, color, x, y, g.cellW * 1.05, 0.42 + 0.28 * (0.5 + 0.5 * Math.sin(time * 2 + index)))
      }
      ctx.restore()
    }

    const drawEmbers = (g: Geometry, time: number, dt: number) => {
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (const ember of embers) {
        ember.y -= ember.speed * dt * motionScale
        ember.x += Math.sin(time * 0.8 + ember.phase) * ember.drift * dt * motionScale
        if (ember.y < g.top - 20) {
          ember.y = g.trunkBottom + Math.random() * 20
          ember.x = g.cx + (Math.random() - 0.5) * g.baseHalf * 1.6
        }
        const alpha = 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(time * 2.2 + ember.phase))
        drawGlyph(ember.glyph, ember.color, ember.x, ember.y, ember.size, alpha)
      }
      ctx.restore()
    }

    const updateParticles = (dt: number) => {
      for (let index = particles.length - 1; index >= 0; index -= 1) {
        const particle = particles[index]
        particle.life -= dt
        if (particle.life <= 0) {
          particles.splice(index, 1)
          continue
        }
        particle.vy += 46 * dt
        particle.vx *= 0.988
        particle.x += particle.vx * dt
        particle.y += particle.vy * dt
        particle.rotation += particle.spin * dt
      }

      for (let index = shockwaves.length - 1; index >= 0; index -= 1) {
        shockwaves[index].life -= dt
        if (shockwaves[index].life <= 0) shockwaves.splice(index, 1)
      }
    }

    const drawParticles = () => {
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (const particle of particles) {
        const sprite = glyphSprites[particle.color]?.[particle.glyph]
        if (!sprite) continue
        const dest = particle.size * 3.2
        ctx.save()
        ctx.translate(particle.x, particle.y)
        ctx.rotate(particle.rotation)
        ctx.globalAlpha = Math.min(1, (particle.life / particle.maxLife) * 1.5)
        ctx.drawImage(sprite, -dest / 2, -dest / 2, dest, dest)
        ctx.restore()
      }
      ctx.restore()
    }

    const drawShockwaves = () => {
      if (shockwaves.length === 0) return
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (const wave of shockwaves) {
        const progress = 1 - wave.life / wave.maxLife
        const radius = 12 + progress * 128
        ctx.globalAlpha = (1 - progress) * 0.55
        ctx.lineWidth = 2.6 * (1 - progress) + 0.6
        ctx.strokeStyle = 'rgba(150, 255, 225, 0.95)'
        ctx.shadowColor = '#8dffcf'
        ctx.shadowBlur = 18
        ctx.beginPath()
        ctx.arc(wave.x, wave.y, radius, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.restore()
    }

    const spawnBurst = (x?: number, y?: number) => {
      const g = geometry
      if (!g) return
      const originX = x ?? g.cx
      const originY = y ?? g.top + g.crownH * 0.52
      const count = reducedMotion ? 16 : 36
      for (let index = 0; index < count; index += 1) {
        const angle = Math.random() * Math.PI * 2
        const speed = 50 + Math.random() * 190
        const life = 0.7 + Math.random() * 0.9
        const glyph: Glyph = Math.random() < 0.5 ? 0 : 1
        const color = (Math.floor(Math.random() * 3) as ColorIndex)
        particles.push({
          x: originX + (Math.random() - 0.5) * 10,
          y: originY + (Math.random() - 0.5) * 10,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 40,
          life,
          maxLife: life,
          glyph,
          color,
          size: g.cellW * (1.1 + Math.random() * 1.1),
          rotation: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 10,
        })
      }
      if (particles.length > 260) particles.splice(0, particles.length - 260)
      shockwaves.push({ x: originX, y: originY, life: 0.55, maxLife: 0.55 })
      pulse = 1
    }

    const drawPointerGlow = () => {
      if (!pointer.active) return
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      const gradient = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 110)
      gradient.addColorStop(0, 'rgba(140, 255, 210, 0.12)')
      gradient.addColorStop(0.45, 'rgba(80, 230, 255, 0.05)')
      gradient.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = gradient
      ctx.fillRect(pointer.x - 110, pointer.y - 110, 220, 220)
      ctx.restore()
    }

    const draw = (time: number, dt: number) => {
      const g = geometry
      if (!g) return
      drawBackground(g, time)
      drawTiers(g)
      drawTree(g, time)
      drawGarland(g, time)
      drawStar(g, time)
      drawEmbers(g, time, dt)
      updateParticles(dt)
      drawParticles()
      drawShockwaves()
      drawPointerGlow()
      pulse *= Math.exp(-dt * 2.4)
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    }

    const handleResize = () => rebuildScene()
    const handlePointerMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      pointer.x = event.clientX - rect.left
      pointer.y = event.clientY - rect.top
      pointer.active = true
    }
    const handlePointerLeave = () => {
      pointer.active = false
    }
    const handlePointerDown = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      pointer.x = event.clientX - rect.left
      pointer.y = event.clientY - rect.top
      pointer.active = true
      spawnBurst(pointer.x, pointer.y)
    }

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      if (!geometry) return
      const dt = lastTime === 0 ? 0.016 : Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now
      if (!document.hidden) draw(now / 1000, dt)
    }

    burstApiRef.current = (x, y) => spawnBurst(x, y)
    rebuildScene()
    lastTime = performance.now()
    raf = requestAnimationFrame(loop)

    const observer = new ResizeObserver(handleResize)
    observer.observe(host)
    window.addEventListener('resize', handleResize)
    canvas.addEventListener('pointermove', handlePointerMove, { passive: true })
    canvas.addEventListener('pointerleave', handlePointerLeave)
    canvas.addEventListener('pointercancel', handlePointerLeave)
    canvas.addEventListener('pointerdown', handlePointerDown, { passive: true })

    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      window.removeEventListener('resize', handleResize)
      canvas.removeEventListener('pointermove', handlePointerMove)
      canvas.removeEventListener('pointerleave', handlePointerLeave)
      canvas.removeEventListener('pointercancel', handlePointerLeave)
      canvas.removeEventListener('pointerdown', handlePointerDown)
      burstApiRef.current = null
    }
  }, [])

  useEffect(() => {
    if (burstKey > 0) burstApiRef.current?.()
  }, [burstKey])

  return (
    <canvas
      ref={canvasRef}
      className={className}
      role="img"
      aria-label={ariaLabel}
    />
  )
}
