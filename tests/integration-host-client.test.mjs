import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { apply, ColabManagerHost, MockColabProvider, name as hostPluginName } from '../lib/index.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function makeTempDir() {
  return mkdtempSync(path.join(os.tmpdir(), 'dsh-colab-manager-test-'))
}

test('Client bundle loads cleanly via window.__ModuleLoader__.load and mounts all official DSH slots', () => {
  const code = readFileSync(path.join(root, 'lib/client.js'), 'utf8')
  let loaded = null
  const sandbox = {
    window: {
      __ModuleLoader__: {
        load(def) { loaded = def },
      },
    },
    fetch: () => Promise.resolve(new Response(JSON.stringify({ ok: false }), { status: 500 })),
    AbortController,
    console,
  }
  vm.runInNewContext(code, sandbox)
  assert.ok(loaded)
  assert.equal(loaded.id, 'dsh-colab-manager')

  const fakeReact = {
    useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
    useEffect: () => {},
    useCallback: (fn) => fn,
    useRef: (init) => ({ current: init }),
  }
  const fakeJsx = {
    jsx: (type, props) => ({ type, props }),
    jsxs: (type, props) => ({ type, props }),
    Fragment: Symbol('Fragment'),
  }

  const mod = loaded.factory((spec) => {
    if (spec === 'react') return fakeReact
    if (spec === 'react/jsx-runtime') return fakeJsx
    throw new Error(`Unexpected require: ${spec}`)
  })

  assert.equal(mod.name, 'dsh-colab-manager')
  assert.deepEqual([...mod.inject], ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'])

  const locales = {}
  const tabs = []
  const slots = []
  const shortcuts = []
  const disposers = []

  const ctx = {
    effect(fn) {
      const d = fn()
      if (typeof d === 'function') disposers.push(d)
    },
    inject(deps, cb) {
      if (deps.includes('shortcuts')) cb(ctx)
    },
    locale: {
      register(ns, dicts) {
        locales[ns] = dicts
        return () => {}
      },
      bind(ns) {
        return (key) => locales[ns]?.zh?.[key] ?? key
      },
    },
    sidebarRight: {
      openTab() {},
      commandTarget: () => ({ paneId: 'p1' }),
      openTabFromTarget() {},
    },
    sidebarRightTabs: {
      register(def) {
        tabs.push(def)
        return () => {}
      },
    },
    shortcuts: {
      register(cmd) {
        shortcuts.push(cmd)
        return () => {}
      },
    },
    slots: {
      inject(_name, fn) { return fn() },
      register(desc, comp) {
        slots.push({ desc, comp })
        return () => {}
      },
    },
  }

  mod.apply(ctx)

  assert.ok(locales.dshColabManager?.zh)
  assert.ok(locales.dshColabManager?.en)
  assert.equal(tabs.length, 1)
  assert.equal(tabs[0].id, 'dsh-colab-manager')
  assert.equal(tabs[0].kind, 'colab-manager')
  assert.equal(tabs[0].guide[0].order, 40)
  assert.ok(tabs[0].guide[0].order > 30, 'must appear below browser (order 30)')
  assert.equal(tabs[0].guide[0].title(), 'Colab 资源管理')
  assert.equal(tabs[0].guide[0].description(), '查看算力额度与管理 GPU 连接')

  const slotKeys = slots.map((s) => `${s.desc.name}:${s.desc.key ?? s.desc.id}`).sort()
  assert.deepEqual(slotKeys, [
    'conversation.input.dock:colab-manager-status',
    'sidebar.right.pane.tab.title:dsh-colab-manager',
    'sidebar.right.pane.tab:dsh-colab-manager',
    'sidebar.right.tab.guide.entry:dsh-colab-manager',
  ])
  assert.equal(shortcuts.length, 1)
  assert.equal(shortcuts[0].id, 'colab.manager.open')

  // Teardown cleanly
  for (const d of disposers) d()
})

test('Host Cordis plugin registers all routes, guards mock mode in production, and cleans up on dispose', async () => {
  const tmpDir = makeTempDir()
  try {
    assert.equal(hostPluginName, 'dsh-colab-manager')
    const routes = new Map()
    const cleanups = []
    const ctx = {
      effect(fn) {
        const d = fn()
        if (typeof d === 'function') cleanups.push(d)
      },
      inject(deps, cb) {
        assert.deepEqual(deps, ['connection'])
        cb(ctx)
      },
      get(key) {
        if (key === 'connection') {
          return {
            fetch: {
              register(route) {
                routes.set(route.path, route)
                return () => routes.delete(route.path)
              },
            },
          }
        }
        return undefined
      },
      logger: { info() {}, warn() {}, error() {} },
    }

    // Default production config: allowMockMode is false!
    apply(ctx, { dataDir: tmpDir, provider: new MockColabProvider('healthy') })

    assert.ok(routes.has('/api/dsh-colab-manager/overview'))
    assert.ok(routes.has('/api/dsh-colab-manager/sessions'))
    assert.ok(routes.has('/api/dsh-colab-manager/runtime/create'))
    assert.ok(routes.has('/api/dsh-colab-manager/runtime/connect'))
    assert.ok(routes.has('/api/dsh-colab-manager/runtime/disconnect'))
    assert.ok(routes.has('/api/dsh-colab-manager/runtime/reconnect'))
    assert.ok(routes.has('/api/dsh-colab-manager/runtime/terminate'))
    assert.ok(routes.has('/api/dsh-colab-manager/runtime/switch'))
    assert.ok(routes.has('/api/dsh-colab-manager/runtime/metrics'))
    assert.ok(routes.has('/api/dsh-colab-manager/settings/update'))
    assert.ok(routes.has('/api/dsh-colab-manager/availability/probe'))
    assert.ok(routes.has('/api/dsh-colab-manager/availability/stop'))
    assert.ok(routes.has('/api/dsh-colab-manager/availability/status'))

    // Mock switching is refused when allowMockMode is false
    const mockRes = await routes.get('/api/dsh-colab-manager/mock/scenario').fetch(
      new Request('http://localhost/api/dsh-colab-manager/mock/scenario', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ scenario: 'zero_balance' }),
      }),
    )
    const mockJson = await mockRes.json()
    assert.equal(mockJson.ok, false)

    // Terminate without confirmation is rejected
    const termRes = await routes.get('/api/dsh-colab-manager/runtime/terminate').fetch(
      new Request('http://localhost/api/dsh-colab-manager/runtime/terminate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ target: 's1', confirmed: false }),
      }),
    )
    const termJson = await termRes.json()
    assert.equal(termJson.ok, false)

    // Unmount cleans all routes
    for (const c of cleanups) c()
    assert.equal(routes.size, 0)
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('Full Runtime lifecycle: create, connect, disconnect (keeps VM), reconnect, metrics, switch, terminate', async () => {
  const tmpDir = makeTempDir()
  const host = new ColabManagerHost({
    dataDir: tmpDir,
    allowMockMode: true,
    initialMockScenario: 'healthy',
  })
  try {
    const ov0 = await host.getOverview({ forceRefresh: true })
    assert.equal(ov0.account.authState, 'AUTHENTICATED')
    assert.equal(ov0.account.maskedEmail, 'm***r@example.com')
    assert.equal(ov0.quota.currentBalance, 520.5)
    assert.equal(ov0.runtimes.length, 0)

    // Create without cost confirmation must fail
    await assert.rejects(() => host.createRuntime({ accelerator: 'L4', confirmedCost: false }))

    // Create with cost confirmation succeeds and attaches client
    const created = await host.createRuntime({
      accelerator: 'L4',
      sessionName: 'test-l4-1',
      confirmedCost: true,
    })
    assert.equal(created.target, 'test-l4-1')
    assert.equal(created.overview.activeRuntime?.name, 'test-l4-1')
    assert.equal(created.overview.activeRuntime?.origin, 'plugin_managed')
    assert.equal(created.overview.runtimeState, 'CONNECTED')

    // GPU metrics sampling works on connected runtime
    const metrics = await host.getMetrics('test-l4-1')
    assert.equal(metrics.available, true)
    assert.equal(metrics.provenance, 'runtime_sampled')
    assert.ok(metrics.vramTotalMb && metrics.vramTotalMb > 0)

    // Disconnect detaches client ONLY; remote VM stays running and warning is returned
    const disc = await host.disconnectClient()
    assert.match(disc.warning ?? '', /持续消耗 Compute Units/)
    assert.equal(disc.overview.activeRuntime, null)
    assert.equal(disc.overview.runtimes.length, 1)

    // Reconnect reattaches existing VM without creating a duplicate instance
    const rec = await host.reconnectRuntime()
    assert.equal(rec.overview.activeRuntime?.name, 'test-l4-1')
    assert.equal(rec.overview.runtimes.length, 1)

    // Switch GPU releasing previous runtime cleanly
    const sw = await host.switchGpu({
      targetAccelerator: 'A100',
      sessionName: 'test-a100-2',
      releasePreviousTarget: 'test-l4-1',
      confirmedRisk: true,
    })
    assert.equal(sw.overview.runtimes.length, 1)
    assert.equal(sw.overview.activeRuntime?.name, 'test-a100-2')

    // Terminate with confirmation releases remote VM
    const term = await host.terminateRuntime({ target: 'test-a100-2', confirmed: true })
    assert.equal(term.overview.runtimes.length, 0)
    assert.equal(term.overview.activeRuntime, null)
  } finally {
    host.dispose()
    rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('Mock scenarios cover zero_balance, no_gpus, allocation_failed, auth_expired, multi_runtime, bootstrap_502, incomplete_data, unsupported_capability', async () => {
  const tmpDir = makeTempDir()
  const host = new ColabManagerHost({
    dataDir: tmpDir,
    allowMockMode: true,
    initialMockScenario: 'zero_balance',
  })
  try {
    // zero_balance
    const zb = await host.getOverview({ forceRefresh: true })
    assert.equal(zb.quota.currentBalance, 0)
    assert.equal(zb.lowBalanceWarning, true)
    const l4 = zb.accelerators.find((a) => a.code === 'L4')
    assert.equal(l4?.availabilityState, 'INSUFFICIENT_QUOTA')
    await assert.rejects(() => host.createRuntime({ accelerator: 'L4', confirmedCost: true }))

    // no_gpus
    host.setMockScenario('no_gpus')
    const ng = await host.getOverview({ forceRefresh: true })
    assert.equal(ng.accelerators.filter((a) => a.variant === 'GPU').length, 0)

    // allocation_failed (HTTP 412)
    host.setMockScenario('allocation_failed')
    await host.getOverview({ forceRefresh: true })
    await assert.rejects(
      () => host.createRuntime({ accelerator: 'H100', confirmedCost: true }),
      (err) => err.code === 'GPU_ALLOCATION_REFUSED',
    )
    const after412 = await host.getOverview({ forceRefresh: true })
    assert.equal(after412.accelerators.find((a) => a.code === 'H100')?.availabilityState, 'NO_CAPACITY')

    // auth_expired + sign-out + re-login
    host.setMockScenario('auth_expired')
    const ae = await host.getOverview({ forceRefresh: true })
    assert.equal(ae.account.authState, 'EXPIRED')
    assert.equal(ae.quota.provenance, 'unavailable')

    // multi_runtime distinguishes external session vs plugin session
    host.setMockScenario('multi_runtime')
    const mr = await host.getOverview({ forceRefresh: true })
    assert.equal(mr.runtimes.length, 2)
    assert.equal(mr.runtimes.find((r) => r.name === 'dsh-qwen4')?.origin, 'external')

    // bootstrap_502 -> classified at model_loading layer with HTTP 502
    host.setMockScenario('bootstrap_502')
    await assert.rejects(
      () => host.getOverview({ forceRefresh: true }),
      (err) => err.code === 'COLAB_BOOTSTRAP_CONNECTION_LOST' && err.httpStatus === 502,
    )

    // incomplete_data -> missing keys NOT fabricated on quota object
    host.setMockScenario('incomplete_data')
    const inc = await host.getOverview({ forceRefresh: true })
    assert.equal(Object.hasOwn(inc.quota, 'currentBalance'), true)
    assert.equal(Object.hasOwn(inc.quota, 'consumptionRateHourly'), false)
    assert.equal(Object.hasOwn(inc.quota, 'assignmentsCount'), false)

    // unsupported_capability
    host.setMockScenario('unsupported_capability')
    const unsup = await host.getOverview({ forceRefresh: true })
    assert.equal(unsup.capabilities.createRuntime.level, 'unsupported')
    await assert.rejects(
      () => host.createRuntime({ accelerator: 'T4', confirmedCost: true }),
      (err) => err.code === 'UNSUPPORTED_CAPABILITY',
    )
  } finally {
    host.dispose()
    rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('Optional LocalModelServiceAdapter reads redacted proxy diagnostics without modifying config', async () => {
  const tmpDir = makeTempDir()
  const modelDir = path.join(tmpDir, 'colab-qwen4')
  mkdirSync(path.join(modelDir, 'run'), { recursive: true })
  writeFileSync(
    path.join(modelDir, 'settings.json'),
    JSON.stringify({ sessionName: 'dsh-qwen4', model: 'qwen4-35b', gpuPreference: ['G4', 'A100', 'L4'] }),
  )
  writeFileSync(
    path.join(modelDir, 'run', 'proxy.log'),
    '[2026-12-29T03:52:54.928Z] Proxy error: Colab bootstrap failed (exit 1): RuntimeError("Connection was lost.") Bearer secret999999\n',
  )

  const host = new ColabManagerHost({
    dataDir: path.join(tmpDir, 'state'),
    allowMockMode: true,
    initialMockScenario: 'healthy',
  })
  try {
    host.updateSettings({
      enableLocalModelAdapter: true,
      localModelConfigPath: path.join(modelDir, 'settings.json'),
    })
    const diag = await host.getSessionsAndDiagnostics()
    assert.equal(diag.modelService.configured, true)
    assert.equal(diag.modelService.proxyState, 'error')
    assert.equal(diag.modelService.sessionName, 'dsh-qwen4')
    assert.ok(diag.modelService.recentDiagnostics.length >= 1)
    assert.doesNotMatch(diag.modelService.lastSummary ?? '', /secret999999/)
    assert.equal(diag.layers.length, 8)

    // Settings persist across host restart
    host.dispose()
    const host2 = new ColabManagerHost({
      dataDir: path.join(tmpDir, 'state'),
      allowMockMode: true,
      initialMockScenario: 'healthy',
    })
    assert.equal(host2.getSettings().localModelConfigPath, path.join(modelDir, 'settings.json'))
    host2.dispose()
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('HTTP 503 allocation marks GPU NO_CAPACITY immediately and sequential availability probing updates states cleanly', async () => {
  const tmpDir = makeTempDir()
  const baseMock = new MockColabProvider('healthy')
  let fail503 = true
  const customProvider = {
    getCapabilities: () => baseMock.getCapabilities(),
    fetchSnapshot: (opts) => baseMock.fetchSnapshot(opts),
    listRuntimes: (opts) => baseMock.listRuntimes(opts),
    async createRuntime(req) {
      if (fail503) {
        throw new Error('Failed to issue request POST https://colab.research.google.com/tun/m/assign: Service Unavailable (HTTP 503)')
      }
      return baseMock.createRuntime(req)
    },
    probeAcceleratorCapacity: (req) => baseMock.probeAcceleratorCapacity(req),
    terminateRuntime: (t) => baseMock.terminateRuntime(t),
    restartKernel: (n) => baseMock.restartKernel(n),
    getMetrics: (n) => baseMock.getMetrics(n),
    startAuthLogin: () => baseMock.startAuthLogin(),
    signOut: () => baseMock.signOut(),
    dispose: () => baseMock.dispose(),
  }

  const host = new ColabManagerHost({
    dataDir: tmpDir,
    provider: customProvider,
    allowMockMode: false,
  })
  try {
    // 1. Settings clamp intervalMinutes < 10 to 10
    const updatedSettings = host.updateSettings({
      availabilityProbe: {
        enabled: false,
        intervalMinutes: 2,
        targets: ['G4', 'A100:hm', 'A100'],
      },
    })
    assert.equal(updatedSettings.availabilityProbe.intervalMinutes, 10)
    assert.deepEqual(updatedSettings.availabilityProbe.targets, ['G4', 'A100:hm', 'A100'])

    // 2. Initial overview + failed 503 allocation marks A100 NO_CAPACITY immediately
    await host.getOverview({ forceRefresh: true })
    await assert.rejects(
      () => host.createRuntime({ accelerator: 'A100', highMem: true, confirmedCost: true }),
      (err) => err.code === 'GPU_ALLOCATION_SERVICE_UNAVAILABLE' && /无可用容量/.test(err.title),
    )
    const after503 = await host.getOverview({ forceRefresh: true })
    const a100After503 = after503.accelerators.find((a) => a.code === 'A100')
    assert.equal(a100After503?.availabilityState, 'NO_CAPACITY')
    assert.equal(a100After503?.highMemProbeResult?.status, 'no_capacity')
    assert.equal(a100After503?.highMemProbeResult?.httpStatus, 503)

    // 3. Sequential probe marks G4, A100:hm, A100 as available with zero leaked runtimes
    fail503 = false
    const startRes = host.startAvailabilityProbe(['G4', 'A100:hm', 'A100'])
    assert.equal(startRes.started, true)

    let waitTries = 0
    while (host.getAvailabilityProbeStatus().state.running && waitTries < 50) {
      await new Promise((r) => setTimeout(r, 100))
      waitTries++
    }
    const status = host.getAvailabilityProbeStatus()
    assert.equal(status.state.running, false)
    assert.equal(status.state.completedCount, 3)
    assert.equal(status.state.results.G4?.status, 'available')
    assert.equal(status.state.results['A100:hm']?.status, 'available')
    assert.equal(status.state.results.A100?.status, 'available')
    assert.equal((await host.getOverview({ forceRefresh: true })).runtimes.length, 0)
    assert.equal(status.accelerators.find((a) => a.code === 'G4')?.availabilityState, 'AVAILABLE')
    assert.equal(status.accelerators.find((a) => a.code === 'A100')?.availabilityState, 'AVAILABLE')
  } finally {
    host.dispose()
    rmSync(tmpDir, { recursive: true, force: true })
  }
})
