<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

/*
 * The hero background is a circuit board grown fresh on every load.
 * An "AI" chip sits on the right; random walkers leave its pins and route
 * PCB-style traces (orthogonal and 45° only, never through each other) across
 * the board. Current pulses out of the chip along the traces, and traces near
 * the cursor light up and fire too. Under prefers-reduced-motion the board is
 * drawn once, fully grown, with no pulses.
 */
const canvas = ref<HTMLCanvasElement | null>(null)
let cleanup: (() => void) | null = null

type Pt = [number, number]
interface Trace {
  pts: Pt[] // vertices in px
  cum: number[] // cumulative length at each vertex
  len: number
  samples: Pt[] // one point per grid cell, for hover hit-tests
  chip: boolean
  hot: number
}
interface Pulse {
  tr: Trace
  d: number
  v: number
}
interface Flash {
  x: number
  y: number
  life: number
}

const G = 22
const DIRS: Pt[] = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
]
const WORDS = ['claude code', 'rag · pgvector', 'mcp · agents', 'node · nestjs', 'vue · react', 'aws · cloudflare']

onMounted(() => {
  const el = canvas.value
  if (!el) return
  const ctx = el.getContext('2d')
  if (!ctx) return

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const cache = document.createElement('canvas')
  const cctx = cache.getContext('2d')!

  let w = 0
  let h = 0
  let traces: Trace[] = []
  let chipTraces: Trace[] = []
  let otherTraces: Trace[] = []
  let chip: { x: number; y: number; s: number } | null = null
  let pulses: Pulse[] = []
  let flashes: Flash[] = []
  let glow = 0
  let born = 0
  let cached = false
  let visible = true
  let raf = 0
  let last = 0
  const mouse = { x: -9999, y: -9999 }

  const theme = { acc: '52, 224, 161', fg: '#f4f4f5', bg: '#0a0a0b', elev: '#121215', line: 'rgba(244,244,245,.16)', faint: '#71717a', sans: 'system-ui', mono: 'monospace', dark: true }
  function readTheme() {
    const cs = getComputedStyle(document.documentElement)
    const v = (n: string, f: string) => cs.getPropertyValue(n).trim() || f
    theme.acc = v('--canvas-particle', theme.acc)
    theme.fg = v('--fg', theme.fg)
    theme.bg = v('--bg', theme.bg)
    theme.elev = v('--elev', theme.elev)
    theme.line = v('--line-strong', theme.line)
    theme.faint = v('--faint', theme.faint)
    theme.sans = v('--font-sans', theme.sans)
    theme.mono = v('--font-mono', theme.mono)
    theme.dark = document.documentElement.dataset.theme !== 'light'
  }

  // ---------------------------------------------------------------- build
  function build() {
    const cols = Math.ceil(w / G) + 1
    const rows = Math.ceil(h / G) + 1
    const occ = new Set<string>()
    const key = (x: number, y: number) => `${x},${y}`
    const free = (x: number, y: number) => x >= -1 && y >= -1 && x <= cols && y <= rows && !occ.has(key(x, y))
    const px = (c: Pt): Pt => [c[0] * G, c[1] * G]

    traces = []
    chip = null
    const wide = w >= 900

    function walk(start: Pt, dir: number, maxLen: number, isChip: boolean, lead?: Pt) {
      let [x, y] = start
      if (!free(x, y)) return
      let d = dir
      const cells: Pt[] = [[x, y]]
      occ.add(key(x, y))
      for (let step = 0; step < maxLen; step++) {
        if (step > (isChip ? 2 : 1) && Math.random() < 0.2) d = (d + (Math.random() < 0.5 ? 1 : 7)) % 8
        let moved = false
        for (const td of [d, (d + 1) % 8, (d + 7) % 8]) {
          const [dx, dy] = DIRS[td]
          const nx = x + dx
          const ny = y + dy
          // a diagonal may not squeeze between two occupied cells (that's a crossing)
          if (!free(nx, ny) || (dx && dy && occ.has(key(x + dx, y)) && occ.has(key(x, y + dy)))) continue
          d = td
          x = nx
          y = ny
          occ.add(key(x, y))
          cells.push([x, y])
          moved = true
          break
        }
        if (!moved) break
      }
      if (cells.length < (isChip ? 3 : 4)) return
      // keep only the corners
      const pts: Pt[] = lead ? [lead] : []
      cells.forEach((c, i) => {
        if (i === 0 || i === cells.length - 1) return pts.push(px(c))
        const a = cells[i - 1]
        const b = cells[i + 1]
        if (c[0] - a[0] !== b[0] - c[0] || c[1] - a[1] !== b[1] - c[1]) pts.push(px(c))
      })
      const cum = [0]
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
      traces.push({ pts, cum, len: cum[cum.length - 1], samples: cells.map(px), chip: isChip, hot: 0 })
    }

    if (wide) {
      const n = 8
      const cx = Math.round((w * 0.76) / G)
      const cy = Math.round((h * 0.47) / G)
      const x0 = cx - n / 2
      const y0 = cy - n / 2
      for (let i = x0; i < x0 + n; i++) for (let j = y0; j < y0 + n; j++) occ.add(key(i, j))
      const left = (x0 - 0.5) * G
      const top = (y0 - 0.5) * G
      const s = n * G
      chip = { x: left, y: top, s }
      // pins on all four sides, interleaved so every side grows evenly
      const pins: { c: Pt; d: number; lead: Pt }[] = []
      for (let i = 0; i < n; i++) {
        pins.push({ c: [x0 + i, y0 - 1], d: 6, lead: [(x0 + i) * G, top] })
        pins.push({ c: [x0 + n, y0 + i], d: 0, lead: [left + s, (y0 + i) * G] })
        pins.push({ c: [x0 + n - 1 - i, y0 + n], d: 2, lead: [(x0 + n - 1 - i) * G, top + s] })
        pins.push({ c: [x0 - 1, y0 + n - 1 - i], d: 4, lead: [left, (y0 + n - 1 - i) * G] })
      }
      for (const p of pins) walk(p.c, p.d, 12 + Math.floor(Math.random() * 38), true, p.lead)
    } else {
      // small screens: current enters from the right edge
      for (let j = 2; j < rows; j += 2) walk([cols, j], 4, 6 + Math.floor(Math.random() * 18), true)
    }

    const seeds = Math.floor((cols * rows) / 38)
    for (let k = 0; k < seeds; k++) {
      walk(
        [Math.floor(Math.random() * cols), Math.floor(Math.random() * rows)],
        Math.floor(Math.random() * 8),
        3 + Math.floor(Math.random() * 12),
        false,
      )
    }
    chipTraces = traces.filter((t) => t.chip)
    otherTraces = traces.filter((t) => !t.chip)
    pulses = []
    flashes = []
  }

  // ---------------------------------------------------------------- draw helpers
  function pathOf(c: CanvasRenderingContext2D, t: Trace) {
    c.beginPath()
    c.moveTo(t.pts[0][0], t.pts[0][1])
    for (let i = 1; i < t.pts.length; i++) c.lineTo(t.pts[i][0], t.pts[i][1])
  }
  function pointAt(t: Trace, d: number): Pt {
    if (d <= 0) return t.pts[0]
    if (d >= t.len) return t.pts[t.pts.length - 1]
    let i = 1
    while (t.cum[i] < d) i++
    const a = t.pts[i - 1]
    const b = t.pts[i]
    const f = (d - t.cum[i - 1]) / (t.cum[i] - t.cum[i - 1])
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
  }
  function drawBoard(c: CanvasRenderingContext2D, progress: number) {
    c.lineCap = 'round'
    c.lineJoin = 'round'
    for (const t of traces) {
      const reveal = Math.min(1, Math.max(0, (progress - (t.chip ? 0 : 0.25)) / 0.75))
      if (reveal <= 0) continue
      c.strokeStyle = `rgba(${theme.acc}, ${t.chip ? (theme.dark ? 0.22 : 0.3) : theme.dark ? 0.1 : 0.14})`
      c.lineWidth = t.chip ? 1.4 : 1.1
      c.setLineDash(reveal < 1 ? [t.len * reveal, t.len] : [])
      pathOf(c, t)
      c.stroke()
      if (reveal >= 1) {
        const [ex, ey] = t.pts[t.pts.length - 1]
        c.setLineDash([])
        c.beginPath()
        c.arc(ex, ey, t.chip ? 2.6 : 2, 0, Math.PI * 2)
        c.fillStyle = theme.bg
        c.fill()
        c.stroke()
      }
    }
    c.setLineDash([])
  }
  function drawChip(now: number, alpha: number) {
    if (!chip) return
    const { x, y, s } = chip
    ctx!.save()
    ctx!.globalAlpha = alpha
    // halo
    const g = ctx!.createRadialGradient(x + s / 2, y + s / 2, s * 0.2, x + s / 2, y + s / 2, s * 1.4)
    g.addColorStop(0, `rgba(${theme.acc}, ${0.16 + glow * 0.18})`)
    g.addColorStop(1, `rgba(${theme.acc}, 0)`)
    ctx!.fillStyle = g
    ctx!.fillRect(x - s, y - s, s * 3, s * 3)
    // package
    ctx!.beginPath()
    ctx!.roundRect(x, y, s, s, 14)
    ctx!.fillStyle = theme.elev
    ctx!.fill()
    ctx!.strokeStyle = `rgba(${theme.acc}, ${0.35 + glow * 0.4})`
    ctx!.lineWidth = 1.2
    ctx!.stroke()
    // die
    const p = 12
    ctx!.beginPath()
    ctx!.roundRect(x + p, y + p, s - p * 2, s - p * 2, 8)
    ctx!.fillStyle = theme.bg
    ctx!.fill()
    ctx!.strokeStyle = theme.line
    ctx!.lineWidth = 1
    ctx!.stroke()
    // notch
    ctx!.beginPath()
    ctx!.arc(x + 7, y + 7, 2.4, 0, Math.PI * 2)
    ctx!.strokeStyle = theme.faint
    ctx!.stroke()
    // label
    ctx!.textAlign = 'left'
    ctx!.textBaseline = 'alphabetic'
    ctx!.fillStyle = `rgb(${theme.acc})`
    ctx!.font = `500 9px ${theme.mono}`
    ctx!.fillText('JP-26', x + p + 9, y + p + 17)
    ctx!.textAlign = 'center'
    ctx!.textBaseline = 'middle'
    ctx!.fillStyle = theme.fg
    ctx!.font = `600 ${Math.round(s * 0.27)}px ${theme.sans}`
    ctx!.fillText('AI', x + s / 2, y + s / 2 - 2)
    // cycling caption
    const word = WORDS[Math.floor(now / 1900) % WORDS.length]
    const phase = (now % 1900) / 1900
    const fade = Math.min(1, phase * 6, (1 - phase) * 6)
    ctx!.globalAlpha = alpha * fade
    ctx!.fillStyle = theme.faint
    ctx!.font = `500 9.5px ${theme.mono}`
    ctx!.fillText(word, x + s / 2, y + s - p - 15)
    ctx!.restore()
  }

  // ---------------------------------------------------------------- loop
  function spawn(t: Trace) {
    pulses.push({ tr: t, d: 0, v: 150 + Math.random() * 170 })
    if (t.chip && chip) glow = Math.min(1, glow + 0.25)
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame)
    if (!visible) return
    const dt = Math.min(0.05, (now - (last || now)) / 1000)
    last = now
    ctx!.clearRect(0, 0, w, h)

    const progress = reduce ? 1 : Math.min(1, (now - born) / 1700)
    if (progress < 1) {
      drawBoard(ctx!, progress)
    } else {
      if (!cached) {
        cctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        cctx.clearRect(0, 0, w, h)
        drawBoard(cctx, 1)
        cached = true
      }
      ctx!.drawImage(cache, 0, 0, w, h)
    }
    drawChip(now, Math.min(1, progress * 2.5))
    if (reduce || progress < 0.6) return

    // hover: traces near the cursor heat up
    const R2 = 120 * 120
    for (const t of traces) {
      let near = false
      if (mouse.x > -9000) {
        for (const s of t.samples) {
          const dx = s[0] - mouse.x
          const dy = s[1] - mouse.y
          if (dx * dx + dy * dy < R2) {
            near = true
            break
          }
        }
      }
      const target = near ? 1 : 0
      t.hot += (target - t.hot) * Math.min(1, dt * 8)
      if (t.hot > 0.02) {
        ctx!.strokeStyle = `rgba(${theme.acc}, ${t.hot * 0.7})`
        ctx!.lineWidth = 1.5
        pathOf(ctx!, t)
        ctx!.stroke()
        if (near && Math.random() < dt * 2.2) spawn(t)
      }
    }

    // ambient current
    if (chipTraces.length && Math.random() < dt * 7) spawn(chipTraces[Math.floor(Math.random() * chipTraces.length)])
    if (otherTraces.length && Math.random() < dt * 2) spawn(otherTraces[Math.floor(Math.random() * otherTraces.length)])
    glow = Math.max(0, glow - dt * 1.4)

    // pulses: bright head, fading tail
    ctx!.lineCap = 'round'
    const TAIL = 64
    const STEPS = 8
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i]
      p.d += p.v * dt
      for (let k = 0; k < STEPS; k++) {
        const a = pointAt(p.tr, p.d - (k * TAIL) / STEPS)
        const b = pointAt(p.tr, p.d - ((k + 1) * TAIL) / STEPS)
        ctx!.beginPath()
        ctx!.moveTo(a[0], a[1])
        ctx!.lineTo(b[0], b[1])
        ctx!.strokeStyle = `rgba(${theme.acc}, ${(1 - k / STEPS) * 0.95})`
        ctx!.lineWidth = 2.2 - k * 0.15
        ctx!.stroke()
      }
      const [hx, hy] = pointAt(p.tr, p.d)
      const hg = ctx!.createRadialGradient(hx, hy, 0, hx, hy, 9)
      hg.addColorStop(0, `rgba(${theme.acc}, 0.9)`)
      hg.addColorStop(1, `rgba(${theme.acc}, 0)`)
      ctx!.fillStyle = hg
      ctx!.fillRect(hx - 9, hy - 9, 18, 18)
      if (p.d - TAIL > p.tr.len) {
        pulses.splice(i, 1)
      } else if (p.d >= p.tr.len && p.d - p.v * dt < p.tr.len) {
        const [ex, ey] = p.tr.pts[p.tr.pts.length - 1]
        flashes.push({ x: ex, y: ey, life: 1 })
      }
    }
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i]
      f.life -= dt * 2.2
      if (f.life <= 0) {
        flashes.splice(i, 1)
        continue
      }
      ctx!.beginPath()
      ctx!.arc(f.x, f.y, 2.5 + (1 - f.life) * 9, 0, Math.PI * 2)
      ctx!.strokeStyle = `rgba(${theme.acc}, ${f.life * 0.8})`
      ctx!.lineWidth = 1.2
      ctx!.stroke()
    }
  }

  // ---------------------------------------------------------------- lifecycle
  function resize() {
    const rect = el!.getBoundingClientRect()
    if (Math.abs(rect.width - w) < 1 && Math.abs(rect.height - h) < 1 && traces.length) return
    w = rect.width
    h = rect.height
    for (const c of [el!, cache]) {
      c.width = w * dpr
      c.height = h * dpr
    }
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
    readTheme()
    build()
    cached = false
  }
  function onMove(e: PointerEvent) {
    const rect = el!.getBoundingClientRect()
    mouse.x = e.clientX - rect.left
    mouse.y = e.clientY - rect.top
  }
  function onLeave() {
    mouse.x = -9999
    mouse.y = -9999
  }

  resize()
  born = performance.now()
  raf = requestAnimationFrame(frame)

  const ro = new ResizeObserver(resize)
  ro.observe(el)
  const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting))
  io.observe(el)
  const mo = new MutationObserver(() => {
    readTheme()
    cached = false
  })
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  window.addEventListener('pointermove', onMove)
  document.addEventListener('pointerleave', onLeave)

  cleanup = () => {
    cancelAnimationFrame(raf)
    ro.disconnect()
    io.disconnect()
    mo.disconnect()
    window.removeEventListener('pointermove', onMove)
    document.removeEventListener('pointerleave', onLeave)
  }
})

onBeforeUnmount(() => cleanup?.())
</script>

<template>
  <canvas ref="canvas" class="hero-canvas" aria-hidden="true" />
</template>

<style scoped>
.hero-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  pointer-events: none;
  /* fade the board out under the copy on the left */
  mask-image: radial-gradient(ellipse 70% 85% at 72% 46%, #000 38%, transparent 85%);
}
@media (max-width: 900px) {
  .hero-canvas {
    mask-image: linear-gradient(270deg, #000 10%, transparent 75%);
    opacity: 0.8;
  }
}
</style>
