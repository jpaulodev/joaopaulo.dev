<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { circuitHubs, experience, type CircuitHub } from '../data/cv'

/*
 * The stack as a circuit board. A core chip sits in the middle; eight traces
 * leave its pins and power one bus each, and every bus feeds the tools that grew
 * out of it. Traces are measured from the DOM and routed PCB-style (orthogonal,
 * 45° chamfers, no crossings), so the layout stays plain responsive HTML.
 */

const left = circuitHubs.filter((h) => h.side === 'left')
const right = circuitHubs.filter((h) => h.side === 'right')
// Pulse wave runs around the chip: down the left side, up the right side.
const waveOrder = [...left, ...[...right].reverse()].map((h) => h.id)
const PERIOD = 6.4
function hubDelay(id: string) {
  return (waveOrder.indexOf(id) * PERIOD) / waveOrder.length
}
const totalNodes = circuitHubs.reduce((n, h) => n + h.items.length, 0)

// "Used at" for any leaf, straight from the experience data.
// Skills that never appear as a stack tag map to the tags (or bullets) that prove them.
const aliases: Record<string, string[]> = {
  Koa: ['Koa.js'],
  'WhatsApp API': ['WhatsApp Cloud API', 'WhatsApp'],
  AWS: ['AWS', 'AWS Lambda', 'EC2'],
  'Unit Testing': ['Jest', 'Mocha', 'unit-test'],
  RAG: ['RAG'],
  MCP: ['Claude Code'],
  'AI Agents': ['agent'],
  'GitHub Copilot': ['Copilot'],
  'CLAUDE.md': ['CLAUDE.md'],
  'REST APIs': ['REST', 'APIs'],
  Microservices: ['microservices'],
  'Event-Driven': ['event-driven', 'AWS Lambda'],
  'Multi-tenant': ['multi-tenant', 'Multi-tenant'],
  RBAC: ['RBAC'],
  'OAuth 2.0': ['OAuth'],
  OpenAPI: ['Swagger'],
  Swagger: ['Swagger'],
  SQL: ['PostgreSQL', 'MySQL'],
  'CI/CD': ['CI/CD', 'GitHub Actions', 'Jenkins'],
  HTML: ['React', 'Vue.js', 'AngularJS', 'PHP'],
  CSS: ['React', 'Vue.js', 'AngularJS', 'PHP'],
}
function usedAt(skill: string): string[] {
  const names = aliases[skill] ?? [skill]
  return [
    ...new Set(
      experience
        .filter(
          (r) =>
            r.stack.some((s) => names.includes(s)) ||
            [r.summary ?? '', ...r.bullets].some((b) => names.some((n) => b.includes(n))),
        )
        .map((r) => r.company.replace(' (freelance)', '')),
    ),
  ]
}

// ---- interaction state -------------------------------------------------
const activeHub = ref<string | null>(null)
const activeLeaf = ref<{ hub: string; name: string } | null>(null)
const pinned = ref<string | null>(null)

const focusHubId = computed(() => activeLeaf.value?.hub ?? activeHub.value ?? pinned.value)
const focusHub = computed<CircuitHub | undefined>(() =>
  circuitHubs.find((h) => h.id === focusHubId.value),
)

function enterHub(id: string) {
  activeHub.value = id
}
function leaveHub() {
  activeHub.value = null
  activeLeaf.value = null
}
function togglePin(id: string) {
  pinned.value = pinned.value === id ? null : id
}
function enterLeaf(hub: string, name: string) {
  activeLeaf.value = { hub, name }
}

// ---- geometry ----------------------------------------------------------
interface Trace {
  id: string
  d: string
  len: number
}
interface Bus {
  id: string
  d: string
  stubs: string[]
  len: number
}

const root = ref<HTMLElement | null>(null)
const chip = ref<HTMLElement | null>(null)
const size = ref({ w: 0, h: 0 })
const traces = ref<Trace[]>([])
const buses = ref<Bus[]>([])
const pins = ref<{ x: number; y: number }[]>([])
const stacked = ref(false)

// Orthogonal polyline -> path with 45° chamfered corners.
function chamfer(pts: [number, number][], c = 10): string {
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 1; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i - 1]
    const [px, py] = pts[i]
    const [bx, by] = pts[i + 1]
    const la = Math.hypot(px - ax, py - ay)
    const lb = Math.hypot(bx - px, by - py)
    const k = Math.min(c, la / 2, lb / 2)
    if (k < 0.5) {
      d += ` L${px},${py}`
      continue
    }
    d += ` L${px - ((px - ax) / la) * k},${py - ((py - ay) / la) * k}`
    d += ` L${px + ((bx - px) / lb) * k},${py + ((by - py) / lb) * k}`
  }
  const last = pts[pts.length - 1]
  return `${d} L${last[0]},${last[1]}`
}

function polyLen(pts: [number, number][]) {
  let l = 0
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
  return l
}

function measure() {
  const el = root.value
  const chipEl = chip.value
  if (!el || !chipEl) return
  const base = el.getBoundingClientRect()
  const rel = (r: DOMRect) => ({
    l: r.left - base.left,
    r: r.right - base.left,
    t: r.top - base.top,
    b: r.bottom - base.top,
    cx: r.left - base.left + r.width / 2,
    cy: r.top - base.top + r.height / 2,
  })
  size.value = { w: base.width, h: base.height }
  const c = rel(chipEl.getBoundingClientRect())
  const pad = (id: string) => rel(el.querySelector(`[data-pad="${id}"]`)!.getBoundingClientRect())
  stacked.value = window.matchMedia('(max-width: 900px)').matches

  const out: Trace[] = []
  const pinList: { x: number; y: number }[] = []

  if (!stacked.value) {
    for (const side of [left, right]) {
      const dir = side === left ? -1 : 1
      const edge = dir < 0 ? c.l : c.r
      const n = side.length
      const chipH = c.b - c.t
      const rows = side.map((h, i) => {
        const y = Math.round(c.t + (chipH * (i + 1)) / (n + 1))
        const p = pad(h.id)
        return { h, y, Y: Math.round(p.cy), px: dir < 0 ? p.r : p.l }
      })
      // Non-crossing turns: going up, the upper trace turns closest to the chip;
      // going down, the lower one does.
      const ups = rows.filter((r) => r.Y < r.y - 3)
      const downs = rows.filter((r) => r.Y > r.y + 3).reverse()
      const gap = Math.abs(rows[0].px - edge)
      const step = Math.min(18, (gap - 40) / Math.max(ups.length, downs.length, 1))
      for (const r of rows) {
        let rank = ups.indexOf(r)
        if (rank < 0) rank = downs.indexOf(r)
        const tx = edge + dir * (22 + Math.max(rank, 0) * step)
        const pts: [number, number][] =
          rank < 0
            ? [
                [edge, r.y],
                [r.px, r.y],
              ]
            : [
                [edge, r.y],
                [tx, r.y],
                [tx, r.Y],
                [r.px, r.Y],
              ]
        out.push({ id: r.h.id, d: chamfer(pts), len: polyLen(pts) })
        pinList.push({ x: edge, y: r.y })
      }
    }
  } else {
    // One column: pins on the chip's bottom edge feed parallel bus lines down the
    // left gutter. The top hub takes the right-most lane so nothing crosses.
    const order = [...left, ...right]
    const n = order.length
    const spread = Math.min(c.r - c.l - 40, 150)
    order.forEach((h, i) => {
      const x = Math.round(c.cx + spread / 2 - (spread * i) / (n - 1))
      const elev = c.b + 14 + (n - 1 - i) * 6
      const lane = 6 + (n - 1 - i) * 5
      const p = pad(h.id)
      const pts: [number, number][] = [
        [x, c.b],
        [x, elev],
        [lane, elev],
        [lane, Math.round(p.cy)],
        [p.l, Math.round(p.cy)],
      ]
      out.push({ id: h.id, d: chamfer(pts, 6), len: polyLen(pts) })
      pinList.push({ x, y: c.b })
    })
  }

  // Inside each hub: a bus drops from the pad and stubs out to every leaf.
  const bs: Bus[] = []
  for (const h of circuitHubs) {
    const p = pad(h.id)
    const leaves = [...el.querySelectorAll<HTMLElement>(`[data-leaf-of="${h.id}"]`)].map((n) => ({
      r: rel(n.getBoundingClientRect()),
      col: Number(n.dataset.col),
    }))
    if (!leaves.length) continue
    const grid = rel(el.querySelector(`[data-grid="${h.id}"]`)!.getBoundingClientRect())
    const x = Math.round(grid.cx)
    const lastY = Math.max(...leaves.map((l) => l.r.cy))
    const stubs = leaves.map((l) => {
      const y = Math.round(l.r.cy)
      const tx = l.col === 0 ? l.r.r : l.r.l
      return `M${x},${y} L${tx},${y}`
    })
    bs.push({ id: h.id, d: `M${x},${p.b} L${x},${Math.round(lastY)}`, stubs, len: lastY - p.b })
  }

  traces.value = out
  buses.value = bs
  pins.value = pinList
}

// ---- power-on ----------------------------------------------------------
const powered = ref(false)
const live = ref(false)
const bootLine = ref('')
const reduceMotion =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

let ro: ResizeObserver | null = null
let io: IntersectionObserver | null = null
const timers: number[] = []

function boot() {
  powered.value = true
  if (reduceMotion) {
    live.value = true
    return
  }
  const steps = ['> power on', '> mapping buses…', `> ${totalNodes} nodes online`]
  steps.forEach((s, i) => timers.push(window.setTimeout(() => (bootLine.value = s), i * 420)))
  timers.push(window.setTimeout(() => (live.value = true), 1500))
}

onMounted(async () => {
  await nextTick()
  measure()
  document.fonts?.ready.then(measure)
  ro = new ResizeObserver(() => measure())
  if (root.value) ro.observe(root.value)
  io = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        boot()
        io?.disconnect()
      }
    },
    { threshold: 0.2 },
  )
  if (root.value) io.observe(root.value)
})

onBeforeUnmount(() => {
  ro?.disconnect()
  io?.disconnect()
  timers.forEach(clearTimeout)
})

function delayStyle(id: string) {
  return { '--d': `${hubDelay(id)}s`, '--period': `${PERIOD}s` }
}
</script>

<template>
  <div
    ref="root"
    class="circuit"
    :class="{ powered, live, focused: !!focusHubId, stacked }"
    :style="{ '--period': `${PERIOD}s` }"
  >
    <svg
      class="board"
      :width="size.w"
      :height="size.h"
      :viewBox="`0 0 ${size.w} ${size.h}`"
      aria-hidden="true"
    >
      <defs>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <g v-for="t in traces" :key="t.id" class="net" :class="{ on: focusHubId === t.id }" :style="delayStyle(t.id)">
        <path class="trace" :d="t.d" pathLength="1" />
        <path class="trace-hot" :d="t.d" pathLength="1" />
        <path class="pulse" :d="t.d" pathLength="1" filter="url(#glow)" />
      </g>

      <g v-for="b in buses" :key="b.id" class="net bus" :class="{ on: focusHubId === b.id }" :style="delayStyle(b.id)">
        <path class="trace" :d="b.d" pathLength="1" />
        <path v-for="(s, i) in b.stubs" :key="i" class="stub" :d="s" />
        <path class="trace-hot" :d="b.d" pathLength="1" />
        <path class="pulse bus-pulse" :d="b.d" pathLength="1" filter="url(#glow)" />
      </g>

      <g class="vias">
        <rect
          v-for="(p, i) in pins"
          :key="i"
          :x="p.x - 3"
          :y="p.y - 3"
          width="6"
          height="6"
          rx="1"
          class="via"
        />
      </g>
    </svg>

    <div class="side side-left">
      <article
        v-for="h in left"
        :key="h.id"
        class="hub"
        :class="{ on: focusHubId === h.id, pinned: pinned === h.id }"
        :style="delayStyle(h.id)"
        @mouseenter="enterHub(h.id)"
        @mouseleave="leaveHub"
      >
        <button
          class="pad"
          :data-pad="h.id"
          :aria-pressed="pinned === h.id"
          @click="togglePin(h.id)"
          @focus="enterHub(h.id)"
          @blur="leaveHub"
        >
          <span class="pad-dot" aria-hidden="true"></span>
          <span class="pad-label">{{ h.label }}</span>
          <span class="pad-count mono">{{ String(h.items.length).padStart(2, '0') }}</span>
        </button>
        <ul class="leaves" :data-grid="h.id">
          <li
            v-for="(item, i) in h.items"
            :key="item"
            class="leaf"
            :class="{ hot: activeLeaf?.name === item && activeLeaf?.hub === h.id }"
            :data-leaf-of="h.id"
            :data-col="i % 2"
            :style="{ '--row': Math.floor(i / 2) }"
            tabindex="0"
            @mouseenter="enterLeaf(h.id, item)"
            @focus="enterLeaf(h.id, item)"
            @mouseleave="activeLeaf = null"
            @blur="activeLeaf = null"
          >
            {{ item }}
          </li>
        </ul>
      </article>
    </div>

    <div class="core">
      <div ref="chip" class="chip" :class="{ booting: powered && !live }">
        <span class="chip-notch" aria-hidden="true"></span>
        <span class="chip-pins chip-pins-t" aria-hidden="true"></span>
        <span class="chip-pins chip-pins-b" aria-hidden="true"></span>
        <span class="chip-pins chip-pins-l" aria-hidden="true"></span>
        <span class="chip-pins chip-pins-r" aria-hidden="true"></span>

        <div class="die">
          <p class="die-code mono">
            <span>JP-CORE</span>
            <span class="die-rev">rev.2026</span>
          </p>

          <Transition name="swap" mode="out-in">
            <div v-if="activeLeaf" :key="`leaf-${activeLeaf.name}`" class="die-body">
              <p class="die-kicker mono">node · {{ focusHub?.label }}</p>
              <p class="die-title">{{ activeLeaf.name }}</p>
              <p class="die-text">
                <template v-if="usedAt(activeLeaf.name).length">
                  <span class="mono die-k">used at</span><br />
                  {{ usedAt(activeLeaf.name).join(' · ') }}
                </template>
                <template v-else>Part of the daily toolkit.</template>
              </p>
            </div>
            <div v-else-if="focusHub" :key="`hub-${focusHub.id}`" class="die-body">
              <p class="die-kicker mono">bus · {{ String(focusHub.items.length).padStart(2, '0') }} nodes</p>
              <p class="die-title">{{ focusHub.label }}</p>
              <p class="die-text">{{ focusHub.proof }}</p>
            </div>
            <div v-else key="idle" class="die-body">
              <p class="die-kicker mono">{{ live ? 'status · online' : bootLine || 'status · standby' }}</p>
              <p class="die-title">João Paulo</p>
              <p class="die-text">Software Engineer · AI Engineer</p>
              <dl class="die-stats mono">
                <div><dt>yrs</dt><dd>15+</dd></div>
                <div><dt>buses</dt><dd>{{ circuitHubs.length }}</dd></div>
                <div><dt>nodes</dt><dd>{{ totalNodes }}</dd></div>
              </dl>
            </div>
          </Transition>
        </div>
      </div>
      <p class="core-hint mono">hover a bus · tap to pin</p>
    </div>

    <div class="side side-right">
      <article
        v-for="h in right"
        :key="h.id"
        class="hub"
        :class="{ on: focusHubId === h.id, pinned: pinned === h.id }"
        :style="delayStyle(h.id)"
        @mouseenter="enterHub(h.id)"
        @mouseleave="leaveHub"
      >
        <button
          class="pad"
          :data-pad="h.id"
          :aria-pressed="pinned === h.id"
          @click="togglePin(h.id)"
          @focus="enterHub(h.id)"
          @blur="leaveHub"
        >
          <span class="pad-dot" aria-hidden="true"></span>
          <span class="pad-label">{{ h.label }}</span>
          <span class="pad-count mono">{{ String(h.items.length).padStart(2, '0') }}</span>
        </button>
        <ul class="leaves" :data-grid="h.id">
          <li
            v-for="(item, i) in h.items"
            :key="item"
            class="leaf"
            :class="{ hot: activeLeaf?.name === item && activeLeaf?.hub === h.id }"
            :data-leaf-of="h.id"
            :data-col="i % 2"
            :style="{ '--row': Math.floor(i / 2) }"
            tabindex="0"
            @mouseenter="enterLeaf(h.id, item)"
            @focus="enterLeaf(h.id, item)"
            @mouseleave="activeLeaf = null"
            @blur="activeLeaf = null"
          >
            {{ item }}
          </li>
        </ul>
      </article>
    </div>
  </div>
</template>

<style scoped>
.circuit {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(250px, 290px) minmax(0, 1fr);
  column-gap: clamp(4.5rem, 9vw, 8.5rem);
  align-items: center;
}

/* ---------- board ---------- */
.board {
  position: absolute;
  inset: 0;
  overflow: visible;
  pointer-events: none;
  z-index: 0;
}
.trace,
.trace-hot,
.pulse,
.stub {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.trace {
  stroke: var(--line-strong);
  stroke-width: 1.5;
  stroke-dasharray: 1 1;
  stroke-dashoffset: 1;
  transition: stroke-dashoffset 1.3s var(--ease), stroke 0.3s, opacity 0.3s;
}
.powered .trace {
  stroke-dashoffset: 0;
}
.net:nth-child(odd) .trace {
  transition-delay: 0.08s;
}
.stub {
  stroke: var(--line-strong);
  stroke-width: 1.2;
  opacity: 0;
  transition: opacity 0.6s 0.9s, stroke 0.3s;
}
.powered .stub {
  opacity: 1;
}
.trace-hot {
  stroke: var(--accent);
  stroke-width: 1.8;
  stroke-dasharray: 1 1;
  stroke-dashoffset: 1;
  opacity: 0.9;
  transition: stroke-dashoffset 0.55s var(--ease);
}
.net.on .trace-hot {
  stroke-dashoffset: 0;
}
.net.on .stub {
  stroke: var(--accent);
}
.focused .net:not(.on) {
  opacity: 0.35;
}
.net {
  transition: opacity 0.3s var(--ease);
}

.pulse {
  stroke: var(--accent);
  stroke-width: 2.6;
  stroke-dasharray: 0.07 1.2;
  stroke-dashoffset: 0.07;
  opacity: 0;
}
.live .pulse {
  animation: flow var(--period) linear infinite;
  animation-delay: var(--d);
}
.live .bus-pulse {
  animation-name: flow-bus;
  stroke-dasharray: 0.18 1.4;
}
.live .net.on .pulse {
  animation-duration: calc(var(--period) / 3);
}
@keyframes flow {
  0% {
    stroke-dashoffset: 0.07;
    opacity: 1;
  }
  24% {
    stroke-dashoffset: -1;
    opacity: 1;
  }
  25%,
  100% {
    stroke-dashoffset: -1;
    opacity: 0;
  }
}
@keyframes flow-bus {
  0%,
  23% {
    stroke-dashoffset: 0.18;
    opacity: 0;
  }
  24% {
    opacity: 1;
  }
  44% {
    stroke-dashoffset: -1;
    opacity: 1;
  }
  45%,
  100% {
    stroke-dashoffset: -1;
    opacity: 0;
  }
}
.via {
  fill: var(--bg);
  stroke: var(--accent);
  stroke-width: 1.2;
  opacity: 0;
  transition: opacity 0.4s 0.5s;
}
.powered .via {
  opacity: 1;
}

/* ---------- hubs ---------- */
.side {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: clamp(1.4rem, 2.6vw, 2.2rem);
}
.hub {
  transition: opacity 0.3s var(--ease);
}
.focused .hub:not(.on) {
  opacity: 0.4;
}
.pad {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 0.65rem;
  padding: 0.62rem 0.85rem;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
  background: var(--elev);
  text-align: left;
  transition: border-color 0.25s, background 0.25s, box-shadow 0.3s var(--ease);
}
.side-left .pad {
  flex-direction: row-reverse;
  text-align: right;
}
.pad-dot {
  width: 8px;
  height: 8px;
  border-radius: 2px;
  border: 1.5px solid var(--accent);
  flex: none;
  transition: background 0.25s, box-shadow 0.25s;
}
.pad-label {
  flex: 1;
  font-size: 0.82rem;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
.pad-count {
  font-size: 0.72rem;
  color: var(--faint);
}
.hub.on .pad,
.pad:hover {
  border-color: var(--accent);
  background: var(--accent-soft);
  box-shadow: 0 0 0 4px var(--accent-soft), 0 10px 30px -14px var(--accent-glow);
}
.hub.on .pad-dot,
.hub.pinned .pad-dot {
  background: var(--accent);
  box-shadow: 0 0 10px var(--accent);
}
.live .hub .pad {
  animation: pad-hit var(--period) var(--ease) infinite;
  animation-delay: var(--d);
}
@keyframes pad-hit {
  0%,
  20% {
    box-shadow: 0 0 0 0 transparent;
  }
  25% {
    box-shadow: 0 0 0 3px var(--accent-soft), 0 0 22px -4px var(--accent-glow);
    border-color: var(--accent);
  }
  45%,
  100% {
    box-shadow: 0 0 0 0 transparent;
  }
}

.leaves {
  list-style: none;
  display: grid;
  grid-template-columns: 1fr 1fr;
  column-gap: 26px;
  row-gap: 0.45rem;
  margin-top: 0.7rem;
}
.leaf {
  justify-self: end;
  max-width: 100%;
  padding: 0.24rem 0.6rem;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--bg);
  font-size: 0.8rem;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: default;
  outline-offset: 2px;
  transition: color 0.2s, border-color 0.2s, background 0.2s, transform 0.25s var(--ease);
}
.leaf:nth-child(even) {
  justify-self: start;
}
.hub.on .leaf {
  color: var(--fg);
  border-color: color-mix(in srgb, var(--accent) 45%, transparent);
}
.leaf.hot,
.leaf:hover {
  color: var(--accent-contrast) !important;
  background: var(--accent);
  border-color: var(--accent);
  transform: translateY(-1px);
}
.live .leaf {
  animation: leaf-hit var(--period) ease-out infinite;
  animation-delay: calc(var(--d) + var(--row) * 0.2s);
}
@keyframes leaf-hit {
  0%,
  27% {
    border-color: var(--line);
    color: var(--muted);
  }
  31% {
    border-color: var(--accent);
    color: var(--fg);
    box-shadow: 0 0 14px -4px var(--accent-glow);
  }
  48%,
  100% {
    border-color: var(--line);
    color: var(--muted);
  }
}
.hub.on .leaf {
  animation: none;
}

/* ---------- chip ---------- */
.core {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
}
.chip {
  --pin: var(--line-strong);
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1.04;
  padding: 16px;
  border-radius: 18px;
  background: linear-gradient(145deg, var(--surface-hover), var(--elev) 55%);
  border: 1px solid var(--line-strong);
  box-shadow: var(--shadow-soft), 0 0 0 1px var(--bg), 0 0 70px -20px var(--accent-glow);
  transition: box-shadow 0.4s var(--ease);
}
.live .chip {
  animation: chip-breathe var(--period) ease-in-out infinite;
}
@keyframes chip-breathe {
  50% {
    box-shadow: var(--shadow-soft), 0 0 0 1px var(--bg), 0 0 90px -14px var(--accent-glow);
  }
}
.chip-notch {
  position: absolute;
  top: 10px;
  left: 10px;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  border: 1.5px solid var(--faint);
}
.chip-pins {
  position: absolute;
  pointer-events: none;
}
.chip-pins-t,
.chip-pins-b {
  left: 14%;
  right: 14%;
  height: 9px;
  background: repeating-linear-gradient(90deg, var(--pin) 0 3px, transparent 3px 13px);
}
.chip-pins-t {
  top: -10px;
}
.chip-pins-b {
  bottom: -10px;
}
.chip-pins-l,
.chip-pins-r {
  top: 14%;
  bottom: 14%;
  width: 9px;
  background: repeating-linear-gradient(180deg, var(--pin) 0 3px, transparent 3px 13px);
}
.chip-pins-l {
  left: -10px;
}
.chip-pins-r {
  right: -10px;
}
.die {
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 1.1rem 1.15rem;
  border: 1px solid var(--line);
  border-radius: 11px;
  background:
    linear-gradient(var(--bg-grid) 1px, transparent 1px) 0 0 / 14px 14px,
    linear-gradient(90deg, var(--bg-grid) 1px, transparent 1px) 0 0 / 14px 14px,
    var(--bg);
  overflow: hidden;
}
.die::after {
  /* scanline sweep while booting */
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, transparent, var(--accent-soft) 50%, transparent);
  transform: translateY(-100%);
  pointer-events: none;
}
.booting .die::after {
  animation: scan 0.9s linear infinite;
}
@keyframes scan {
  to {
    transform: translateY(100%);
  }
}
.die-code {
  display: flex;
  justify-content: space-between;
  font-size: 0.66rem;
  letter-spacing: 0.18em;
  color: var(--accent);
}
.die-rev {
  color: var(--faint);
  letter-spacing: 0.08em;
}
.die-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 0.35rem;
}
.die-kicker {
  font-size: 0.66rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--faint);
}
.die-title {
  font-size: clamp(1.25rem, 2vw, 1.55rem);
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.1;
}
.die-text {
  font-size: 0.84rem;
  line-height: 1.5;
  color: var(--muted);
}
.die-k {
  font-size: 0.66rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--accent);
}
.die-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.4rem;
  margin-top: 0.8rem;
}
.die-stats div {
  padding: 0.45rem 0.5rem;
  border: 1px solid var(--line);
  border-radius: 7px;
}
.die-stats dt {
  font-size: 0.6rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--faint);
}
.die-stats dd {
  font-size: 1.05rem;
  color: var(--fg);
}
.core-hint {
  font-size: 0.66rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--faint);
}

.swap-enter-active,
.swap-leave-active {
  transition: opacity 0.18s, transform 0.18s var(--ease), filter 0.18s;
}
.swap-enter-from {
  opacity: 0;
  transform: translateY(6px);
  filter: blur(3px);
}
.swap-leave-to {
  opacity: 0;
  transform: translateY(-6px);
  filter: blur(3px);
}

/* ---------- one column ---------- */
@media (max-width: 900px) {
  .circuit {
    grid-template-columns: 1fr;
    row-gap: 4.8rem;
  }
  .core {
    order: -1;
    max-width: 300px;
    width: 100%;
    margin-inline: auto;
  }
  .core-hint {
    display: none;
  }
  .side {
    padding-left: 58px;
  }
  .side-right {
    margin-top: calc(-4.8rem + clamp(1.4rem, 2.6vw, 2.2rem));
  }
  .side-left .pad {
    flex-direction: row;
    text-align: left;
  }
}

@media (prefers-reduced-motion: reduce) {
  .trace,
  .trace-hot,
  .stub,
  .via {
    transition: none;
  }
  .live .pulse,
  .live .leaf,
  .live .hub .pad,
  .live .chip {
    animation: none;
  }
}
</style>
