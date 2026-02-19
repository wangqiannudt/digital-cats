export interface LocalGatewayClientConfig {
  baseUrl: string
}

export interface LocalChatPayload {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>
  model?: string
  temperature?: number
  max_tokens?: number
  keep_alive?: string
  num_ctx?: number
}

export interface LocalChatResponse {
  content: string
  model: string
  usage?: Record<string, number>
  timing?: {
    asr_ms?: number
    llm_ms?: number
    tts_ms?: number
  }
}

export interface LocalChatStreamChunk {
  delta: string
  done: boolean
  model: string
  usage?: Record<string, number>
  timing?: {
    asr_ms?: number
    llm_ms?: number
    tts_ms?: number
  }
}

function normalizeBaseUrl(url: string): string {
  const trimmed = url.trim().replace(/\/$/, '')
  return trimmed || 'http://127.0.0.1:8787'
}

function buildDetail(payload: unknown): string {
  if (typeof payload === 'string') {
    return payload
  }
  if (payload && typeof payload === 'object' && 'detail' in payload) {
    const detail = (payload as { detail?: unknown }).detail
    if (typeof detail === 'string') {
      return detail
    }
  }
  return '未知错误'
}

export class LocalGatewayClient {
  private baseUrl: string

  constructor(config: LocalGatewayClientConfig) {
    this.baseUrl = normalizeBaseUrl(config.baseUrl)
  }

  setBaseUrl(baseUrl: string): void {
    this.baseUrl = normalizeBaseUrl(baseUrl)
  }

  getBaseUrl(): string {
    return this.baseUrl
  }

  async health(): Promise<unknown> {
    return this.requestJson('/health')
  }

  async asr(audioBlob: Blob, params?: { language?: string; model?: string }): Promise<{
    text: string
    confidence: number
    duration_ms: number
    model: string
  }> {
    const formData = new FormData()
    formData.append('audio', audioBlob, 'capture.webm')
    formData.append('language', params?.language ?? 'zh')

    if (params?.model) {
      formData.append('model', params.model)
    }

    const response = await fetch(`${this.baseUrl}/v1/asr`, {
      method: 'POST',
      body: formData,
    })

    if (!response.ok) {
      const errPayload = await response.json().catch(() => ({}))
      throw new Error(`本地语音识别失败（HTTP ${response.status}）：${buildDetail(errPayload)}`)
    }

    return response.json()
  }

  async chat(payload: LocalChatPayload): Promise<LocalChatResponse> {
    return this.requestJson('/v1/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  }

  async *chatStream(payload: LocalChatPayload): AsyncGenerator<LocalChatStreamChunk> {
    const response = await fetch(`${this.baseUrl}/v1/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })

    if (!response.ok) {
      const errPayload = await response.json().catch(() => ({}))
      throw new Error(`本地模型流式请求失败（HTTP ${response.status}）：${buildDetail(errPayload)}`)
    }

    if (!response.body) {
      throw new Error('本地模型流式响应为空')
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) {
        break
      }

      buffer += decoder.decode(value, { stream: true })

      while (true) {
        const sepIndex = buffer.indexOf('\n\n')
        if (sepIndex < 0) {
          break
        }

        const chunk = buffer.slice(0, sepIndex).trim()
        buffer = buffer.slice(sepIndex + 2)

        if (!chunk.startsWith('data:')) {
          continue
        }

        const data = chunk.slice('data:'.length).trim()
        if (!data || data === '[DONE]') {
          continue
        }

        let parsed: LocalChatStreamChunk
        try {
          parsed = JSON.parse(data) as LocalChatStreamChunk
        } catch {
          continue
        }

        yield parsed

        if (parsed.done) {
          return
        }
      }
    }
  }

  async tts(payload: {
    text: string
    voice?: string
    length_scale?: number
    noise_scale?: number
    noise_w_scale?: number
  }): Promise<{ blob: Blob; voice: string | null }> {
    const response = await fetch(`${this.baseUrl}/v1/tts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })

    if (!response.ok) {
      const errPayload = await response.json().catch(() => ({}))
      throw new Error(`本地语音合成失败（HTTP ${response.status}）：${buildDetail(errPayload)}`)
    }

    const voice = response.headers.get('X-TTS-Voice')
    return {
      blob: await response.blob(),
      voice,
    }
  }

  async voices(): Promise<{ voices: string[] }> {
    return this.requestJson('/v1/voices')
  }

  private async requestJson<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      ...init,
    })

    if (!response.ok) {
      const errPayload = await response.json().catch(() => ({}))
      throw new Error(`本地服务请求失败（HTTP ${response.status}）：${buildDetail(errPayload)}`)
    }

    return response.json()
  }
}
