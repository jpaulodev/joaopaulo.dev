<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { profile } from '../data/cv'
import { vReveal } from '../composables/useReveal'

/*
 * "Get in touch" is a power switch. Pressing it fires current down three
 * traces; each channel boots when its pulse arrives. It also connects on its
 * own a few seconds after the section comes into view, so nobody has to find
 * the trick to find the email.
 */

type Channel = {
  id: 'linkedin' | 'github' | 'email'
  label: string
  value: string
  href: string
  action: string
  external: boolean
}

const channels: Channel[] = [
  { id: 'linkedin', label: 'LinkedIn', value: '/in/jpaulodev', href: profile.links.linkedin, action: 'Connect', external: true },
  { id: 'github', label: 'GitHub', value: '/jpaulodev', href: profile.links.github, action: 'Browse code', external: true },
  { id: 'email', label: 'Email', value: profile.email, href: `mailto:${profile.email}`, action: 'Write to me', external: false },
]

const reduceMotion =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

const state = ref<'idle' | 'firing' | 'on'>(reduceMotion ? 'on' : 'idle')
const burst = ref(0)
const timers: number[] = []

function connect() {
  timers.forEach(clearTimeout)
  if (reduceMotion) {
    state.value = 'on'
    return
  }
  state.value = 'idle'
  burst.value++
  // next frame so the transitions replay from scratch on a second press
  requestAnimationFrame(() => {
    state.value = 'firing'
    timers.push(window.setTimeout(() => (state.value = 'on'), 1100))
  })
}

// ---- copy email ----
const copied = ref(false)
async function copyEmail() {
  try {
    await navigator.clipboard.writeText(profile.email)
    copied.value = true
    timers.push(window.setTimeout(() => (copied.value = false), 1800))
  } catch {
    window.location.href = `mailto:${profile.email}`
  }
}

// ---- magnetic button ----
// The button and its wires read the same eased offset every frame, so the
// wires stay soldered to the button while it leans toward the cursor.
const btn = ref<HTMLElement | null>(null)
const slot = ref<HTMLElement | null>(null)
const pull = ref({ x: 0, y: 0 })
let target = { x: 0, y: 0 }
let raf = 0
function tick() {
  const p = pull.value
  const nx = p.x + (target.x - p.x) * 0.18
  const ny = p.y + (target.y - p.y) * 0.18
  const done = Math.abs(target.x - nx) < 0.1 && Math.abs(target.y - ny) < 0.1
  pull.value = done ? { ...target } : { x: nx, y: ny }
  raf = done ? 0 : requestAnimationFrame(tick)
}
function setTarget(x: number, y: number) {
  target = { x, y }
  if (!raf) raf = requestAnimationFrame(tick)
}
function onMove(e: PointerEvent) {
  if (reduceMotion || e.pointerType !== 'mouse' || !slot.value) return
  // measure against the resting slot, not the moving button
  const r = slot.value.getBoundingClientRect()
  setTarget((e.clientX - (r.left + r.width / 2)) * 0.22, (e.clientY - (r.top + r.height / 2)) * 0.3)
}
function onLeave() {
  setTarget(0, 0)
}

// ---- traces ----
const stage = ref<HTMLElement | null>(null)
const size = ref({ w: 0, h: 0 })

function chamfer(pts: [number, number][], c = 8): string {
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

type Box = { l: number; r: number; t: number; b: number; cx: number; cy: number }
const geo = ref<{ sw: Box; nodes: Record<string, Box>; stacked: boolean } | null>(null)

function measure() {
  const el = stage.value
  if (!el || !slot.value) return
  const base = el.getBoundingClientRect()
  const rel = (n: Element): Box => {
    const r = n.getBoundingClientRect()
    return {
      l: r.left - base.left,
      r: r.right - base.left,
      t: r.top - base.top,
      b: r.bottom - base.top,
      cx: r.left - base.left + r.width / 2,
      cy: r.top - base.top + r.height / 2,
    }
  }
  size.value = { w: base.width, h: base.height }
  const nodes: Record<string, Box> = {}
  for (const c of channels) nodes[c.id] = rel(el.querySelector(`[data-node="${c.id}"]`)!)
  // Resting button box: slot position + the button's layout offsets, which
  // ignore the magnetic transform (that is added back in `paths`).
  const s = rel(slot.value)
  const b = btn.value!
  const l = s.l + b.offsetLeft
  const t = s.t + b.offsetTop
  const sw: Box = {
    l,
    t,
    r: l + b.offsetWidth,
    b: t + b.offsetHeight,
    cx: l + b.offsetWidth / 2,
    cy: t + b.offsetHeight / 2,
  }
  geo.value = { sw, nodes, stacked: window.matchMedia('(max-width: 760px)').matches }
}

const paths = computed(() => {
  const g = geo.value
  if (!g) return []
  const { x: px, y: py } = pull.value
  // live switch box = resting box + magnetic offset
  const sw = { l: g.sw.l + px, r: g.sw.r + px, b: g.sw.b + py, cx: g.sw.cx + px, cy: g.sw.cy + py }
  const out: { id: string; d: string }[] = []
  if (!g.stacked) {
    const { linkedin: li, github: gh, email: em } = g.nodes
    const turnL = g.sw.l - 34
    const turnR = g.sw.r + 34
    const midY = (g.sw.b + em.t) / 2
    out.push({ id: 'linkedin', d: chamfer([[sw.l, sw.cy], [turnL, sw.cy], [turnL, li.cy], [li.r, li.cy]]) })
    out.push({ id: 'github', d: chamfer([[sw.r, sw.cy], [turnR, sw.cy], [turnR, gh.cy], [gh.l, gh.cy]]) })
    out.push({ id: 'email', d: chamfer([[sw.cx, sw.b], [sw.cx, midY], [em.cx, midY], [em.cx, em.t]]) })
  } else {
    // parallel lanes down the left gutter, top channel on the inner lane
    channels.forEach((c, i) => {
      const n = g.nodes[c.id]
      const x = sw.cx + 30 - i * 30
      const elev = g.sw.b + 14 + (channels.length - 1 - i) * 7
      const lane = 8 + (channels.length - 1 - i) * 7
      out.push({ id: c.id, d: chamfer([[x, sw.b], [x, elev], [lane, elev], [lane, n.cy], [n.l, n.cy]], 6) })
    })
  }
  return out
})

let ro: ResizeObserver | null = null
let io: IntersectionObserver | null = null

onMounted(async () => {
  await nextTick()
  measure()
  document.fonts?.ready.then(measure)
  ro = new ResizeObserver(measure)
  if (stage.value) ro.observe(stage.value)
  // the label swap (Get in touch -> Connected) resizes the switch
  if (slot.value) ro.observe(slot.value)
  io = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io?.disconnect()
        timers.push(window.setTimeout(() => state.value === 'idle' && connect(), 3800))
      }
    },
    { threshold: 0.5 },
  )
  if (stage.value) io.observe(stage.value)
})

onBeforeUnmount(() => {
  ro?.disconnect()
  io?.disconnect()
  timers.forEach(clearTimeout)
  cancelAnimationFrame(raf)
})

const order = { linkedin: 0, github: 1, email: 2 } as const
</script>

<template>
  <section id="contact" class="section contact">
    <div class="shell contact-inner">
      <p v-reveal class="eyebrow">Contact</p>
      <h2 v-reveal:80 class="contact-title">
        Let's build something<br />
        <span class="title-accent">reliable together.</span>
      </h2>
      <p v-reveal:140 class="lead contact-lead">
        Open to full stack, software and AI engineering roles, fully remote. Available now.
        Reply time is usually within a day.
      </p>

      <div v-reveal:200 class="stage-wrap">
      <div
        ref="stage"
        class="stage"
        :class="[`is-${state}`]"
        @pointermove="onMove"
        @pointerleave="onLeave"
      >
        <svg class="wires" :width="size.w" :height="size.h" :viewBox="`0 0 ${size.w} ${size.h}`" aria-hidden="true">
          <defs>
            <filter id="contact-glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="3" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <g v-for="p in paths" :key="`${p.id}-${burst}`" class="wire" :style="{ '--i': order[p.id as keyof typeof order] }">
            <path class="wire-idle" :d="p.d" pathLength="1" />
            <path class="wire-live" :d="p.d" pathLength="1" />
            <path class="wire-spark" :d="p.d" pathLength="1" filter="url(#contact-glow)" />
          </g>
        </svg>

        <div ref="slot" class="switch-slot">
          <button
            ref="btn"
            class="switch"
            :style="{ transform: `translate(${pull.x}px, ${pull.y}px)` }"
            :aria-expanded="state !== 'idle'"
            aria-controls="contact-channels"
            @click="connect"
          >
            <span :key="burst" class="rings" aria-hidden="true">
              <span></span><span></span><span></span>
            </span>
            <span class="switch-led" aria-hidden="true"></span>
            <span class="switch-text">
              <span class="switch-main">{{ state === 'on' ? 'Connected' : 'Get in touch' }}</span>
              <span class="switch-sub mono">{{
                state === 'idle' ? 'press to connect' : state === 'firing' ? 'routing…' : 'pick a channel ↓'
              }}</span>
            </span>
          </button>
        </div>

        <ul id="contact-channels" class="nodes">
          <li
            v-for="c in channels"
            :key="c.id"
            class="node"
            :class="`node-${c.id}`"
            :data-node="c.id"
            :style="{ '--i': order[c.id] }"
          >
            <a :href="c.href" :target="c.external ? '_blank' : undefined" :rel="c.external ? 'noopener' : undefined" class="node-link">
              <span class="node-icon" aria-hidden="true">
                <svg v-if="c.id === 'email'" viewBox="0 0 24 24" width="20" height="20" fill="none">
                  <rect x="3" y="5" width="18" height="14" rx="2.5" stroke="currentColor" stroke-width="1.7" />
                  <path d="m4 7 8 6 8-6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
                <span v-else-if="c.id === 'linkedin'" class="glyph-in">in</span>
                <svg v-else viewBox="0 0 24 24" width="20" height="20" fill="none">
                  <path
                    d="M9 19c-4 1.3-4-2-6-2.5m12 4.5v-3.4a3 3 0 0 0-.8-2.3c2.8-.3 5.8-1.4 5.8-6.3a4.9 4.9 0 0 0-1.3-3.4 4.6 4.6 0 0 0-.1-3.4s-1.1-.3-3.5 1.3a12 12 0 0 0-6.2 0C6.5 2.9 5.4 3.2 5.4 3.2a4.6 4.6 0 0 0-.1 3.4A4.9 4.9 0 0 0 4 10c0 4.9 3 6 5.8 6.3a3 3 0 0 0-.8 2.3V21"
                    stroke="currentColor"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </span>
              <span class="node-copy">
                <span class="node-label mono">{{ c.label }}</span>
                <span class="node-value">{{ c.value }}</span>
              </span>
              <span class="node-action mono">{{ c.action }} <span aria-hidden="true">→</span></span>
            </a>
            <button v-if="c.id === 'email'" class="copy mono" @click="copyEmail">
              {{ copied ? 'copied ✓' : 'copy' }}
            </button>
          </li>
        </ul>
      </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.contact {
  position: relative;
  text-align: center;
  overflow: hidden;
}
.contact::before {
  content: '';
  position: absolute;
  width: 70vw;
  height: 70vw;
  max-width: 760px;
  max-height: 760px;
  left: 50%;
  top: 55%;
  transform: translate(-50%, -50%);
  background: radial-gradient(circle, var(--accent-glow), transparent 65%);
  filter: blur(30px);
  pointer-events: none;
}
.contact-inner {
  position: relative;
  max-width: 980px;
  margin-inline: auto;
}
.contact-title {
  margin-top: 1.4rem;
  font-size: clamp(2.4rem, 7vw, 4.6rem);
  line-height: 1.02;
  letter-spacing: -0.035em;
  font-weight: 600;
}
.title-accent {
  color: var(--accent);
}
.contact-lead {
  margin: 1.6rem auto 0;
  text-align: center;
}

/* ---------- stage ---------- */
.stage-wrap {
  margin-top: clamp(3rem, 6vw, 4.4rem);
}
.stage {
  position: relative;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  grid-template-areas:
    'li sw gh'
    '. em .';
  column-gap: clamp(4rem, 8vw, 6.5rem);
  row-gap: 4.2rem;
  align-items: center;
}
.wires {
  position: absolute;
  inset: 0;
  overflow: visible;
  pointer-events: none;
}
.wire path {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.wire-idle {
  stroke: var(--line-strong);
  stroke-width: 1.5;
  stroke-dasharray: 0.012 0.02;
  opacity: 0.6;
}
.wire-live {
  stroke: var(--accent);
  stroke-width: 1.8;
  stroke-dasharray: 1 1;
  stroke-dashoffset: 1;
}
.wire-spark {
  stroke: var(--accent);
  stroke-width: 3.2;
  stroke-dasharray: 0.1 1.2;
  stroke-dashoffset: 0.1;
  opacity: 0;
}
.is-firing .wire-live,
.is-on .wire-live {
  stroke-dashoffset: 0;
  transition: stroke-dashoffset 0.65s cubic-bezier(0.6, 0, 0.3, 1) calc(0.15s + var(--i) * 0.12s);
}
.is-firing .wire-spark {
  animation: spark 0.75s cubic-bezier(0.6, 0, 0.3, 1) calc(0.1s + var(--i) * 0.12s) both;
}
.is-on .wire-spark {
  animation: spark-loop 3.6s linear calc(var(--i) * 1.2s) infinite;
}
@keyframes spark {
  0% {
    stroke-dashoffset: 0.1;
    opacity: 1;
  }
  95% {
    opacity: 1;
  }
  100% {
    stroke-dashoffset: -1;
    opacity: 0;
  }
}
@keyframes spark-loop {
  0% {
    stroke-dashoffset: 0.1;
    opacity: 0.9;
  }
  30% {
    stroke-dashoffset: -1;
    opacity: 0.9;
  }
  31%,
  100% {
    stroke-dashoffset: -1;
    opacity: 0;
  }
}

/* ---------- switch ---------- */
.switch-slot {
  grid-area: sw;
  position: relative;
  z-index: 2;
}
.switch {
  position: relative;
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1.25rem 1.9rem 1.25rem 1.5rem;
  border-radius: 18px;
  border: 1px solid var(--accent);
  background: var(--accent);
  color: var(--accent-contrast);
  text-align: left;
  box-shadow: 0 24px 60px -22px var(--accent-glow), inset 0 1px 0 rgba(255, 255, 255, 0.25);
  transition: box-shadow 0.3s var(--ease), background 0.4s, color 0.4s;
  will-change: transform;
}
.switch:hover {
  box-shadow: 0 30px 70px -18px var(--accent-glow), inset 0 1px 0 rgba(255, 255, 255, 0.25);
}
.switch:active {
  scale: 0.97;
}
.is-on .switch {
  background: var(--elev);
  color: var(--fg);
}
.switch-led {
  position: relative;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--accent-contrast);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent-contrast) 20%, transparent);
  flex: none;
  animation: led-blink 1.6s ease-in-out infinite;
}
.is-on .switch-led {
  background: var(--accent);
  box-shadow: 0 0 0 4px var(--accent-soft), 0 0 14px var(--accent);
  animation: none;
}
@keyframes led-blink {
  50% {
    opacity: 0.35;
  }
}
.switch-text {
  min-width: 10.5em;
  display: flex;
  flex-direction: column;
  line-height: 1.15;
}
.switch-main {
  font-size: clamp(1.25rem, 2.6vw, 1.6rem);
  font-weight: 600;
  letter-spacing: -0.02em;
}
.switch-sub {
  margin-top: 0.3rem;
  font-size: 0.68rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  opacity: 0.7;
}
.rings {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.rings span {
  position: absolute;
  inset: 0;
  border-radius: 18px;
  border: 1.5px solid var(--accent);
  opacity: 0;
}
.is-idle .rings span:first-child {
  animation: idle-ring 2.4s var(--ease) infinite;
}
.is-firing .rings span {
  animation: ring 1s var(--ease) both;
}
.is-firing .rings span:nth-child(2) {
  animation-delay: 0.12s;
}
.is-firing .rings span:nth-child(3) {
  animation-delay: 0.24s;
}
@keyframes ring {
  from {
    opacity: 0.9;
    transform: scale(1);
  }
  to {
    opacity: 0;
    transform: scale(1.9, 2.6);
  }
}
@keyframes idle-ring {
  from {
    opacity: 0.6;
    transform: scale(1);
  }
  to {
    opacity: 0;
    transform: scale(1.18, 1.45);
  }
}

/* ---------- nodes ---------- */
.nodes {
  display: contents;
  list-style: none;
}
.node {
  position: relative;
  z-index: 1;
  opacity: 0.18;
  filter: grayscale(1) blur(1px);
  transform: scale(0.96);
  transition: opacity 0.5s var(--ease), transform 0.5s var(--ease), filter 0.5s var(--ease);
}
.is-firing .node,
.is-on .node {
  opacity: 1;
  filter: none;
  transform: none;
  transition-delay: calc(0.65s + var(--i) * 0.12s);
}
.is-firing .node .node-link {
  animation: node-boot 0.7s var(--ease) calc(0.65s + var(--i) * 0.12s) both;
}
@keyframes node-boot {
  0% {
    box-shadow: 0 0 0 0 var(--accent-glow);
    border-color: var(--accent);
  }
  40% {
    box-shadow: 0 0 0 8px var(--accent-soft), 0 0 40px -6px var(--accent-glow);
    border-color: var(--accent);
  }
  100% {
    box-shadow: 0 0 0 0 transparent;
  }
}
.node-linkedin {
  grid-area: li;
}
.node-github {
  grid-area: gh;
}
.node-email {
  grid-area: em;
  min-width: min(100%, 360px);
}
.node-link {
  display: grid;
  grid-template-columns: auto 1fr;
  grid-template-rows: auto auto;
  column-gap: 0.9rem;
  row-gap: 0.65rem;
  align-items: center;
  padding: 1.1rem 1.2rem;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-md);
  background: var(--elev);
  text-align: left;
  transition: border-color 0.25s, background 0.25s, transform 0.3s var(--ease), box-shadow 0.3s var(--ease);
}
.node-link:hover {
  border-color: var(--accent);
  transform: translateY(-3px);
  box-shadow: 0 18px 40px -20px var(--accent-glow);
}
.node-icon {
  width: 42px;
  height: 42px;
  display: grid;
  place-items: center;
  border-radius: 11px;
  border: 1px solid var(--line);
  background: var(--bg);
  color: var(--accent);
  transition: background 0.25s, color 0.25s;
}
.node-link:hover .node-icon {
  background: var(--accent);
  color: var(--accent-contrast);
}
.glyph-in {
  font-weight: 700;
  font-size: 1.05rem;
  letter-spacing: -0.04em;
  line-height: 1;
}
.node-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.node-label {
  font-size: 0.66rem;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--faint);
}
.node-value {
  font-size: 1.02rem;
  color: var(--fg);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.node-email .node-value {
  font-family: var(--font-mono);
  font-size: 1.08rem;
}
.node-action {
  grid-column: 1 / -1;
  padding-top: 0.6rem;
  border-top: 1px dashed var(--line);
  font-size: 0.7rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--muted);
  transition: color 0.2s;
}
.node-link:hover .node-action {
  color: var(--accent);
}
.copy {
  position: absolute;
  right: 0.9rem;
  bottom: 0.85rem;
  padding: 0.18rem 0.55rem;
  border: 1px solid var(--line-strong);
  border-radius: 6px;
  font-size: 0.66rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--muted);
  background: var(--bg);
  transition: color 0.2s, border-color 0.2s;
}
.copy:hover {
  color: var(--accent);
  border-color: var(--accent);
}

@media (max-width: 760px) {
  .stage {
    grid-template-columns: 1fr;
    grid-template-areas: 'sw' 'li' 'gh' 'em';
    row-gap: 1.1rem;
  }
  .switch-slot {
    justify-self: center;
    margin-bottom: 3.6rem;
  }
  .node {
    margin-left: 34px;
  }
  .node-email {
    min-width: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .switch,
  .node,
  .wire-live {
    transition: none !important;
  }
  .switch-led,
  .rings span,
  .wire-spark {
    animation: none !important;
  }
}
</style>
