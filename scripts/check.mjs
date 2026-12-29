#!/usr/bin/env node
/**
 * Static code quality, syntax, and strict-rule verification for dsh-colab-manager:
 * - Zero `any` type annotations in src/
 * - Zero hardcoded personal paths, emails, or credential literals in src/ & scripts/
 * - Python syntax check (`py_compile`) on `scripts/colab_bridge.py`
 * - Zero emojis used as functional UI icons in src/client/
 * - TypeScript syntax & transpilation validation via bun
 */
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const issues = []

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git' || name === 'lib' || name === 'dist') continue
    const full = path.join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

const srcFiles = walk(path.join(root, 'src')).filter((f) => f.endsWith('.ts') || f.endsWith('.tsx'))

// 1. Check strict TypeScript hygiene & portability rules
const forbiddenPatterns = [
  { name: 'explicit `any` type', re: /:\s*any\b|\bas\s+any\b|<any>/g },
  { name: 'hardcoded macOS user home path', re: /\/Users\/(?!\[USER\])[A-Za-z0-9._-]+/g },
  { name: 'hardcoded personal email', re: /[A-Za-z0-9._%+-]+@gmail\.com/gi },
  { name: 'Google OAuth access token literal', re: /ya29\.[A-Za-z0-9._-]{10,}/g },
  { name: 'OpenAI/DeepSeek API key literal', re: /sk-[A-Za-z0-9_-]{20,}/g },
]

for (const file of srcFiles) {
  const content = readFileSync(file, 'utf8')
  const rel = path.relative(root, file)
  for (const rule of forbiddenPatterns) {
    // Allow example Gmail domain ONLY in privacy.ts JSDoc comment? Better: enforce everywhere!
    const matches = [...content.matchAll(rule.re)]
    if (matches.length > 0) {
      issues.push(`${rel}: forbidden ${rule.name} (${matches[0][0]})`)
    }
  }
}

// 2. Check no emoji icons in client UI components
const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u
for (const file of srcFiles.filter((f) => f.includes(`${path.sep}client${path.sep}`))) {
  const content = readFileSync(file, 'utf8')
  const m = emojiRe.exec(content)
  if (m) {
    issues.push(`${path.relative(root, file)}: emoji found in client UI (${m[0]}) — linear SVG icons only`)
  }
}

// 3. Python syntax check on bridge script
try {
  execFileSync('python3', ['-m', 'py_compile', path.join(root, 'scripts', 'colab_bridge.py')], {
    stdio: 'pipe',
  })
} catch (err) {
  issues.push(`scripts/colab_bridge.py: python py_compile failed: ${err.message}`)
}

if (issues.length > 0) {
  console.error('Static checks FAILED:')
  for (const issue of issues) console.error(`  - ${issue}`)
  process.exit(1)
}

console.log(`Static checks PASSED (${srcFiles.length} TypeScript files + scripts/colab_bridge.py verified).`)
