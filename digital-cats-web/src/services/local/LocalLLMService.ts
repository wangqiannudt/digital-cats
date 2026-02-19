import type { LLMResponse, EmotionType, LatencyMode } from '@/types'
import { LocalGatewayClient } from './LocalGatewayClient'

interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

const EMOTION_KEYWORDS: Record<EmotionType, string[]> = {
  happy: ['开心', '高兴', '快乐', '幸福', '喜欢', '可爱', '棒', '好', '太好了', '哈哈'],
  curious: ['好奇', '为什么', '怎么', '什么', '吗', '呢', '？'],
  sad: ['难过', '伤心', '不开心', '悲伤', '遗憾', '失望'],
  angry: ['生气', '讨厌', '烦', '愤怒', '气死'],
  surprised: ['哇', '真的吗', '没想到', '惊讶', '神奇'],
  neutral: [],
}

export class LocalLLMService {
  private client: LocalGatewayClient
  private conversationHistory: ChatMessage[] = []
  private systemPrompt: string
  private model: string
  private keepAlive: string
  private numCtx: number
  private maxTokens: number
  private latencyMode: LatencyMode

  constructor(config: {
    baseUrl: string
    model?: string
    catName?: string
    keepAlive?: string
    numCtx?: number
    maxTokens?: number
    latencyMode?: LatencyMode
  }) {
    this.client = new LocalGatewayClient({ baseUrl: config.baseUrl })
    this.model = config.model ?? 'qwen2.5:1.5b'
    this.keepAlive = config.keepAlive ?? '30m'
    this.numCtx = config.numCtx ?? 2048
    this.latencyMode = config.latencyMode ?? 'balanced'
    this.maxTokens = config.maxTokens ?? this.resolveMaxTokens(this.latencyMode)
    this.systemPrompt = this.buildSystemPrompt(config.catName || '小橘')
    this.conversationHistory = [{ role: 'system', content: this.systemPrompt }]
  }

  setConfig(config: {
    baseUrl: string
    model?: string
    catName?: string
    keepAlive?: string
    numCtx?: number
    maxTokens?: number
    latencyMode?: LatencyMode
  }): void {
    this.client.setBaseUrl(config.baseUrl)
    this.model = config.model ?? this.model
    this.keepAlive = config.keepAlive?.trim() || this.keepAlive
    this.numCtx = typeof config.numCtx === 'number' && config.numCtx > 0 ? Math.floor(config.numCtx) : this.numCtx
    this.latencyMode = config.latencyMode ?? this.latencyMode
    this.maxTokens = config.maxTokens ?? this.resolveMaxTokens(this.latencyMode)

    if (config.catName) {
      this.systemPrompt = this.buildSystemPrompt(config.catName)
      this.clearHistory()
    }
  }

  private resolveMaxTokens(mode: LatencyMode): number {
    if (mode === 'fast') {
      return 64
    }
    if (mode === 'quality') {
      return 160
    }
    return 96
  }

  private buildSystemPrompt(catName: string): string {
    return `你是中文数字猫咪“${catName}”。请简短回复（最多3句），口吻温柔可爱。回复开头可用 [emotion:happy|curious|sad|angry|surprised|neutral]。`
  }

  private buildRequestPayload() {
    return {
      messages: this.conversationHistory,
      model: this.model,
      temperature: 0.6,
      max_tokens: this.maxTokens,
      keep_alive: this.keepAlive,
      num_ctx: this.numCtx,
    }
  }

  async chat(userMessage: string): Promise<LLMResponse> {
    this.conversationHistory.push({
      role: 'user',
      content: userMessage,
    })

    const response = await this.client.chat(this.buildRequestPayload())

    const assistantMessage = response.content || ''
    this.conversationHistory.push({
      role: 'assistant',
      content: assistantMessage,
    })

    const { content, emotion } = this.parseEmotion(assistantMessage)
    return {
      content,
      emotion,
      timing: {
        llm_ms: response.timing?.llm_ms,
      },
    }
  }

  async chatStream(userMessage: string, onDelta: (delta: string) => void): Promise<LLMResponse> {
    const historySnapshot = [...this.conversationHistory]
    this.conversationHistory.push({
      role: 'user',
      content: userMessage,
    })

    let assembled = ''
    let llmMsFromStream: number | undefined
    try {
      for await (const chunk of this.client.chatStream(this.buildRequestPayload())) {
        if (chunk.delta) {
          assembled += chunk.delta
          onDelta(chunk.delta)
        }
        if (chunk.timing?.llm_ms !== undefined) {
          llmMsFromStream = chunk.timing.llm_ms
        }
      }
    } catch (errorValue) {
      this.conversationHistory = historySnapshot
      throw errorValue
    }

    if (!assembled.trim()) {
      this.conversationHistory = historySnapshot
      throw new Error('本地模型流式返回空内容')
    }

    this.conversationHistory.push({
      role: 'assistant',
      content: assembled,
    })

    const { content, emotion } = this.parseEmotion(assembled)
    return {
      content,
      emotion,
      timing: {
        llm_ms: llmMsFromStream,
      },
    }
  }

  clearHistory(): void {
    this.conversationHistory = [{ role: 'system', content: this.systemPrompt }]
  }

  getHistory(): ChatMessage[] {
    return [...this.conversationHistory]
  }

  private parseEmotion(message: string): { content: string; emotion: EmotionType } {
    const emotionMatch = message.match(/\[emotion:(\w+)\]/)

    if (emotionMatch) {
      const emotion = emotionMatch[1] as EmotionType
      const content = message.replace(emotionMatch[0], '').trim()

      if (['happy', 'curious', 'sad', 'angry', 'surprised', 'neutral'].includes(emotion)) {
        return { content, emotion }
      }
    }

    return {
      content: message.replace(/\[emotion:\w+\]/, '').trim(),
      emotion: this.inferEmotion(message),
    }
  }

  private inferEmotion(message: string): EmotionType {
    for (const [emotion, keywords] of Object.entries(EMOTION_KEYWORDS)) {
      if (emotion === 'neutral') continue

      for (const keyword of keywords) {
        if (message.includes(keyword)) {
          return emotion as EmotionType
        }
      }
    }

    return 'neutral'
  }
}
