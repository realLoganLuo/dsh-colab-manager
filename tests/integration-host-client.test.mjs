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
    if (spec === 'react-dom') return { createPortal: (node) => node }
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
  assert.deepEqual(
    Object.keys(locales.dshColabManager.zh).sort(),
    Object.keys(locales.dshColabManager.en).sort(),
    'zh and en locale dictionaries must have 100% key parity',
  )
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
    assert.ok(routes.has('/api/dsh-colab-manager/waitlist/start'))
    assert.ok(routes.has('/api/dsh-colab-manager/waitlist/stop'))
    assert.ok(routes.has('/api/dsh-colab-manager/waitlist/acknowledge'))
    assert.ok(routes.has('/api/dsh-colab-manager/waitlist/release'))
    assert.ok(routes.has('/api/dsh-colab-manager/waitlist/status'))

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

async function waitForCondition(predicate, timeoutMs = 4000, stepMs = 20) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return true
    await new Promise((r) => setTimeout(r, stepMs))
  }
  return predicate()
}

test('Waitlist retries after 503, claims on next tick, attaches runtime, and sets autoReleaseAt', async () => {
  const tmpDir = makeTempDir()
  const baseMock = new MockColabProvider('healthy')
  let createCalls = 0
  const customProvider = {
    getCapabilities: () => baseMock.getCapabilities(),
    fetchSnapshot: (opts) => baseMock.fetchSnapshot(opts),
    listRuntimes: (opts) => baseMock.listRuntimes(opts),
    async createRuntime(req) {
      createCalls++
      if (createCalls === 1) {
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
    waitlistIntervalMsOverride: 80,
    waitlistAutoReleaseMsOverride: 500,
  })
  try {
    const startRes = await host.startWaitlist({
      targets: ['A100:hm'],
      intervalMinutes: 5,
      autoReleaseMinutes: 20,
    })
    assert.equal(startRes.ok, true)

    const claimedOk = await waitForCondition(() => host.getWaitlistState().status === 'claimed')
    assert.equal(claimedOk, true, `expected claimed, got ${host.getWaitlistState().status}`)
    assert.ok(createCalls >= 2)

    const wl = host.getWaitlistState()
    assert.equal(wl.claimedTarget, 'A100:hm')
    assert.ok(wl.claimedSessionName)
    assert.ok(wl.autoReleaseAt)
    assert.ok(Date.parse(wl.autoReleaseAt) > Date.now() - 1000)

    const ov = await host.getOverview({ forceRefresh: true })
    assert.equal(ov.runtimeState, 'CONNECTED')
    assert.equal(ov.activeRuntime?.name, wl.claimedSessionName)
    assert.equal(ov.waitlist.status, 'claimed')

    // stopWaitlist() while claimed must NOT kill the claimed VM
    const stopRes = await host.stopWaitlist()
    assert.equal(stopRes.overview.waitlist.status, 'claimed')
    assert.equal(stopRes.overview.runtimes.length, 1)

    // acknowledgeWaitlist() cancels auto-release timer and keeps VM connected past timeout
    const ackRes = await host.acknowledgeWaitlist()
    assert.equal(ackRes.ok, true)
    assert.equal(ackRes.overview.waitlist.status, 'acknowledged')
    assert.equal(ackRes.overview.waitlist.autoReleaseAt, null)
    assert.equal(ackRes.overview.activeRuntime?.name, wl.claimedSessionName)

    // Wait longer than waitlistAutoReleaseMsOverride (500ms) to prove timer was cancelled
    await new Promise((r) => setTimeout(r, 650))
    const afterWait = await host.getOverview({ forceRefresh: true })
    assert.equal(afterWait.waitlist.status, 'acknowledged')
    assert.equal(afterWait.runtimes.length, 1)
    assert.equal(afterWait.activeRuntime?.name, wl.claimedSessionName)

    // releaseWaitlist() terminates VM immediately and resets state to idle
    const relRes = await host.releaseWaitlist()
    assert.equal(relRes.ok, true)
    assert.equal(relRes.overview.waitlist.status, 'idle')
    assert.equal(relRes.overview.runtimes.length, 0)
    assert.equal(relRes.overview.activeRuntime, null)

    // Manually terminating a claimed waitlist VM cancels auto-release and resets waitlist to idle
    await host.startWaitlist({ targets: ['L4'], intervalMinutes: 5, autoReleaseMinutes: 20 })
    const claimedAgain = await waitForCondition(() => host.getWaitlistState().status === 'claimed')
    assert.equal(claimedAgain, true)
    const manualSession = host.getWaitlistState().claimedSessionName
    assert.ok(manualSession)
    const manualTerm = await host.terminateRuntime({ target: manualSession, confirmed: true })
    assert.equal(manualTerm.overview.waitlist.status, 'idle')
    assert.equal(manualTerm.overview.waitlist.autoReleaseAt, null)
    assert.equal(manualTerm.overview.waitlist.claimedSessionName, null)
    assert.equal(manualTerm.overview.runtimes.length, 0)
    await new Promise((r) => setTimeout(r, 600))
    assert.equal(host.getWaitlistState().status, 'idle', 'auto-release timer must not fire after manual terminate')
  } finally {
    host.dispose()
    rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('Waitlist auto-releases unacknowledged claimed VM after timeout (with terminate retry) and cleans up on stop/dispose', async () => {
  const tmpDir = makeTempDir()
  const baseMock = new MockColabProvider('healthy')
  let terminateCalls = 0
  let createCalls = 0
  const customProvider = {
    getCapabilities: () => baseMock.getCapabilities(),
    fetchSnapshot: (opts) => baseMock.fetchSnapshot(opts),
    listRuntimes: (opts) => baseMock.listRuntimes(opts),
    createRuntime(req) {
      createCalls++
      return baseMock.createRuntime(req)
    },
    probeAcceleratorCapacity: (req) => baseMock.probeAcceleratorCapacity(req),
    async terminateRuntime(target) {
      terminateCalls++
      if (terminateCalls === 1) {
        throw new Error('HTTP 503 transient terminate failure')
      }
      return baseMock.terminateRuntime(target)
    },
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
    waitlistIntervalMsOverride: 80,
    waitlistAutoReleaseMsOverride: 150,
  })
  try {
    await host.startWaitlist({ targets: ['L4'], intervalMinutes: 5, autoReleaseMinutes: 20 })
    const claimed = await waitForCondition(() => host.getWaitlistState().status === 'claimed')
    assert.equal(claimed, true)

    // Wait for unacknowledged auto-release (retries terminateRuntime on first 503 failure)
    const released = await waitForCondition(() => host.getWaitlistState().status === 'auto_released', 3000)
    assert.equal(released, true, `expected auto_released, got ${host.getWaitlistState().status}`)
    assert.equal(terminateCalls, 2)
    const afterAuto = await host.getOverview({ forceRefresh: true })
    assert.equal(afterAuto.runtimes.length, 0)
    assert.equal(afterAuto.activeRuntime, null)
    assert.match(afterAuto.waitlist.lastMessage ?? '', /自动归还/)

    // Now test active runtime skip + stopWaitlist() resets cleanly
    await host.createRuntime({ accelerator: 'T4', sessionName: 'existing-t4', confirmedCost: true })
    const createsBeforeSkip = createCalls
    await host.startWaitlist({ targets: ['G4'], intervalMinutes: 5, autoReleaseMinutes: 20 })
    await new Promise((r) => setTimeout(r, 150))
    assert.equal(createCalls, createsBeforeSkip, 'must skip allocation when activeRuntime is already attached')
    const stopped = await host.stopWaitlist()
    assert.equal(stopped.overview.waitlist.status, 'idle')

    // Dispose cleans up timers cleanly
    await host.disconnectClient()
    await host.startWaitlist({ targets: ['G4'], intervalMinutes: 5, autoReleaseMinutes: 20 })
    host.dispose()
    const createsAtDispose = createCalls
    await new Promise((r) => setTimeout(r, 200))
    assert.equal(createCalls, createsAtDispose, 'disposed host must not fire waitlist retries')
  } finally {
    host.dispose()
    rmSync(tmpDir, { recursive: true, force: true })
  }
})
