// Refresh the delivery numbers quoted for Atriva (commits on main, PRs opened
// against main, months since the repo was created) into src/data/stats.json.
//
// Atriva is a private repository, so this needs an authenticated `gh` CLI and
// runs locally (the weekly scheduled task), not in the public deploy workflow.
// Only aggregate counts are written; no repository names or contents leave it.
//
// Resilient by design: on any failure the existing snapshot is kept and the
// script exits 0, so a missing token never blocks the rest of the refresh.

import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../src/data/stats.json')

const QUERY = `{
  repository(owner: "jpaulodev", name: "Atriva") {
    createdAt
    defaultBranchRef { target { ... on Commit { history { totalCount } } } }
    pullRequests(baseRefName: "main") { totalCount }
  }
}`

function gh(query) {
  const out = execFileSync('gh', ['api', 'graphql', '-f', `query=${query}`], { encoding: 'utf8' })
  return JSON.parse(out).data
}

try {
  const repo = gh(QUERY).repository
  const commits = repo.defaultBranchRef.target.history.totalCount
  const prs = repo.pullRequests.totalCount
  const start = new Date(repo.createdAt)
  const now = new Date()
  const months = Math.max(1, Math.round((now - start) / (1000 * 60 * 60 * 24 * 30.44)))

  const prev = JSON.parse(readFileSync(OUT, 'utf8'))
  const payload = {
    ...prev,
    atriva: { commits, prs, months },
    updated: now.toISOString().slice(0, 10),
  }
  writeFileSync(OUT, JSON.stringify(payload, null, 2) + '\n')
  console.log(`✓ atriva: ${commits} commits, ${prs} PRs, ${months} months -> ${OUT}`)
} catch (err) {
  console.warn(`! atriva stats refresh failed (${err.message.split('\n')[0]}); keeping existing snapshot`)
}
