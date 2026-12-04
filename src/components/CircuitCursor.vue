<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

/*
 * A probe for the circuit theme. A via-shaped dot sits exactly on the pointer
 * and a targeting ring follows with a little inertia; over anything clickable
 * the ring becomes a bracketed pad. Movement leaves a PCB trace (45° and 90°
 * only) that fades out, and a click throws sparks along the eight directions.
 * Only for a precise hover pointer, and off under prefers-reduced-motion.
 */
const enabled = ref(false)
const dot = ref<HTMLElement | null>(null)
const ring = ref<HTMLElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const hovering = ref(false)
const pressed = ref(false)
const shown = ref(false)

let cleanup: (() => void) | null = null

onMounted(() => {
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!fine || reduce) return
  enabled.value = true
  document.documentElement.classList.add('has-probe')

  nextTick(() => {
    const cv = canvas.value!
    const ctx = cv.getContext('2d')!
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    let w = 0
    let h = 0
    function resize() {
      w = window.innerWidth
      h = window.innerHeight
      cv.width = w * dpr
      cv.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()

    let acc = '52, 224, 161'
    const readTheme = () => {
      acc = getComputedStyle(document.documentElement).getPropertyValue('--canvas-particle').trim() || acc
    }
    readTheme()
    const mo = new MutationObserver(readTheme)
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })

    const G = 14
    const pos = { x: -100, y: -100 }
    const ringPos = { x: -100, y: -100 }
    // trail: grid cells visited, each with its birth time
    const trail: { x: number; y: number; t: number }[] = []
    let lastCell = ''
    const sparks: { x: number; y: number; t: number }[] = []
    let raf = 0

    function onMove(e: PointerEvent) {
      if (e.pointerType !== 'mouse') return
      pos.x = e.clientX
      pos.y = e.clientY
      if (!shown.value) {
        shown.value = true
        ringPos.x = pos.x
        ringPos.y = pos.y
      }
      const cx = Math.round(pos.x / G)
      const cy = Math.round(pos.y / G)
      const k = `${cx},${cy}`
      if (k !== lastCell) {
        lastCell = k
        trail.push({ x: cx * G, y: cy * G, t: performance.now() })
        if (trail.length > 60) trail.shift()
      }
    }
    function onOver(e: PointerEvent) {
      const t = e.target as Element | null
      hovering.value = !!t?.closest('a, button, [role="button"], [tabindex]:not([tabindex="-1"]), summary, label')
    }
    function onDown() {
      pressed.value = true
      sparks.push({ x: pos.x, y: pos.y, t: performance.now() })
    }
    function onUp() {
      pressed.value = false
    }
    function onLeave() {
      shown.value = false
    }

    const LIFE = 650
    function frame(now: number) {
      raf = requestAnimationFrame(frame)
      ringPos.x += (pos.x - ringPos.x) * 0.2
      ringPos.y += (pos.y - ringPos.y) * 0.2
      if (dot.value) dot.value.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`
      if (ring.value) ring.value.style.transform = `translate3d(${ringPos.x}px, ${ringPos.y}px, 0)`

      ctx.clearRect(0, 0, w, h)
      while (trail.length && now - trail[0].t > LIFE) trail.shift()

      // trace: route each hop diagonal-first, then straight, like a PCB router
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1]
        const b = trail[i]
        const life = 1 - (now - b.t) / LIFE
        if (life <= 0) continue
        const dx = b.x - a.x
        const dy = b.y - a.y
        const diag = Math.min(Math.abs(dx), Math.abs(dy))
        const mx = a.x + Math.sign(dx) * diag
        const my = a.y + Math.sign(dy) * diag
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(mx, my)
        ctx.lineTo(b.x, b.y)
        ctx.strokeStyle = `rgba(${acc}, ${life * 0.55})`
        ctx.lineWidth = 1.6
        ctx.stroke()
      }
      // a solder pad where the trace starts fading
      if (trail.length > 2) {
        const tail = trail[0]
        const life = 1 - (now - tail.t) / LIFE
        ctx.beginPath()
        ctx.arc(tail.x, tail.y, 2.4, 0, Math.PI * 2)
        ctx.strokeStyle = `rgba(${acc}, ${life * 0.6})`
        ctx.lineWidth = 1.2
        ctx.stroke()
      }

      // sparks: eight short traces shoot out and fade
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i]
        const p = (now - s.t) / 520
        if (p >= 1) {
          sparks.splice(i, 1)
          continue
        }
        const ease = 1 - Math.pow(1 - p, 3)
        for (let d = 0; d < 8; d++) {
          const ang = (d * Math.PI) / 4
          const r0 = 8 + ease * 16
          const r1 = 8 + ease * 34
          const ux = Math.cos(ang)
          const uy = Math.sin(ang)
          ctx.beginPath()
          ctx.moveTo(s.x + ux * r0, s.y + uy * r0)
          ctx.lineTo(s.x + ux * r1, s.y + uy * r1)
          ctx.strokeStyle = `rgba(${acc}, ${(1 - p) * 0.9})`
          ctx.lineWidth = 1.6
          ctx.stroke()
          ctx.beginPath()
          ctx.arc(s.x + ux * r1, s.y + uy * r1, 1.8, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(${acc}, ${1 - p})`
          ctx.fill()
        }
      }
    }
    raf = requestAnimationFrame(frame)

    window.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('pointerover', onOver, { passive: true })
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('pointerup', onUp)
    document.documentElement.addEventListener('pointerleave', onLeave)
    window.addEventListener('resize', resize)

    cleanup = () => {
      cancelAnimationFrame(raf)
      mo.disconnect()
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerover', onOver)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      window.removeEventListener('resize', resize)
    }
  })
})

onBeforeUnmount(() => {
  cleanup?.()
  document.documentElement.classList.remove('has-probe')
})
</script>

<template>
  <div v-if="enabled" class="probe" :class="{ shown, hovering, pressed }" aria-hidden="true">
    <canvas ref="canvas" class="probe-trail" />
    <div ref="ring" class="probe-ring">
      <span class="probe-target">
        <i class="tick t"></i><i class="tick r"></i><i class="tick b"></i><i class="tick l"></i>
        <i class="corner tl"></i><i class="corner tr"></i><i class="corner bl"></i><i class="corner br"></i>
      </span>
    </div>
    <div ref="dot" class="probe-dot"><span></span></div>
  </div>
</template>

<style>
/* the probe replaces the system pointer while it is active */
html.has-probe,
html.has-probe * {
  cursor: none !important;
}
</style>

<style scoped>
.probe {
  position: fixed;
  inset: 0;
  z-index: 9999;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.25s;
}
.probe.shown {
  opacity: 1;
}
.probe-trail {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.probe-dot,
.probe-ring {
  position: absolute;
  top: 0;
  left: 0;
  will-change: transform;
}
.probe-dot span {
  position: absolute;
  width: 7px;
  height: 7px;
  left: -3.5px;
  top: -3.5px;
  border-radius: 1.5px;
  background: var(--accent);
  transform: rotate(45deg);
  box-shadow: 0 0 10px var(--accent), 0 0 0 2px var(--bg);
  transition: transform 0.2s var(--ease);
}
.pressed .probe-dot span {
  transform: rotate(45deg) scale(0.6);
}

.probe-target {
  --s: 34px;
  position: absolute;
  width: var(--s);
  height: var(--s);
  left: calc(var(--s) / -2);
  top: calc(var(--s) / -2);
  border: 1.4px solid color-mix(in srgb, var(--accent) 70%, transparent);
  border-radius: 50%;
  box-shadow: 0 0 22px -6px var(--accent-glow), inset 0 0 14px -8px var(--accent);
  transition:
    width 0.3s var(--ease),
    height 0.3s var(--ease),
    left 0.3s var(--ease),
    top 0.3s var(--ease),
    border-radius 0.3s var(--ease),
    border-color 0.3s,
    background 0.3s,
    transform 0.2s var(--ease);
}
.hovering .probe-target {
  --s: 50px;
  border-radius: 9px;
  border-color: transparent;
  background: var(--accent-soft);
  box-shadow: none;
}
.pressed .probe-target {
  transform: scale(0.82);
}

/* crosshair ticks on the round probe */
.tick {
  position: absolute;
  background: var(--accent);
  transition: opacity 0.2s;
}
.tick.t,
.tick.b {
  width: 1.4px;
  height: 6px;
  left: calc(50% - 0.7px);
}
.tick.t {
  top: -7px;
}
.tick.b {
  bottom: -7px;
}
.tick.l,
.tick.r {
  width: 6px;
  height: 1.4px;
  top: calc(50% - 0.7px);
}
.tick.l {
  left: -7px;
}
.tick.r {
  right: -7px;
}
.hovering .tick {
  opacity: 0;
}

/* corner brackets on the pad */
.corner {
  position: absolute;
  width: 10px;
  height: 10px;
  border: 0 solid var(--fg);
  opacity: 0;
  transition: opacity 0.25s;
}
.hovering .corner {
  opacity: 1;
}
.corner.tl {
  top: -1px;
  left: -1px;
  border-top-width: 2px;
  border-left-width: 2px;
  border-top-left-radius: 6px;
}
.corner.tr {
  top: -1px;
  right: -1px;
  border-top-width: 2px;
  border-right-width: 2px;
  border-top-right-radius: 6px;
}
.corner.bl {
  bottom: -1px;
  left: -1px;
  border-bottom-width: 2px;
  border-left-width: 2px;
  border-bottom-left-radius: 6px;
}
.corner.br {
  bottom: -1px;
  right: -1px;
  border-bottom-width: 2px;
  border-right-width: 2px;
  border-bottom-right-radius: 6px;
}
</style>
