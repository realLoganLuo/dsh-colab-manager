#!/usr/bin/env node
/**
 * Production build script for dsh-colab-manager:
 * 1. Compiles Host Cordis entry (`src/index.ts`) -> `lib/index.js` (ESM for Node)
 * 2. Compiles Client UI entry (`src/client/index.tsx`) -> `lib/client.js` wrapped in
 *    DSH's `window.__ModuleLoader__.load({ id: 'dsh-colab-manager', factory })` contract
 *    with `react`, `react/jsx-runtime`, and `react-dom` externalized.
 * 3. Emits clean TypeScript declaration file `lib/index.d.ts`.
 */
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const libDir = path.join(root, 'lib')
const tmpDir = path.join(root, '.build-tmp')
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))

const bunCandidates = [
  process.env.BUN_BIN,
  path.join(os.homedir(), '.bun', 'bin', 'bun'),
  '/opt/homebrew/bin/bun',
  'bun',
].filter(Boolean)

const bunBin = bunCandidates.find((c) => c === 'bun' || existsSync(c)) ?? 'bun'

rmSync(libDir, { recursive: true, force: true })
rmSync(tmpDir, { recursive: true, force: true })
mkdirSync(libDir, { recursive: true })
mkdirSync(tmpDir, { recursive: true })

// 1. Host ESM bundle
execFileSync(
  bunBin,
  [
    'build',
    path.join(root, 'src', 'index.ts'),
    '--target=node',
    '--format=esm',
    '--outfile',
    path.join(libDir, 'index.js'),
  ],
  { stdio: 'inherit', cwd: root },
)

// 2. Client CJS bundle wrapped for DSH window.__ModuleLoader__
const rawClientPath = path.join(tmpDir, 'client.cjs')
execFileSync(
  bunBin,
  [
    'build',
    path.join(root, 'src', 'client', 'index.tsx'),
    '--target=browser',
    '--format=cjs',
    '--external=react',
    '--external=react/jsx-runtime',
    '--external=react-dom',
    '--define',
    'process.env.NODE_ENV="production"',
    '--outfile',
    rawClientPath,
  ],
  { stdio: 'inherit', cwd: root },
)

const rawClientCode = readFileSync(rawClientPath, 'utf8')
const wrappedClient = [
  `/**`,
  ` * ${pkg.name} v${pkg.version}`,
  ` * DeepSeek Harness client bundle (__ModuleLoader__ CJS factory).`,
  ` * License: ${pkg.license}`,
  ` */`,
  `window.__ModuleLoader__.load({`,
  `  id: ${JSON.stringify(pkg.name)},`,
  `  factory: (require) => {`,
  `    var module = { exports: {} };`,
  `    var exports = module.exports;`,
  rawClientCode,
  `    return module.exports;`,
  `  }`,
  `});`,
  ``,
].join('\n')

writeFileSync(path.join(libDir, 'client.js'), wrappedClient, 'utf8')

// 3. Emit TypeScript declarations for host entry
writeFileSync(
  path.join(libDir, 'index.d.ts'),
  [
    `export declare const name: 'dsh-colab-manager';`,
    `export declare const inject: string[];`,
    `export interface ColabManagerPluginConfig {`,
    `  colabBin?: string;`,
    `  colabPython?: string;`,
    `  bridgeScriptPath?: string;`,
    `  dataDir?: string;`,
    `  commandTimeoutMs?: number;`,
    `  createTimeoutMs?: number;`,
    `  allowMockMode?: boolean;`,
    `  waitlistIntervalMsOverride?: number;`,
    `  waitlistAutoReleaseMsOverride?: number;`,
    `}`,
    `export declare function apply(ctx: unknown, config?: ColabManagerPluginConfig): void;`,
    ``,
  ].join('\n'),
  'utf8',
)

chmodSync(path.join(root, 'scripts', 'colab_bridge.py'), 0o755)
rmSync(tmpDir, { recursive: true, force: true })

console.log(`Built ${pkg.name} v${pkg.version}:`)
console.log(`  - ${path.join(libDir, 'index.js')}`)
console.log(`  - ${path.join(libDir, 'client.js')}`)
console.log(`  - ${path.join(libDir, 'index.d.ts')}`)
