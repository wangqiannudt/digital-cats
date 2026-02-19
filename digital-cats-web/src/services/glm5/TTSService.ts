/**
 * TTS 服务 - 语音合成
 */
import { GLM5Client } from './GLM5Client'
import type { TTSResponse } from '@/types'

export interface TTSOptions {
  voice?: string
  speed?: number
  pitch?: number
}

const DEFAULT_TTS_OPTIONS: TTSOptions = {
  voice: 'alloy',
  speed: 1.0,
  pitch: 1.0,
}

export class TTSService extends GLM5Client {
  private options: TTSOptions

  constructor(config: { apiKey: string; options?: Partial<TTSOptions> }) {
    super(config)
    this.options = { ...DEFAULT_TTS_OPTIONS, ...config.options }
  }

  /**
   * 合成语音
   */
  async synthesize(text: string, options?: Partial<TTSOptions>): Promise<TTSResponse> {
    const mergedOptions = { ...this.options, ...options }
    const response = await this.requestRaw('/audio/tts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'tts-1',
        input: text,
        voice: mergedOptions.voice,
        speed: mergedOptions.speed,
        response_format: 'mp3',
      }),
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(error.error?.message || '语音合成失败')
    }

    // 获取音频数据
    const audioBlob = await response.blob()
    const audioUrl = URL.createObjectURL(audioBlob)

    // 估算时长（粗略：中文约 3 字/秒）
    const estimatedDuration = text.length / 3

    return {
      audioUrl,
      duration: estimatedDuration,
    }
  }

  /**
   * 释放音频 URL
   */
  releaseAudioUrl(url: string): void {
    URL.revokeObjectURL(url)
  }
}

// 备用方案：使用浏览器原生 SpeechSynthesis
export class BrowserTTSService {
  private synthesis: SpeechSynthesis

  constructor() {
    this.synthesis = window.speechSynthesis
  }

  /**
   * 检查是否支持
   */
  isSupported(): boolean {
    return 'speechSynthesis' in window
  }

  /**
   * 合成并播放
   */
  speak(text: string, options?: { rate?: number; pitch?: number; onEnd?: () => void }): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.isSupported()) {
        reject(new Error('浏览器不支持语音合成'))
        return
      }

      // 取消当前播放
      this.synthesis.cancel()

      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = 'zh-CN'
      utterance.rate = options?.rate ?? 1.0
      utterance.pitch = options?.pitch ?? 1.0

      utterance.onend = () => {
        options?.onEnd?.()
        resolve()
      }

      utterance.onerror = (event) => {
        reject(new Error(`语音合成错误: ${event.error}`))
      }

      this.synthesis.speak(utterance)
    })
  }

  /**
   * 停止播放
   */
  stop(): void {
    this.synthesis.cancel()
  }

  /**
   * 暂停播放
   */
  pause(): void {
    this.synthesis.pause()
  }

  /**
   * 恢复播放
   */
  resume(): void {
    this.synthesis.resume()
  }

  /**
   * 是否正在播放
   */
  isSpeaking(): boolean {
    return this.synthesis.speaking
  }
}
