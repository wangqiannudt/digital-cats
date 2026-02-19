import type { TTSResponse } from '@/types'
import { LocalGatewayClient } from './LocalGatewayClient'

export class LocalTTSService {
  private client: LocalGatewayClient
  private voice: string

  constructor(config: { baseUrl: string; voice?: string }) {
    this.client = new LocalGatewayClient({ baseUrl: config.baseUrl })
    this.voice = config.voice ?? 'zh_CN-huayan-medium'
  }

  setConfig(config: { baseUrl: string; voice?: string }): void {
    this.client.setBaseUrl(config.baseUrl)
    this.voice = config.voice ?? this.voice
  }

  async synthesize(text: string): Promise<TTSResponse> {
    const result = await this.client.tts({
      text,
      voice: this.voice,
      length_scale: 1.0,
      noise_scale: 0.667,
      noise_w_scale: 0.8,
    })

    const audioUrl = URL.createObjectURL(result.blob)

    return {
      audioUrl,
      duration: text.length / 3,
    }
  }

  releaseAudioUrl(url: string): void {
    URL.revokeObjectURL(url)
  }

  async getVoices(): Promise<string[]> {
    const result = await this.client.voices()
    return result.voices
  }
}
