import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { useSettingsStore } from './settings'

describe('settings store', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('provides provider defaults', () => {
    const store = useSettingsStore()
    expect(store.settings.asrProvider).toBe('browser')
    expect(store.settings.ttsProvider).toBe('local')
    expect(store.settings.llmProvider).toBe('local')
    expect(store.settings.localGatewayUrl).toBe('http://127.0.0.1:8787')
    expect(store.settings.localLlmModel).toBe('qwen2.5:1.5b')
    expect(store.settings.latencyMode).toBe('balanced')
    expect(store.settings.preferBrowserAsr).toBe(true)
    expect(store.settings.localLlmKeepAlive).toBe('30m')
    expect(store.settings.localLlmNumCtx).toBe(2048)
    expect(store.settings.cloudFallbackEnabled).toBe(false)
  })

  it('persists provider updates', async () => {
    const store = useSettingsStore()
    store.updateSettings({
      asrProvider: 'glm',
      ttsProvider: 'glm',
      llmProvider: 'glm',
      localGatewayUrl: 'http://127.0.0.1:9999',
      localLlmModel: 'qwen2.5:1.5b',
      localAsrModel: 'base',
      localTtsVoice: 'zh_CN-huayan-medium',
      latencyMode: 'fast',
      preferBrowserAsr: false,
      localLlmKeepAlive: '45m',
      localLlmNumCtx: 1024,
      cloudFallbackEnabled: true,
    })
    await nextTick()

    setActivePinia(createPinia())
    const restored = useSettingsStore()
    expect(restored.settings.asrProvider).toBe('glm')
    expect(restored.settings.ttsProvider).toBe('glm')
    expect(restored.settings.llmProvider).toBe('glm')
    expect(restored.settings.localGatewayUrl).toBe('http://127.0.0.1:9999')
    expect(restored.settings.localLlmModel).toBe('qwen2.5:1.5b')
    expect(restored.settings.localAsrModel).toBe('base')
    expect(restored.settings.latencyMode).toBe('fast')
    expect(restored.settings.preferBrowserAsr).toBe(false)
    expect(restored.settings.localLlmKeepAlive).toBe('45m')
    expect(restored.settings.localLlmNumCtx).toBe(1024)
    expect(restored.settings.cloudFallbackEnabled).toBe(true)
  })
})
