#!/usr/bin/env node
/**
 * Build artifact & public distribution security audit (Section 14.4):
 * Verifies `lib/index.js`, `lib/client.js`, `scripts/colab_bridge.py`, and manifest files
 * contain ZERO personal paths, emails, tokens, private server URLs, unexpected externals,
 * or default-enabled mock mode.
 */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const failures = []

const requiredFiles = [
  'package.json',
  'cordis.patch.yml',
  'icon.svg',
  'locale/zh.json',
  'locale/en.json',
  'lib/index.js',
  'lib/index.d.ts',
  'lib/client.js',
  'scripts/colab_bridge.py',
  'LICENSE',
]

for (const rel of requiredFiles) {
  if (!existsSync(path.join(root, rel))) {
    failures.push(`Missing required distribution artifact: ${rel}`)
  }
}

const auditTargets = [
  'package.json',
  'cordis.patch.yml',
  'locale/zh.json',
  'locale/en.json',
  'lib/index.js',
  'lib/client.js',
  'scripts/colab_bridge.py',
]

const secretPatterns = [
  { label: 'hardcoded user home path', re: /\/Users\/(?!\[USER\])[A-Za-z0-9._-]+/g },
  { label: 'personal gmail address', re: /[A-Za-z0-9._%+-]+@gmail\.com/gi },
  { label: 'Google OAuth access token', re: /ya29\.[A-Za-z0-9._-]{10,}/g },
  { label: 'API secret key', re: /sk-[A-Za-z0-9_-]{20,}/g },
  { label: 'private LAN IP', re: /\b192\.168\.\d+\.\d+\b|\b10\.\d+\.\d+\.\d+\b/g },
]

for (const rel of auditTargets) {
  const full = path.join(root, rel)
  if (!existsSync(full)) continue
  const text = readFileSync(full, 'utf8')
  for (const pat of secretPatterns) {
    const m = pat.re.exec(text)
    pat.re.lastIndex = 0
    if (m) {
      failures.push(`${rel}: matched ${pat.label} (${m[0]})`)
    }
  }
}

// Verify client.js wrapper and allowed require() externals ONLY
const clientCode = readFileSync(path.join(root, 'lib/client.js'), 'utf8')
if (!clientCode.includes('window.__ModuleLoader__.load(')) {
  failures.push('lib/client.js: missing window.__ModuleLoader__.load wrapper')
}
const allowedExternals = new Set(['react', 'react/jsx-runtime', 'react-dom'])
for (const m of clientCode.matchAll(/\brequire\((["'`])([^"'`]+)\1\)/g)) {
  if (!allowedExternals.has(m[2])) {
    failures.push(`lib/client.js: unexpected external require("${m[2]}")`)
  }
}

// Verify primary button pairs DSH primary fill with DSH primary foreground (prevents white-on-white in Dark Mode)
if (clientCode.includes('--dsw-alias-button-primary-fill') && !clientCode.includes('--dsw-alias-label-primary-foreground')) {
  failures.push('lib/client.js: primary button must use --dsw-alias-label-primary-foreground for Dark/Light contrast')
}

// Verify production build does NOT enable mock mode by default
const hostCode = readFileSync(path.join(root, 'lib/index.js'), 'utf8')
if (/allowMockMode\s*=\s*true/.test(hostCode)) {
  failures.push('lib/index.js: allowMockMode must NOT be enabled by default')
}

if (failures.length > 0) {
  console.error('Bundle security & distribution audit FAILED:')
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}

console.log('Bundle security & distribution audit PASSED (0 secrets, 0 personal paths, valid DSH client externals).')
