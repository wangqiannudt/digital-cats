import { ref } from 'vue'
import { useConversationStore } from '@/stores/conversation'
import { useSettingsStore } from '@/stores/settings'
import { LLMService } from '@/services/glm5/LLMService'
import { ASRService, BrowserASRService } from '@/services/glm5/ASRService'
import { TTSService, BrowserTTSService } from '@/services/glm5/TTSService'
import { LocalASRService } from '@/services/local/LocalASRService'
import { LocalTTSService } from '@/services/local/LocalTTSService'
import { LocalLLMService } from '@/services/local/LocalLLMService'
import { AudioRecorder } from '@/audio/AudioRecorder'
import { AudioPlayer } from '@/audio/AudioPlayer'
import type { AsrProvider, EmotionType, LatencyMode, LlmProvider, TtsProvider } from '@/types'

interface BrowserASRLike {
  isSupported(): boolean
  start(): Promise<string>
  stop(): void
}

interface BrowserTTSLike {
  isSupported(): boolean
  speak(text: string, options?: { rate?: number; pitch?: number; onEnd?: () => void }): Promise<void>
  stop(): void
}

interface BlobASRLike {
  recognize(audioBlob: Blob): Promise<{ text: string }>
  setConfig?(config: { baseUrl: string; model?: 'small' | 'base' }): void
}

interface BlobTTSLike {
  synthesize(text: string): Promise<{ audioUrl: string }>
  releaseAudioUrl(url: string): void
  setConfig?(config: { baseUrl: string; voice?: string }): void
}

interface LLMResult {
  content: string
  emotion: EmotionType
  timing?: {
    llm_ms?: number
  }
}

interface LLMServiceLike {
  chat(text: string): Promise<LLMResult>
  chatStream?(text: string, onDelta: (delta: string) => void): Promise<LLMResult>
  clearHistory(): void
  setConfig?(config: {
    baseUrl: string
    model?: string
    catName?: string
    keepAlive?: string
    numCtx?: number
    maxTokens?: number
    latencyMode?: LatencyMode
  }): void
}

interface ConversationEngineDeps {
  browserAsrFactory?: () => BrowserASRLike
  browserTtsFactory?: () => BrowserTTSLike
  glmAsrFactory?: (apiKey: string) => BlobASRLike
  glmTtsFactory?: (apiKey: string) => BlobTTSLike
  localAsrFactory?: (baseUrl: string, model: 'small' | 'base') => BlobASRLike
  localTtsFactory?: (baseUrl: string, voice: string) => BlobTTSLike
  glmLlmFactory?: (apiKey: string, catName: string) => LLMServiceLike
  localLlmFactory?: (baseUrl: string, model: string, catName: string) => LLMServiceLike
  recorderFactory?: () => AudioRecorder
  playerFactory?: () => AudioPlayer
  timeouts?: {
    asrMs?: number
    llmMs?: number
    localLlmMs?: number
  }
}

const RANDOM_LEVEL_MIN = 0.25
const RANDOM_LEVEL_MAX = 0.8
const DEFAULT_ASR_TIMEOUT_MS = 10000
const DEFAULT_LLM_TIMEOUT_MS = 30000
const DEFAULT_LOCAL_LLM_TIMEOUT_MS = 180000

function resolveMaxTokens(mode: LatencyMode): number {
  if (mode === 'fast') {
    return 64
  }
  if (mode === 'quality') {
    return 160
  }
  return 96
}

function resolveAlternativeModel(model: string): string | null {
  if (model.includes('qwen2.5:1.5b')) {
    return 'qwen2.5:3b'
  }
  if (model.includes('qwen2.5:3b')) {
    return 'qwen2.5:1.5b'
  }
  return null
}

function uniqueModels(models: Array<string | null | undefined>): string[] {
  const set = new Set<string>()
  for (const model of models) {
    if (model && model.trim()) {
      set.add(model.trim())
    }
  }
  return [...set]
}

export function createConversationEngine(deps: ConversationEngineDeps = {}) {
  const conversationStore = useConversationStore()
  const settingsStore = useSettingsStore()

  const isProcessing = ref(false)
  const error = ref<string | null>(null)

  const audioLevelListeners = new Set<(level: number) => void>()

  let glmLlmService: LLMServiceLike | null = null
  const localLlmServices = new Map<string, LLMServiceLike>()

  let browserAsr: BrowserASRLike | null = null
  let browserTts: BrowserTTSLike | null = null

  let glmAsr: BlobASRLike | null = null
  let glmTts: BlobTTSLike | null = null

  let localAsr: BlobASRLike | null = null
  let localTts: BlobTTSLike | null = null

  let recorder: AudioRecorder | null = null
  let player: AudioPlayer | null = null

  let activeAsrProvider: AsrProvider | null = null
  let browserAsrPromise: Promise<string> | null = null
  let simulatedAudioTimer: number | null = null
  let backupRecorderArmed = false

  const createBrowserAsr = deps.browserAsrFactory ?? (() => new BrowserASRService())
  const createBrowserTts = deps.browserTtsFactory ?? (() => new BrowserTTSService())

  const createGLMAsr = deps.glmAsrFactory ?? ((apiKey: string) => new ASRService({ apiKey }))
  const createGLMTts = deps.glmTtsFactory ?? ((apiKey: string) => new TTSService({ apiKey }))

  const createLocalAsr = deps.localAsrFactory
    ?? ((baseUrl: string, model: 'small' | 'base') => new LocalASRService({ baseUrl, model }))
  const createLocalTts = deps.localTtsFactory
    ?? ((baseUrl: string, voice: string) => new LocalTTSService({ baseUrl, voice }))

  const createGLMLlm = deps.glmLlmFactory
    ?? ((apiKey: string, catName: string) => new LLMService({ apiKey, catName }))
  const createLocalLlm = deps.localLlmFactory
    ?? ((baseUrl: string, model: string, catName: string) => new LocalLLMService({ baseUrl, model, catName }))

  const createRecorder = deps.recorderFactory ?? (() => new AudioRecorder())
  const createPlayer = deps.playerFactory ?? (() => new AudioPlayer())

  const asrTimeoutMs = deps.timeouts?.asrMs ?? DEFAULT_ASR_TIMEOUT_MS
  const llmTimeoutMs = deps.timeouts?.llmMs ?? DEFAULT_LLM_TIMEOUT_MS
  const localLlmTimeoutMs = deps.timeouts?.localLlmMs ?? DEFAULT_LOCAL_LLM_TIMEOUT_MS

  async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, timeoutMessage: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        reject(new Error(timeoutMessage))
      }, timeoutMs)

      promise
        .then((value) => {
          window.clearTimeout(timer)
          resolve(value)
        })
        .catch((errorValue) => {
          window.clearTimeout(timer)
          reject(errorValue)
        })
    })
  }

  function extractErrorMessage(errorValue: unknown): string {
    if (errorValue instanceof Error) {
      return errorValue.message
    }
    return String(errorValue)
  }

  function isHttp404Error(errorValue: unknown): boolean {
    const message = extractErrorMessage(errorValue)
    return /HTTP\s*404/i.test(message) || /\b404\b/.test(message)
  }

  function isUnknownModelError(errorValue: unknown): boolean {
    const message = extractErrorMessage(errorValue)
    return /unknown model/i.test(message) || /model code/i.test(message)
  }

  function isLocalServiceUnavailableError(errorValue: unknown): boolean {
    const message = extractErrorMessage(errorValue)
    return (
      /Failed to fetch/i.test(message)
      || /NetworkError/i.test(message)
      || /无法连接本地模型服务/i.test(message)
      || /本地服务请求失败/i.test(message)
      || /本地语音识别失败/i.test(message)
      || /本地语音合成失败/i.test(message)
    )
  }

  function normalizeUserError(message: string): string {
    if (
      /insufficient balance/i.test(message)
      || /no resource package/i.test(message)
      || /please recharge/i.test(message)
    ) {
      return '智谱账户余额不足或未开通资源包，请在智谱开放平台充值或开通对应资源包后重试'
    }

    if (isUnknownModelError(message)) {
      return '智谱语音模型不可用，请切换为浏览器内置语音，或确认可用的语音模型编码'
    }

    if (isHttp404Error(message) && !message.includes('已自动切换')) {
      return '服务接口不可用（HTTP 404），请稍后重试或切换到浏览器内置语音服务'
    }

    if (/语音识别超时/i.test(message)) {
      return '语音识别超时，请重试或切换本地识别模型'
    }

    if (/超时/i.test(message)) {
      return '本地模型响应超时，请切换到 qwen2.5:1.5b、确认网关运行后重试'
    }

    if (isLocalServiceUnavailableError(message)) {
      return '本地语音/模型服务不可用，请确认 docker 本地服务已启动并保持网络可达'
    }

    return message
  }

  function emitAudioLevel(level: number): void {
    const normalized = Math.max(0, Math.min(1, level))
    conversationStore.setAudioLevel(normalized)
    audioLevelListeners.forEach((listener) => listener(normalized))
  }

  function setFailure(message: string): void {
    error.value = message
    conversationStore.setError(message)
    conversationStore.setStatus('error')
    conversationStore.setThinkingPhase(null)
  }

  function syncLocalLlmConfigs(): void {
    const {
      localGatewayUrl,
      catName,
      localLlmKeepAlive,
      localLlmNumCtx,
      latencyMode,
    } = settingsStore.settings

    localLlmServices.forEach((service, model) => {
      service.setConfig?.({
        baseUrl: localGatewayUrl,
        catName,
        model,
        keepAlive: localLlmKeepAlive,
        numCtx: localLlmNumCtx,
        latencyMode,
        maxTokens: resolveMaxTokens(latencyMode),
      })
    })
  }

  function ensureServices(): void {
    const {
      apiKey,
      catName,
      localGatewayUrl,
      localAsrModel,
      localTtsVoice,
    } = settingsStore.settings

    if (!browserAsr) {
      browserAsr = createBrowserAsr()
    }

    if (!browserTts) {
      browserTts = createBrowserTts()
    }

    if (!recorder) {
      recorder = createRecorder()
      recorder.setVolumeCallback(emitAudioLevel)
    }

    if (!player) {
      player = createPlayer()
    }

    player.setVolume(settingsStore.settings.volume)

    if (!localAsr) {
      localAsr = createLocalAsr(localGatewayUrl, localAsrModel)
    }
    localAsr.setConfig?.({ baseUrl: localGatewayUrl, model: localAsrModel })

    if (!localTts) {
      localTts = createLocalTts(localGatewayUrl, localTtsVoice)
    }
    localTts.setConfig?.({ baseUrl: localGatewayUrl, voice: localTtsVoice })

    syncLocalLlmConfigs()

    if (apiKey && !glmAsr) {
      glmAsr = createGLMAsr(apiKey)
    }

    if (apiKey && !glmTts) {
      glmTts = createGLMTts(apiKey)
    }

    if (apiKey && !glmLlmService) {
      glmLlmService = createGLMLlm(apiKey, catName)
    }
  }

  function getLocalLlmService(model: string): LLMServiceLike {
    const normalizedModel = model.trim() || settingsStore.settings.localLlmModel
    const {
      localGatewayUrl,
      catName,
      localLlmKeepAlive,
      localLlmNumCtx,
      latencyMode,
    } = settingsStore.settings

    let service = localLlmServices.get(normalizedModel)
    if (!service) {
      service = createLocalLlm(localGatewayUrl, normalizedModel, catName)
      localLlmServices.set(normalizedModel, service)
    }

    service.setConfig?.({
      baseUrl: localGatewayUrl,
      catName,
      model: normalizedModel,
      keepAlive: localLlmKeepAlive,
      numCtx: localLlmNumCtx,
      latencyMode,
      maxTokens: resolveMaxTokens(latencyMode),
    })

    return service
  }

  function resolveAsrProvider(): AsrProvider {
    const configured = settingsStore.settings.asrProvider
    const browserSupported = browserAsr?.isSupported() ?? false

    if (configured === 'browser' && browserSupported) {
      return 'browser'
    }

    if (configured === 'local' && localAsr) {
      return 'local'
    }

    if (configured === 'glm' && settingsStore.settings.apiKey && glmAsr) {
      return 'glm'
    }

    if (settingsStore.settings.preferBrowserAsr && browserSupported) {
      return 'browser'
    }

    if (localAsr) {
      return 'local'
    }

    if (browserSupported) {
      return 'browser'
    }

    return configured
  }

  function resolveTtsProvider(): TtsProvider {
    const configured = settingsStore.settings.ttsProvider

    if (configured === 'local' && localTts) {
      return 'local'
    }

    if (configured === 'glm' && settingsStore.settings.apiKey && glmTts) {
      return 'glm'
    }

    if (configured === 'browser' && browserTts?.isSupported()) {
      return 'browser'
    }

    if (localTts) {
      return 'local'
    }

    if (browserTts?.isSupported()) {
      return 'browser'
    }

    return configured
  }

  function resolveLlmProvider(): LlmProvider {
    const configured = settingsStore.settings.llmProvider

    if (configured === 'local') {
      return 'local'
    }

    if (configured === 'glm' && settingsStore.settings.apiKey && glmLlmService) {
      return 'glm'
    }

    return 'local'
  }

  function stopSimulatedAudio() {
    if (simulatedAudioTimer !== null) {
      window.clearInterval(simulatedAudioTimer)
      simulatedAudioTimer = null
    }
    emitAudioLevel(0)
  }

  function startSimulatedAudio() {
    stopSimulatedAudio()
    simulatedAudioTimer = window.setInterval(() => {
      const next = RANDOM_LEVEL_MIN + Math.random() * (RANDOM_LEVEL_MAX - RANDOM_LEVEL_MIN)
      emitAudioLevel(next)
    }, 90)
  }

  async function speakWithBrowser(text: string): Promise<void> {
    if (!browserTts?.isSupported()) {
      throw new Error('当前环境不支持语音合成')
    }

    startSimulatedAudio()
    await browserTts.speak(text, {
      rate: 1.0,
      onEnd: () => {
        stopSimulatedAudio()
        conversationStore.setStatus('idle')
      },
    })
  }

  async function speakWithBlobTTS(text: string, tts: BlobTTSLike): Promise<void> {
    if (!player) {
      throw new Error('音频播放器初始化失败')
    }

    const result = await tts.synthesize(text)
    const audioUrl = result.audioUrl
    player.setVolume(settingsStore.settings.volume)
    player.updateOptions({
      onVolumeChange: (data) => emitAudioLevel(data.volume),
      onEnded: () => {
        conversationStore.setStatus('idle')
        emitAudioLevel(0)
      },
    })

    try {
      await player.play(audioUrl)
    } finally {
      tts.releaseAudioUrl(audioUrl)
    }
  }

  async function speak(text: string): Promise<void> {
    if (!settingsStore.settings.voiceEnabled) {
      conversationStore.setStatus('idle')
      emitAudioLevel(0)
      return
    }

    const provider = resolveTtsProvider()

    if (provider === 'local' && localTts) {
      try {
        await speakWithBlobTTS(text, localTts)
        return
      } catch (ttsError) {
        if (browserTts?.isSupported()) {
          settingsStore.updateSettings({ ttsProvider: 'browser' })
          conversationStore.setError('本地语音合成不可用，已自动切换为浏览器内置语音')
          await speakWithBrowser(text)
          return
        }
        throw new Error(`本地语音合成失败：${extractErrorMessage(ttsError)}`)
      }
    }

    if (provider === 'glm' && glmTts) {
      try {
        await speakWithBlobTTS(text, glmTts)
        return
      } catch (ttsError) {
        if ((isHttp404Error(ttsError) || isUnknownModelError(ttsError)) && browserTts?.isSupported()) {
          settingsStore.updateSettings({ ttsProvider: 'browser' })
          conversationStore.setError('智谱语音合成不可用，已自动切换为浏览器内置语音')
          await speakWithBrowser(text)
          return
        }
        throw new Error(`语音合成失败：${extractErrorMessage(ttsError)}`)
      }
    }

    await speakWithBrowser(text)
  }

  async function recognizeWithRecorder(service: BlobASRLike, provider: AsrProvider): Promise<string> {
    if (!recorder) {
      throw new Error('录音器初始化失败')
    }

    const blob = await recorder.stop()

    try {
      const result = await service.recognize(blob)
      return result.text
    } catch (asrError) {
      if (provider === 'local') {
        if (browserAsr?.isSupported()) {
          settingsStore.updateSettings({ asrProvider: 'browser' })
          throw new Error('本地语音识别不可用，已自动切换为浏览器内置识别，请再说一次')
        }
        throw new Error(`本地语音识别失败：${extractErrorMessage(asrError)}`)
      }

      if (isHttp404Error(asrError) && browserAsr?.isSupported()) {
        settingsStore.updateSettings({ asrProvider: 'browser' })
        throw new Error('智谱语音识别接口不可用（HTTP 404），已自动切换为浏览器内置识别，请再说一次')
      }

      throw new Error(`语音识别失败：${extractErrorMessage(asrError)}`)
    }
  }

  async function recognizeWithBrowserFallback(): Promise<string> {
    if (!browserAsrPromise || !browserAsr) {
      throw new Error('浏览器语音识别未启动')
    }

    browserAsr.stop()
    let browserError: unknown = null

    try {
      const browserText = await withTimeout(
        browserAsrPromise,
        asrTimeoutMs,
        '语音识别超时，请重试'
      )

      if (browserText.trim()) {
        if (backupRecorderArmed) {
          recorder?.cancel()
        }
        return browserText
      }
      browserError = new Error('浏览器语音识别为空')
    } catch (errorValue) {
      browserError = errorValue
    }

    if (backupRecorderArmed && localAsr) {
      const localText = await withTimeout(
        recognizeWithRecorder(localAsr, 'local'),
        asrTimeoutMs,
        '语音识别超时，请重试'
      )
      settingsStore.updateSettings({ asrProvider: 'local' })
      conversationStore.setError('浏览器语音识别失败，已自动回退到本地识别')
      return localText
    }

    throw browserError ?? new Error('语音识别失败')
  }

  async function startCapture(): Promise<void> {
    if (isProcessing.value) return

    ensureServices()
    error.value = null
    conversationStore.setError(null)
    conversationStore.setThinkingPhase(null)

    activeAsrProvider = resolveAsrProvider()
    backupRecorderArmed = false

    if (activeAsrProvider === 'local' || activeAsrProvider === 'glm') {
      if (!recorder) {
        throw new Error('录音器初始化失败')
      }
      await recorder.start()
    } else {
      if (!browserAsr?.isSupported()) {
        throw new Error('当前浏览器不支持语音识别')
      }
      browserAsrPromise = browserAsr.start()

      if (settingsStore.settings.preferBrowserAsr && localAsr && recorder) {
        try {
          await recorder.start()
          backupRecorderArmed = true
        } catch {
          backupRecorderArmed = false
        }
      }
    }

    conversationStore.setRecording(true)
    conversationStore.setStatus('listening')
  }

  async function runLocalLLM(
    text: string,
    onDelta: (delta: string) => void
  ): Promise<LLMResult> {
    const configuredModel = settingsStore.settings.localLlmModel
    const fallbackModel = resolveAlternativeModel(configuredModel)
    const candidates = uniqueModels([configuredModel, fallbackModel])

    let lastError: unknown = null

    for (let index = 0; index < candidates.length; index += 1) {
      const model = candidates[index]
      if (!model) {
        continue
      }
      const service = getLocalLlmService(model)

      for (let retry = 0; retry < 2; retry += 1) {
        try {
          if (service.chatStream) {
            try {
              return await withTimeout(
                service.chatStream(text, onDelta),
                localLlmTimeoutMs,
                '本地模型响应超时，首次加载可能需要 1-3 分钟，请稍后重试'
              )
            } catch (streamError) {
              if (retry === 0) {
                conversationStore.setError('流式输出中断，正在自动切换为普通模式重试')
              }
              return await withTimeout(
                service.chat(text),
                localLlmTimeoutMs,
                '本地模型响应超时，首次加载可能需要 1-3 分钟，请稍后重试'
              )
            }
          }

          return await withTimeout(
            service.chat(text),
            localLlmTimeoutMs,
            '本地模型响应超时，首次加载可能需要 1-3 分钟，请稍后重试'
          )
        } catch (localError) {
          lastError = localError
          if (retry === 0) {
            conversationStore.setError(`本地模型 ${model} 响应失败，正在自动重试一次`) 
            continue
          }
        }
      }

      const nextModel = candidates[index + 1]
      if (nextModel) {
        settingsStore.updateSettings({ localLlmModel: nextModel })
        conversationStore.setError(`本地模型 ${model} 不可用，已切换到 ${nextModel} 重试`)
      }
    }

    throw new Error(`本地模型对话失败：${extractErrorMessage(lastError)}`)
  }

  async function runLLM(
    text: string,
    onDelta: (delta: string) => void
  ): Promise<LLMResult> {
    const provider = resolveLlmProvider()

    if (provider === 'local') {
      try {
        return await runLocalLLM(text, onDelta)
      } catch (localError) {
        const cloudFallbackEnabled = settingsStore.settings.cloudFallbackEnabled
        if (cloudFallbackEnabled && settingsStore.settings.apiKey && glmLlmService) {
          conversationStore.setError('本地模型不可用，已尝试回退到智谱模型')
          return withTimeout(
            glmLlmService.chat(text),
            llmTimeoutMs,
            '对话请求超时，请检查网络后重试'
          )
        }

        throw new Error(`本地模型对话失败：${extractErrorMessage(localError)}`)
      }
    }

    if (!settingsStore.settings.apiKey) {
      throw new Error('当前选择智谱对话，请先在设置中配置智谱接口密钥')
    }

    if (!glmLlmService) {
      throw new Error('智谱 LLM 服务初始化失败')
    }

    let lastGlmError: unknown = null
    for (let retry = 0; retry < 2; retry += 1) {
      try {
        return await withTimeout(
          glmLlmService.chat(text),
          llmTimeoutMs,
          '对话请求超时，请检查网络后重试'
        )
      } catch (llmError) {
        lastGlmError = llmError
        if (retry === 0) {
          conversationStore.setError('智谱对话失败，正在自动重试一次')
          continue
        }
      }
    }

    if (isHttp404Error(lastGlmError)) {
      throw new Error('对话服务接口不可用（HTTP 404），请检查接口配置或稍后重试')
    }
    throw new Error(`对话请求失败：${extractErrorMessage(lastGlmError)}`)
  }

  async function stopCaptureAndProcess(): Promise<void> {
    if (isProcessing.value) return

    isProcessing.value = true
    conversationStore.setRecording(false)
    conversationStore.setStatus('thinking')
    conversationStore.setThinkingPhase('识别中')

    let asrMs = 0
    let llmMs = 0
    let ttsMs = 0
    const totalStart = performance.now()

    try {
      ensureServices()

      const asrStart = performance.now()
      let recognizedText = ''

      if (activeAsrProvider === 'local') {
        if (!localAsr) {
          throw new Error('本地语音识别服务初始化失败')
        }
        recognizedText = await withTimeout(
          recognizeWithRecorder(localAsr, 'local'),
          asrTimeoutMs,
          '语音识别超时，请重试'
        )
      } else if (activeAsrProvider === 'glm') {
        if (!glmAsr) {
          throw new Error('智谱语音识别服务初始化失败')
        }
        recognizedText = await withTimeout(
          recognizeWithRecorder(glmAsr, 'glm'),
          asrTimeoutMs,
          '语音识别超时，请重试'
        )
      } else {
        recognizedText = await recognizeWithBrowserFallback()
      }
      asrMs = Math.round(performance.now() - asrStart)

      if (!recognizedText.trim()) {
        throw new Error('没有识别到语音内容，请再试一次')
      }

      conversationStore.addMessage({
        role: 'user',
        content: recognizedText,
      })

      conversationStore.setThinkingPhase('理解中')

      const llmStart = performance.now()
      let assistantDraftIndex = -1
      let draftContent = ''
      const phaseTimer = window.setTimeout(() => {
        if (conversationStore.status === 'thinking' && conversationStore.thinkingPhase === '理解中') {
          conversationStore.setThinkingPhase('组织回复中')
        }
      }, 1800)

      const llmResult = await runLLM(recognizedText, (delta) => {
        if (!delta) {
          return
        }

        draftContent += delta
        if (assistantDraftIndex < 0) {
          const draft = conversationStore.addMessage({
            role: 'assistant',
            content: delta,
            emotion: 'neutral',
          })
          assistantDraftIndex = conversationStore.messages.findIndex((item) => item.id === draft.id)
        } else {
          const draftMessage = conversationStore.messages[assistantDraftIndex]
          if (draftMessage) {
            draftMessage.content = draftContent
          }
        }
      })
      window.clearTimeout(phaseTimer)
      llmMs = llmResult.timing?.llm_ms ?? Math.round(performance.now() - llmStart)

      if (assistantDraftIndex >= 0) {
        const draftMessage = conversationStore.messages[assistantDraftIndex]
        if (draftMessage) {
          draftMessage.content = llmResult.content
          draftMessage.emotion = llmResult.emotion
        } else {
          conversationStore.addMessage({
            role: 'assistant',
            content: llmResult.content,
            emotion: llmResult.emotion,
          })
        }
      } else {
        conversationStore.addMessage({
          role: 'assistant',
          content: llmResult.content,
          emotion: llmResult.emotion,
        })
      }

      conversationStore.setEmotion(llmResult.emotion)
      conversationStore.setStatus('speaking')
      conversationStore.setThinkingPhase('合成中')

      const ttsStart = performance.now()
      await speak(llmResult.content)
      ttsMs = Math.round(performance.now() - ttsStart)

      conversationStore.pushTiming({
        asrMs,
        llmMs,
        ttsMs,
        totalMs: Math.round(performance.now() - totalStart),
      })
    } catch (errorValue) {
      const message = normalizeUserError(extractErrorMessage(errorValue))
      setFailure(message)
      stopSimulatedAudio()
    } finally {
      isProcessing.value = false
      activeAsrProvider = null
      browserAsrPromise = null
      backupRecorderArmed = false
      conversationStore.setThinkingPhase(null)
    }
  }

  function cancel(): void {
    stopSimulatedAudio()
    browserAsr?.stop()
    browserTts?.stop()
    recorder?.cancel()
    player?.stop()

    activeAsrProvider = null
    browserAsrPromise = null
    backupRecorderArmed = false

    conversationStore.setRecording(false)
    conversationStore.setStatus('idle')
    conversationStore.setThinkingPhase(null)
    emitAudioLevel(0)
  }

  function reconfigure(): void {
    cancel()

    glmLlmService = null
    localLlmServices.clear()

    glmAsr = null
    glmTts = null

    localAsr = null
    localTts = null

    ensureServices()
  }

  function reset(): void {
    cancel()
    glmLlmService?.clearHistory()
    localLlmServices.forEach((service) => service.clearHistory())
    conversationStore.clearMessages()
    conversationStore.reset()
    error.value = null
  }

  function onAudioLevel(listener: (level: number) => void): () => void {
    audioLevelListeners.add(listener)
    return () => {
      audioLevelListeners.delete(listener)
    }
  }

  async function processUserSpeech(text: string): Promise<void> {
    if (!text.trim()) {
      setFailure('没有识别到语音内容，请再试一次')
      return
    }

    conversationStore.addMessage({ role: 'user', content: text })
    conversationStore.setStatus('thinking')
    conversationStore.setThinkingPhase('理解中')

    try {
      const llmResult = await runLLM(text, () => {
        // 兼容旧入口，不做流式渲染
      })
      conversationStore.addMessage({
        role: 'assistant',
        content: llmResult.content,
        emotion: llmResult.emotion,
      })
      conversationStore.setEmotion(llmResult.emotion)
      conversationStore.setStatus('speaking')
      conversationStore.setThinkingPhase('合成中')
      await speak(llmResult.content)
    } catch (errorValue) {
      setFailure(normalizeUserError(extractErrorMessage(errorValue)))
    } finally {
      conversationStore.setThinkingPhase(null)
    }
  }

  ensureServices()

  return {
    isProcessing,
    error,
    initServices: reconfigure,
    processUserSpeech,
    stop: cancel,
    reset,
    startCapture,
    stopCaptureAndProcess,
    cancel,
    reconfigure,
    onAudioLevel,
  }
}

export function useConversation() {
  return createConversationEngine()
}
