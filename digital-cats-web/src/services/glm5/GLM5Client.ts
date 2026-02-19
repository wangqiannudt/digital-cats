/**
 * GLM-5 API 客户端封装
 */
import type { GLM5Response } from '@/types'

// 默认走 Coding 线路，适配 GLM Coding 套餐。
// 如需切换为通用 API 线路，可设置 VITE_GLM5_BASE_URL。
const GLM5_API_BASE =
  import.meta.env.VITE_GLM5_BASE_URL || 'https://open.bigmodel.cn/api/coding/paas/v4'

export interface GLM5ClientConfig {
  apiKey: string
  baseUrl?: string
  timeout?: number
}

export class GLM5Client {
  protected apiKey: string
  protected baseUrl: string
  protected timeout: number

  constructor(config: GLM5ClientConfig) {
    this.apiKey = config.apiKey
    this.baseUrl = config.baseUrl || GLM5_API_BASE
    this.timeout = config.timeout || 60000
  }

  /**
   * 发送请求
   */
  protected async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<GLM5Response & { data?: T }> {
    const url = `${this.baseUrl}${endpoint}`

    try {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), this.timeout)

      const response = await fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`,
          ...options.headers,
        },
        signal: controller.signal,
      })

      clearTimeout(timeoutId)

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.error?.message || `HTTP ${response.status}`)
      }

      const data = await response.json()

      return {
        success: true,
        data,
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        return {
          success: false,
          error: '请求超时',
        }
      }

      return {
        success: false,
        error: error instanceof Error ? error.message : '未知错误',
      }
    }
  }

  /**
   * 发送 POST 请求
   */
  protected async post<T>(endpoint: string, body: unknown): Promise<GLM5Response & { data?: T }> {
    return this.request<T>(endpoint, {
      method: 'POST',
      body: JSON.stringify(body),
    })
  }

  protected async requestRaw(endpoint: string, options: RequestInit = {}): Promise<Response> {
    const url = `${this.baseUrl}${endpoint}`
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), this.timeout)

    try {
      const response = await fetch(url, {
        ...options,
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          ...options.headers,
        },
        signal: controller.signal,
      })
      return response
    } finally {
      clearTimeout(timeoutId)
    }
  }

  /**
   * 更新 API Key
   */
  setApiKey(apiKey: string): void {
    this.apiKey = apiKey
  }
}
