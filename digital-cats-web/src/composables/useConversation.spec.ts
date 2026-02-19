import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createConversationEngine } from './useConversation'
import { useConversationStore } from '@/stores/conversation'
import { useSettingsStore } from '@/stores/settings'

describe('useConversation engine', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    const settings = useSettingsStore()
    settings.updateSettings({
      preferBrowserAsr: false,
    })
  })

  it('exposes capture lifecycle methods', () => {
    const engine = createConversationEngine()
    expect(engine.startCapture).toBeTypeOf('function')
    expect(engine.stopCaptureAndProcess).toBeTypeOf('function')
    expect(engine.cancel).toBeTypeOf('function')
    expect(engine.reconfigure).toBeTypeOf('function')
  })

  it('processes local conversation without api key', async () => {
    const settings = useSettingsStore()
    settings.updateSettings({
      apiKey: '',
      asrProvider: 'local',
      llmProvider: 'local',
      voiceEnabled: false,
    })

    const engine = createConversationEngine({
      recorderFactory: () =>
        ({
          setVolumeCallback: vi.fn(),
          start: vi.fn().mockResolvedValue(undefined),
          stop: vi.fn().mockResolvedValue(new Blob(['a'], { type: 'audio/webm' })),
          cancel: vi.fn(),
        }) as never,
      localAsrFactory: () => ({
        recognize: vi.fn().mockResolvedValue({ text: '你好' }),
      }),
      localLlmFactory: () => ({
        chat: vi.fn().mockResolvedValue({ content: '你好主人喵~', emotion: 'happy' }),
        clearHistory: vi.fn(),
      }),
    })

    await engine.startCapture()
    await engine.stopCaptureAndProcess()

    const store = useConversationStore()
    expect(store.status).toBe('idle')
    expect(store.messages.length).toBe(2)
    expect(store.messages[1]?.content).toContain('你好主人')
  })

  it('falls back to browser asr on local asr error', async () => {
    const settings = useSettingsStore()
    settings.updateSettings({
      apiKey: '',
      asrProvider: 'local',
      llmProvider: 'local',
      voiceEnabled: false,
    })

    const engine = createConversationEngine({
      recorderFactory: () =>
        ({
          setVolumeCallback: vi.fn(),
          start: vi.fn().mockResolvedValue(undefined),
          stop: vi.fn().mockResolvedValue(new Blob(['a'], { type: 'audio/webm' })),
          cancel: vi.fn(),
        }) as never,
      localAsrFactory: () => ({
        recognize: vi.fn().mockRejectedValue(new Error('Failed to fetch')),
      }),
      browserAsrFactory: () => ({
        isSupported: () => true,
        start: vi.fn().mockResolvedValue(''),
        stop: vi.fn(),
      }),
      localLlmFactory: () => ({
        chat: vi.fn(),
        clearHistory: vi.fn(),
      }),
    })

    await engine.startCapture()
    await engine.stopCaptureAndProcess()

    const store = useConversationStore()
    expect(settings.settings.asrProvider).toBe('browser')
    expect(store.status).toBe('error')
    expect(store.errorMessage).toContain('已自动切换为浏览器内置识别')
  })

  it('falls back to browser tts on local tts error', async () => {
    const settings = useSettingsStore()
    settings.updateSettings({
      apiKey: '',
      asrProvider: 'browser',
      ttsProvider: 'local',
      llmProvider: 'local',
      voiceEnabled: true,
    })

    const browserSpeak = vi.fn().mockImplementation(async (_text, options) => {
      options?.onEnd?.()
    })

    const engine = createConversationEngine({
      browserAsrFactory: () => ({
        isSupported: () => true,
        start: vi.fn().mockResolvedValue('你好'),
        stop: vi.fn(),
      }),
      localLlmFactory: () => ({
        chat: vi.fn().mockResolvedValue({ content: '你好主人', emotion: 'happy' }),
        clearHistory: vi.fn(),
      }),
      localTtsFactory: () => ({
        synthesize: vi.fn().mockRejectedValue(new Error('本地语音合成失败（HTTP 503）')),
        releaseAudioUrl: vi.fn(),
      }),
      browserTtsFactory: () => ({
        isSupported: () => true,
        speak: browserSpeak,
        stop: vi.fn(),
      }),
    })

    await engine.startCapture()
    await engine.stopCaptureAndProcess()

    const store = useConversationStore()
    expect(settings.settings.ttsProvider).toBe('browser')
    expect(browserSpeak).toHaveBeenCalled()
    expect(store.errorMessage).toContain('已自动切换为浏览器内置语音')
  })

  it('does not fallback to glm llm when cloud fallback disabled', async () => {
    const settings = useSettingsStore()
    settings.updateSettings({
      apiKey: 'test-key',
      asrProvider: 'browser',
      llmProvider: 'local',
      cloudFallbackEnabled: false,
      voiceEnabled: false,
    })

    const glmChat = vi.fn().mockResolvedValue({ content: '云端回复', emotion: 'neutral' })

    const engine = createConversationEngine({
      browserAsrFactory: () => ({
        isSupported: () => true,
        start: vi.fn().mockResolvedValue('你好'),
        stop: vi.fn(),
      }),
      localLlmFactory: () => ({
        chat: vi.fn().mockRejectedValue(new Error('local llm down')),
        clearHistory: vi.fn(),
      }),
      glmLlmFactory: () => ({
        chat: glmChat,
        clearHistory: vi.fn(),
      }),
    })

    await engine.startCapture()
    await engine.stopCaptureAndProcess()

    const store = useConversationStore()
    expect(store.status).toBe('error')
    expect(glmChat).not.toHaveBeenCalled()
    expect(store.errorMessage).toContain('本地模型对话失败')
  })

  it('fallbacks to glm llm when cloud fallback enabled', async () => {
    const settings = useSettingsStore()
    settings.updateSettings({
      apiKey: 'test-key',
      asrProvider: 'browser',
      llmProvider: 'local',
      cloudFallbackEnabled: true,
      voiceEnabled: false,
    })

    const glmChat = vi.fn().mockResolvedValue({ content: '云端回复喵~', emotion: 'happy' })

    const engine = createConversationEngine({
      browserAsrFactory: () => ({
        isSupported: () => true,
        start: vi.fn().mockResolvedValue('你好'),
        stop: vi.fn(),
      }),
      localLlmFactory: () => ({
        chat: vi.fn().mockRejectedValue(new Error('local llm down')),
        clearHistory: vi.fn(),
      }),
      glmLlmFactory: () => ({
        chat: glmChat,
        clearHistory: vi.fn(),
      }),
    })

    await engine.startCapture()
    await engine.stopCaptureAndProcess()

    const store = useConversationStore()
    expect(store.status).toBe('idle')
    expect(glmChat).toHaveBeenCalled()
    expect(store.messages[1]?.content).toContain('云端回复')
  })

  it('stops thinking and shows timeout error when asr hangs', async () => {
    const settings = useSettingsStore()
    settings.updateSettings({
      apiKey: 'test-key',
      asrProvider: 'browser',
    })

    const engine = createConversationEngine({
      browserAsrFactory: () => ({
        isSupported: () => true,
        start: vi.fn().mockImplementation(
          () =>
            new Promise<string>(() => {
              // intentional hang
            })
        ),
        stop: vi.fn(),
      }),
      localLlmFactory: () => ({
        chat: vi.fn(),
        clearHistory: vi.fn(),
      }),
      timeouts: {
        asrMs: 10,
      },
    })

    await engine.startCapture()
    await engine.stopCaptureAndProcess()

    const store = useConversationStore()
    expect(store.status).toBe('error')
    expect(store.errorMessage).toContain('语音识别超时')
  })

  it('uses a longer timeout for local llm when configured', async () => {
    const settings = useSettingsStore()
    settings.updateSettings({
      asrProvider: 'browser',
      llmProvider: 'local',
      voiceEnabled: false,
    })

    const engine = createConversationEngine({
      browserAsrFactory: () => ({
        isSupported: () => true,
        start: vi.fn().mockResolvedValue('你好'),
        stop: vi.fn(),
      }),
      localLlmFactory: () => ({
        chat: vi.fn().mockImplementation(
          () =>
            new Promise((resolve) => {
              setTimeout(() => resolve({ content: '慢一点也成功了', emotion: 'neutral' }), 20)
            })
        ),
        clearHistory: vi.fn(),
      }),
      timeouts: {
        llmMs: 10,
        localLlmMs: 50,
      },
    })

    await engine.startCapture()
    await engine.stopCaptureAndProcess()

    const store = useConversationStore()
    expect(store.status).toBe('idle')
    expect(store.messages[1]?.content).toContain('慢一点也成功了')
  })

  it('falls back to local asr when browser asr fails in fast mode', async () => {
    const settings = useSettingsStore()
    settings.updateSettings({
      asrProvider: 'browser',
      llmProvider: 'local',
      preferBrowserAsr: true,
      voiceEnabled: false,
    })

    const recorderStart = vi.fn().mockResolvedValue(undefined)
    const recorderStop = vi.fn().mockResolvedValue(new Blob(['a'], { type: 'audio/webm' }))

    const engine = createConversationEngine({
      browserAsrFactory: () => ({
        isSupported: () => true,
        start: vi.fn().mockRejectedValue(new Error('browser asr failed')),
        stop: vi.fn(),
      }),
      recorderFactory: () =>
        ({
          setVolumeCallback: vi.fn(),
          start: recorderStart,
          stop: recorderStop,
          cancel: vi.fn(),
        }) as never,
      localAsrFactory: () => ({
        recognize: vi.fn().mockResolvedValue({ text: '本地识别成功' }),
      }),
      localLlmFactory: () => ({
        chat: vi.fn().mockResolvedValue({ content: '收到啦', emotion: 'happy' }),
        clearHistory: vi.fn(),
      }),
    })

    await engine.startCapture()
    await engine.stopCaptureAndProcess()

    const store = useConversationStore()
    expect(recorderStart).toHaveBeenCalledTimes(1)
    expect(recorderStop).toHaveBeenCalledTimes(1)
    expect(settings.settings.asrProvider).toBe('local')
    expect(store.status).toBe('idle')
    expect(store.messages[0]?.content).toContain('本地识别成功')
  })

  it('retries local llm and auto switches between 1.5b and 3b on failure', async () => {
    const settings = useSettingsStore()
    settings.updateSettings({
      asrProvider: 'browser',
      llmProvider: 'local',
      localLlmModel: 'qwen2.5:1.5b',
      voiceEnabled: false,
    })

    const localLlmFactory = vi.fn((_, model: string) => {
      if (model === 'qwen2.5:1.5b') {
        return {
          chat: vi.fn().mockRejectedValue(new Error(`模型 ${model} 连续失败`)),
          clearHistory: vi.fn(),
          setConfig: vi.fn(),
        }
      }

      return {
        chat: vi.fn().mockResolvedValue({ content: `来自 ${model} 的回复`, emotion: 'neutral' }),
        clearHistory: vi.fn(),
        setConfig: vi.fn(),
      }
    })

    const engine = createConversationEngine({
      browserAsrFactory: () => ({
        isSupported: () => true,
        start: vi.fn().mockResolvedValue('你好'),
        stop: vi.fn(),
      }),
      localLlmFactory,
    })

    await engine.startCapture()
    await engine.stopCaptureAndProcess()

    const store = useConversationStore()
    expect(store.status).toBe('idle')
    expect(localLlmFactory).toHaveBeenCalledWith(
      settings.settings.localGatewayUrl,
      'qwen2.5:1.5b',
      settings.settings.catName
    )
    expect(localLlmFactory).toHaveBeenCalledWith(
      settings.settings.localGatewayUrl,
      'qwen2.5:3b',
      settings.settings.catName
    )
    expect(store.messages[1]?.content).toContain('qwen2.5:3b')
  })

  it('updates thinking phase and clears it after completion', async () => {
    const settings = useSettingsStore()
    settings.updateSettings({
      asrProvider: 'browser',
      llmProvider: 'local',
      voiceEnabled: false,
    })

    let llmResolverReady = false
    let resolveLlm: (value: { content: string; emotion: 'neutral' }) => void = () => undefined

    const engine = createConversationEngine({
      browserAsrFactory: () => ({
        isSupported: () => true,
        start: vi.fn().mockResolvedValue('你好'),
        stop: vi.fn(),
      }),
      localLlmFactory: () => ({
        chat: vi.fn().mockImplementation(
          () =>
            new Promise<{ content: string; emotion: 'neutral' }>((resolve) => {
              resolveLlm = resolve
              llmResolverReady = true
            })
        ),
        clearHistory: vi.fn(),
      }),
    })

    await engine.startCapture()
    const processing = engine.stopCaptureAndProcess()

    await Promise.resolve()
    const store = useConversationStore()
    expect(['识别中', '理解中', '组织回复中']).toContain(store.thinkingPhase)

    await vi.waitFor(() => {
      expect(llmResolverReady).toBe(true)
    })
    resolveLlm({ content: '处理好了', emotion: 'neutral' })
    await processing
    expect(store.thinkingPhase).toBe(null)
  })
})
