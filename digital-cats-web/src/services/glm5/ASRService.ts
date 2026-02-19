/**
 * ASR 服务 - 语音识别
 */
import { GLM5Client } from './GLM5Client'
import type { ASRResponse } from '@/types'

interface RecognitionResultEvent {
  resultIndex: number
  results: ArrayLike<{
    isFinal: boolean
    0?: { transcript?: string }
  }>
}

interface RecognitionErrorEvent {
  error?: string
}

interface BrowserRecognition {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((event: RecognitionResultEvent) => void) | null
  onend: (() => void) | null
  onerror: ((event: RecognitionErrorEvent) => void) | null
  start(): void
  stop(): void
}

export class ASRService extends GLM5Client {
  /**
   * 语音识别
   * @param audioBlob 音频数据
   */
  async recognize(audioBlob: Blob): Promise<ASRResponse> {
    // 将 Blob 转换为 base64
    const arrayBuffer = await audioBlob.arrayBuffer()
    const base64Audio = btoa(
      new Uint8Array(arrayBuffer).reduce(
        (data, byte) => data + String.fromCharCode(byte),
        ''
      )
    )

    // 检测音频格式
    const mimeType = audioBlob.type || 'audio/webm'
    const format = mimeType.includes('webm') ? 'webm' :
                   mimeType.includes('mp4') ? 'mp4' :
                   mimeType.includes('wav') ? 'wav' : 'webm'

    const response = await this.post<{
      text: string
      confidence?: number
    }>('/audio/asr', {
      audio: base64Audio,
      format,
      model: 'whisper-1',
    })

    if (!response.success || !response.data) {
      throw new Error(response.error || '语音识别失败')
    }

    return {
      text: response.data.text,
      confidence: response.data.confidence ?? 0.9,
    }
  }
}

// 备用方案：使用浏览器原生 SpeechRecognition
export class BrowserASRService {
  private recognition: BrowserRecognition | null = null
  private isListening: boolean = false

  constructor() {
    const SpeechRecognitionCtor =
      window.SpeechRecognition || window.webkitSpeechRecognition

    if (SpeechRecognitionCtor) {
      this.recognition = new SpeechRecognitionCtor()
      this.recognition.continuous = false
      this.recognition.interimResults = true
      this.recognition.lang = 'zh-CN'
    }
  }

  /**
   * 检查是否支持
   */
  isSupported(): boolean {
    return this.recognition !== null
  }

  /**
   * 开始识别
   */
  start(): Promise<string> {
    return new Promise((resolve, reject) => {
      if (!this.recognition) {
        reject(new Error('浏览器不支持语音识别'))
        return
      }

      let finalTranscript = ''

      this.recognition.onresult = (event: RecognitionResultEvent) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i]
          if (result?.isFinal) {
            const alternative = result[0]
            if (alternative?.transcript) {
              finalTranscript += alternative.transcript
            }
          }
        }
      }

      this.recognition.onend = () => {
        this.isListening = false
        resolve(finalTranscript)
      }

      this.recognition.onerror = (event: RecognitionErrorEvent) => {
        this.isListening = false
        reject(new Error(`语音识别错误: ${event.error ?? '未知错误'}`))
      }

      this.isListening = true
      this.recognition.start()
    })
  }

  /**
   * 停止识别
   */
  stop(): void {
    if (this.recognition && this.isListening) {
      this.recognition.stop()
      this.isListening = false
    }
  }
}
