import stats from './stats.json'

// Single source of truth for the CV content.
// Mirrors the printed résumé so the site and the PDF never drift apart.

// Live delivery numbers, refreshed weekly by `npm run refresh-stats`.
const fmt = (n: number) => n.toLocaleString('en-US')
const atriva = {
  commits: fmt(stats.atriva.commits),
  prs: fmt(stats.atriva.prs),
  months: stats.atriva.months,
}

// Production aggregates from the Atriva database (counts only, no customer data).
// Rounded down so the CV never overstates a number.
const short = (n: number) =>
  n >= 1e6 ? `${Math.floor(n / 1e5) / 10}M` : n >= 1e3 ? `${Math.floor(n / 1e3)}k` : `${n}`
const BRL_PER_USD = 5.4
const db = stats.atrivaDb
const prod = {
  tenants: db.tenants,
  users: db.users,
  contacts: short(db.contacts),
  deals: short(db.deals),
  wonBrl: short(db.wonBrl),
  wonUsd: short(db.wonBrl / BRL_PER_USD),
  messages: short(db.messages),
  perMonth: short(db.messagesPerMonth),
  conversations: short(db.conversations),
  events: short(db.events),
  sdr: short(db.sdrInteractions),
}

export const profile = {
  name: 'João Paulo da Silva',
  role: 'Software Engineer | AI Engineer',
  tagline:
    '15+ years building web applications, APIs and SaaS products with Node.js, TypeScript, React and Vue.js. This year I built a production CRM as a side project to learn Claude Code and AI.',
  summary:
    'Full stack engineer who has worked fully remote with international teams since 2017. Creator of Atriva, a multi-tenant WhatsApp-first CRM in production that I started as a side project to learn Claude Code and AI, built with AI coding agents: architecture, specs, code review, infrastructure and production ownership are mine. Strong in REST APIs, webhooks and third-party integrations, PostgreSQL, Redis and BullMQ, and cloud infrastructure on AWS and Cloudflare.',
  email: 'hi@joaopaulo.dev',
  location: 'São José do Rio Preto, Brazil',
  timezone: 'UTC-3',
  links: {
    linkedin: 'https://www.linkedin.com/in/jpaulodev',
    github: 'https://github.com/jpaulodev',
  },
} as const

export interface QuickFact {
  value: string
  label: string
  suffix?: string
}

// Hero stat band. `countTo` drives the count-up animation when numeric.
export const quickFacts: QuickFact[] = [
  { value: '15', suffix: '+', label: 'Years building software' },
  { value: '2017', label: 'Working fully remote since' },
  { value: '100', suffix: '%', label: 'Unit-test coverage shipped' },
  { value: '4', suffix: 'M+', label: 'App downloads led' },
]

// The stack, drawn as a circuit board: one core chip, eight buses, each bus
// powering the tools that grew out of it. `side` places the bus left or right
// of the chip on wide screens; `proof` is the CV evidence shown on the chip.
export interface CircuitHub {
  id: string
  label: string
  side: 'left' | 'right'
  proof: string
  items: string[]
}

export const circuitHubs: CircuitHub[] = [
  {
    id: 'js',
    label: 'JavaScript',
    side: 'left',
    proof: '15+ years of JavaScript in production, from AngularJS at Kenoby to NestJS and Vue.js at Lulus.com.',
    items: ['TypeScript', 'Node.js', 'React', 'Vue.js', 'Next.js', 'NestJS', 'Express', 'Koa', 'AngularJS', 'Vite'],
  },
  {
    id: 'arch',
    label: 'Architecture',
    side: 'left',
    proof: `${prod.events}+ business events with idempotent handlers, dead-letter queues and HMAC-signed webhooks.`,
    items: ['REST APIs', 'Microservices', 'Event-Driven', 'Multi-tenant', 'Webhooks', 'OAuth 2.0', 'OpenAPI', 'RBAC'],
  },
  {
    id: 'data',
    label: 'Data & Queues',
    side: 'left',
    proof: 'Deal search from 30-60s to 24ms. PostgreSQL, Redis and BullMQ at the core of Atriva.',
    items: ['PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'Elasticsearch', 'BullMQ', 'TypeORM', 'SQL'],
  },
  {
    id: 'poly',
    label: 'Polyglot',
    side: 'left',
    proof: 'PHP, Python and Go in production since 2011, next to the JavaScript stack.',
    items: ['PHP', 'Go', 'Python', 'HTML', 'CSS', 'Sass'],
  },
  {
    id: 'ai',
    label: 'AI',
    side: 'right',
    proof: `SDR agent with Claude + RAG on pgvector (${prod.sdr} interactions). ${atriva.commits} commits shipped through a multi-agent Claude Code pipeline.`,
    items: ['Claude Code', 'Claude API', 'RAG', 'MCP', 'pgvector', 'AI Agents', 'GitHub Copilot', 'CLAUDE.md'],
  },
  {
    id: 'cloud',
    label: 'Cloud & DevOps',
    side: 'right',
    proof: 'Zero-downtime migration from AWS to Hetzner + Cloudflare with Terraform; tail latency from 28s to 1.9s.',
    items: ['AWS', 'Cloudflare', 'Hetzner', 'Terraform', 'Docker', 'Nginx', 'GitHub Actions', 'CI/CD'],
  },
  {
    id: 'int',
    label: 'Integrations',
    side: 'right',
    proof: `Braintree failover gateway shipped end to end; ${prod.messages} WhatsApp messages through the Meta Cloud API.`,
    items: ['Stripe', 'Braintree', 'WhatsApp API', 'Klaviyo', 'Yotpo', 'Swagger'],
  },
  {
    id: 'qa',
    label: 'Quality',
    side: 'right',
    proof: '100% unit-test coverage as a team standard, Playwright end to end, Sentry and Grafana in production.',
    items: ['Jest', 'Mocha', 'Playwright', 'Sentry', 'Grafana', 'Unit Testing'],
  },
]

// Mapping to Simple Icons slugs for the logo marquee. Only brands with a clean,
// recognizable mark are included - the rest live as text chips in the grid above.
export interface TechLogo {
  name: string
  slug: string
}

export const techLogos: TechLogo[] = [
  { name: 'TypeScript', slug: 'typescript' },
  { name: 'JavaScript', slug: 'javascript' },
  { name: 'Node.js', slug: 'nodedotjs' },
  { name: 'Vue.js', slug: 'vuedotjs' },
  { name: 'NestJS', slug: 'nestjs' },
  { name: 'React', slug: 'react' },
  { name: 'PostgreSQL', slug: 'postgresql' },
  { name: 'MongoDB', slug: 'mongodb' },
  { name: 'Redis', slug: 'redis' },
  { name: 'Elasticsearch', slug: 'elasticsearch' },
  { name: 'Docker', slug: 'docker' },
  { name: 'AWS', slug: 'amazonwebservices' },
  { name: 'GitHub Actions', slug: 'githubactions' },
  { name: 'Nginx', slug: 'nginx' },
  { name: 'Jest', slug: 'jest' },
  { name: 'Stripe', slug: 'stripe' },
  { name: 'Go', slug: 'go' },
  { name: 'Python', slug: 'python' },
  { name: 'PHP', slug: 'php' },
  { name: 'Sass', slug: 'sass' },
  { name: 'Claude', slug: 'claude' },
  { name: 'GitHub Copilot', slug: 'githubcopilot' },
]

export interface Role {
  company: string
  title: string
  period: string
  start: string
  context: string
  summary?: string
  bullets: string[]
  stack: string[]
}

export const experience: Role[] = [
  {
    company: 'Atriva',
    title: 'AI Engineer',
    period: 'Feb 2026 - Present',
    start: '2026',
    context: 'Remote, side project built to learn Claude Code and AI',
    summary:
      'Multi-tenant, WhatsApp-first CRM SaaS for Brazilian small businesses, in production since April 2026. Built with AI coding agents under my direction; architecture, specs, code review, infrastructure and production ownership are mine.',
    bullets: [
      `Scale: ${prod.tenants} active tenants, ${prod.users} users, ${prod.contacts} contacts and ${prod.deals} deals; clients closed R$${prod.wonBrl} (approx. US$${prod.wonUsd}) in deals tracked in the platform.`,
      'Product: full stack. NestJS / TypeScript API and React + Vite web app, with Playwright end-to-end tests.',
      `Messaging: core on the Meta Cloud API with ${prod.messages} WhatsApp messages (about ${prod.perMonth} per month) across ${prod.conversations} conversations, with 24h-window handling, approved templates and rate-paced bulk campaigns.`,
      `Architecture: event-driven and multi-tenant. ${prod.events}+ business events with idempotent handlers, retries with exponential backoff and jitter, dead-letter queues, HMAC-signed webhooks and row-level tenant isolation with RBAC.`,
      `AI: SDR agent (Claude + RAG on pgvector) with ${prod.sdr} interactions, deterministic human handoff, lead scoring, audio transcription and per-tenant token metering.`,
      'Performance: median API latency from 1.03s to 0.43s and tail latency from 28s to 1.9s by diagnosing HTTP/2 head-of-line blocking at the CDN edge; deal search from 30-60s to 24ms by removing a nested loop.',
      'Infrastructure: zero-downtime migration from AWS (ECS, RDS, CloudFront) to Hetzner + Cloudflare with Terraform; GitHub Actions deploys with rollback by image tag; Sentry and Grafana.',
      `Delivery: ${atriva.commits} commits and ${atriva.prs} PRs in ${atriva.months} months, directing a multi-agent Claude Code pipeline (planner, backend, frontend, review, QA) with two-stage review.`,
    ],
    stack: [
      'TypeScript',
      'Node.js',
      'NestJS',
      'TypeORM',
      'PostgreSQL',
      'pgvector',
      'Redis',
      'BullMQ',
      'React',
      'Vite',
      'Playwright',
      'Docker',
      'Terraform',
      'Cloudflare',
      'Sentry',
      'Grafana',
      'Claude Code',
      'Claude API',
    ],
  },
  {
    company: 'Lulus.com',
    title: 'Software Engineer',
    period: 'Apr 2021 - Oct 2026',
    start: '2021',
    context: 'Remote, contractor through BairesDev',
    summary:
      'Full-stack engineering for a high-traffic e-commerce platform.',
    bullets: [
      'Designed and shipped, end to end, Braintree as a backup payment gateway, giving checkout a failover path when the primary gateway degraded.',
      'Built webhook-driven integrations with Klaviyo, Braintree and Yotpo.',
      'Built and maintained NestJS and TypeScript microservices alongside the legacy PHP administration system, keeping the team standard of 100% unit-test coverage.',
      'Contributed to the Stripe integration, SEO health and the Vue.js + TypeScript frontend; partnered with Product Managers on revenue-impacting features.',
      'Daily AI-assisted development with Claude Code and GitHub Copilot, with CLAUDE.md conventions for AI-generated code.',
    ],
    stack: [
      'TypeScript',
      'Node.js',
      'NestJS',
      'Inversify',
      'Jest',
      'Vue.js',
      'PHP',
      'Go',
      'Stripe',
      'Braintree',
      'Klaviyo',
      'Yotpo',
      'Webhooks',
    ],
  },
  {
    company: 'Planhat',
    title: 'Software Engineer',
    period: 'Aug 2020 - Apr 2021',
    start: '2020',
    context: 'Remote',
    bullets: [
      'Built a Google Slides-like reporting application where users assemble presentations and reports from customizable widgets, with real-time data visualization and sharing.',
      'Developed features and fixed bugs across the core product in Node.js, backed by MongoDB for dynamic, real-time data.',
      'Supported the gradual modernization of a legacy AngularJS 1.5 and jQuery codebase toward Vue.js while shipping new features.',
      'Collaborated asynchronously with a fully remote, globally distributed team across time zones.',
    ],
    stack: [
      'Node.js',
      'MongoDB',
      'Vue.js',
      'AngularJS',
      'jQuery',
    ],
  },
  {
    company: 'Hoss',
    title: 'Software Engineer',
    period: 'May 2020 - Aug 2020',
    start: '2020',
    context: 'Remote, later acquired by Niantic',
    bullets: [
      'Built a Node.js SDK that captured outbound HTTP requests from customer applications and streamed them to internal services, powering observability dashboards for third-party API latency and reliability, with 100% test coverage.',
      'Built a Docker-based test-driver framework running test suites across Node.js, Python and C# SDKs.',
      'Developed backend services with the Serverless Framework and PostgreSQL.',
      'Designed and automated build and deployment pipelines with GitHub Actions.',
    ],
    stack: [
      'Node.js',
      'Serverless Framework',
      'PostgreSQL',
      'Docker',
      'Jest',
      'GitHub Actions',
      'Next.js',
    ],
  },
  {
    company: 'Kenoby',
    title: 'Software Engineer',
    period: 'Dec 2017 - Apr 2020',
    start: '2017',
    context: 'Remote, later acquired by Gupy',
    summary:
      'High-traffic recruiting SaaS platform. Joined as Full Stack Engineer and was promoted to Senior in October 2018.',
    bullets: [
      'Developed and maintained scalable Node.js backend services on PostgreSQL, MongoDB, Elasticsearch and Redis, each chosen for a different workload pattern.',
      'Built REST APIs with Koa.js, documented with Swagger, with clear contracts for frontend and partner consumers.',
      'Designed and maintained AWS infrastructure (EC2, S3, Nginx) and built CI/CD pipelines with Codeship.',
      'Implemented APM-based observability to track and improve backend request performance.',
      'Built frontend applications in React and AngularJS, styled with Sass and Bootstrap.',
      'Raised engineering standards through code reviews and testing with Jest, Mocha, Chai and Sinon.',
    ],
    stack: [
      'Node.js',
      'Koa.js',
      'PostgreSQL',
      'MongoDB',
      'Elasticsearch',
      'Redis',
      'AWS',
      'Jest',
      'Mocha',
      'React',
      'AngularJS',
      'Chai',
      'Sinon',
      'Sass',
      'Codeship',
    ],
  },
  {
    company: 'Command Alkon Brasil',
    title: 'Full Stack Developer',
    period: 'Apr 2016 - Dec 2017',
    start: '2016',
    context: 'São José do Rio Preto, Brazil, with the US team',
    bullets: [
      'Designed and built data2cloud, a Node.js service that offloaded millions of requests from the core application server.',
      'Built backend services in Node.js and Go for business-critical systems, with RESTful APIs in Express and Restify documented with Swagger.',
      'Maintained AWS Lambda functions for event-driven workloads.',
      'Built frontend and mobile applications with AngularJS and Ionic.',
      'Wrote unit and integration tests with Mocha, Jasmine, Karma and Protractor, and supported CI/CD on Jenkins.',
    ],
    stack: [
      'Node.js',
      'Go',
      'Express',
      'Restify',
      'AWS Lambda',
      'EC2',
      'Jenkins',
      'MongoDB',
      'MySQL',
      'AngularJS',
      'Ionic',
      'Protractor',
    ],
  },
  {
    company: 'Kboing Networks do Brasil',
    title: 'Full Stack Developer',
    period: 'Jul 2011 - Mar 2016',
    start: '2011',
    context: 'Brazil',
    bullets: [
      'Built and maintained large-scale, high-traffic web platforms (internet and intranet) with backend services and APIs in PHP and Python, integrating internal and third-party systems.',
      'Built service integrations in Node.js alongside the PHP and Python stack.',
      'Worked with MySQL and MongoDB across the platforms.',
      'Led development of an Android app (Cordova) that reached over 4 million downloads at its peak, supporting large-scale usage and long-term maintenance.',
    ],
    stack: [
      'PHP',
      'Python',
      'Node.js',
      'JavaScript',
      'MySQL',
      'MongoDB',
      'Cordova',
    ],
  },
]

export interface Language {
  name: string
  level: string
  proficiency: number
}

export const languages: Language[] = [
  { name: 'English', level: 'Full professional', proficiency: 90 },
  { name: 'Portuguese', level: 'Native', proficiency: 100 },
]

export const education = {
  degree: 'Technologist in Information Technology',
  school: 'Faculdade de Tecnologia do Estado de São Paulo (FATEC)',
  period: '2009 - 2011',
} as const
