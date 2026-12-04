<script setup lang="ts">
import { techLogos } from '../data/cv'
import SkillCircuit from './SkillCircuit.vue'
import { vReveal } from '../composables/useReveal'

// Simple Icons CDN renders any brand mark in our accent-neutral foreground.
function logoUrl(slug: string) {
  return `https://cdn.simpleicons.org/${slug}`
}
// Duplicate the logo list so the marquee loops seamlessly.
const marquee = [...techLogos, ...techLogos]
</script>

<template>
  <section id="stack" class="section stack">
    <div class="shell">
      <div class="stack-head">
        <p v-reveal class="eyebrow">Stack</p>
        <h2 v-reveal:80 class="section-title">Tools I reach for</h2>
        <p v-reveal:140 class="lead stack-lead">
          A pragmatic toolbox built over 15+ years and dozens of production systems, wired the
          way it grew: every bus starts at the core and powers the tools that came out of it.
        </p>
      </div>

      <div v-reveal:200 class="stack-board">
        <SkillCircuit />
      </div>
    </div>

    <!-- Single marquee on the page: a glance-able breadth of brands. -->
    <div class="marquee" aria-hidden="true">
      <div class="marquee-track">
        <div v-for="(t, i) in marquee" :key="i" class="logo" :title="t.name">
          <img :src="logoUrl(t.slug)" :alt="t.name" loading="lazy" width="30" height="30" />
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.stack-head {
  max-width: 720px;
}
.stack-lead {
  margin-top: 1.2rem;
}
.stack-board {
  margin-top: clamp(3rem, 6vw, 5rem);
}

.marquee {
  margin-top: clamp(3rem, 6vw, 5rem);
  position: relative;
  overflow: hidden;
  padding-block: 1.6rem;
  border-block: 1px solid var(--line);
  -webkit-mask-image: linear-gradient(90deg, transparent, #000 12%, #000 88%, transparent);
  mask-image: linear-gradient(90deg, transparent, #000 12%, #000 88%, transparent);
}
.marquee-track {
  display: flex;
  gap: clamp(2.4rem, 5vw, 4rem);
  width: max-content;
  animation: scroll-x 44s linear infinite;
}
.marquee:hover .marquee-track {
  animation-play-state: paused;
}
.logo {
  display: grid;
  place-items: center;
  flex: 0 0 auto;
}
.logo img {
  height: 30px;
  width: auto;
  opacity: 0.5;
  filter: grayscale(1);
  transition: opacity 0.3s var(--ease), filter 0.3s var(--ease), transform 0.3s var(--ease);
}
.logo:hover img {
  opacity: 1;
  filter: none;
  transform: scale(1.12);
}

@keyframes scroll-x {
  to {
    transform: translateX(-50%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .marquee-track {
    animation: none;
    flex-wrap: wrap;
    width: 100%;
    justify-content: center;
    gap: 1.8rem;
  }
}
</style>
