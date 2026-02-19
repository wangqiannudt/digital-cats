import type { ASRResponse } from '@/types'
import { LocalGatewayClient } from './LocalGatewayClient'

export class LocalASRService {
  private client: LocalGatewayClient
  private model: 'small' | 'base'

  constructor(config: { baseUrl: string; model?: 'small' | 'base' }) {
    this.client = new LocalGatewayClient({ baseUrl: config.baseUrl })
    this.model = config.model ?? 'small'
  }

  setConfig(config: { baseUrl: string; model?: 'small' | 'base' }): void {
    this.client.setBaseUrl(config.baseUrl)
    this.model = config.model ?? this.model
  }

  async recognize(audioBlob: Blob): Promise<ASRResponse> {
    const result = await this.client.asr(audioBlob, {
      language: 'zh',
      model: this.model,
    })

    return {
      text: result.text,
      confidence: result.confidence,
    }
  }
}
