/**
 * 设置状态管理 - Pinia Store
 */
import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import type { AppSettings } from '@/types'

const STORAGE_KEY = 'digital-cats-settings'

const DEFAULT_SETTINGS: AppSettings = {
  apiKey: '',
  catName: '小橘',
  voiceEnabled: true,
  subtitlesEnabled: true,
  volume: 0.8,
  asrProvider: 'browser',
  ttsProvider: 'local',
  llmProvider: 'local',
  localGatewayUrl: 'http://127.0.0.1:8787',
  localLlmModel: 'qwen2.5:1.5b',
  localAsrModel: 'small',
  localTtsVoice: 'zh_CN-huayan-medium',
  latencyMode: 'balanced',
  preferBrowserAsr: true,
  localLlmKeepAlive: '30m',
  localLlmNumCtx: 2048,
  cloudFallbackEnabled: false,
}

export const useSettingsStore = defineStore('settings', () => {
  function isAsrProvider(value: unknown): value is AppSettings['asrProvider'] {
    return value === 'browser' || value === 'glm' || value === 'local'
  }

  function isTtsProvider(value: unknown): value is AppSettings['ttsProvider'] {
    return value === 'browser' || value === 'glm' || value === 'local'
  }

  function isLlmProvider(value: unknown): value is AppSettings['llmProvider'] {
    return value === 'glm' || value === 'local'
  }

  function isLocalAsrModel(value: unknown): value is AppSettings['localAsrModel'] {
    return value === 'small' || value === 'base'
  }

  function isLatencyMode(value: unknown): value is AppSettings['latencyMode'] {
    return value === 'balanced' || value === 'quality' || value === 'fast'
  }

  function toPositiveInteger(value: unknown, fallback: number): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return fallback
    }
    const normalized = Math.floor(value)
    return normalized > 0 ? normalized : fallback
  }

  function normalizeSettings(raw: Partial<AppSettings>): AppSettings {
    return {
      ...DEFAULT_SETTINGS,
      ...raw,
      asrProvider: isAsrProvider(raw.asrProvider) ? raw.asrProvider : DEFAULT_SETTINGS.asrProvider,
      ttsProvider: isTtsProvider(raw.ttsProvider) ? raw.ttsProvider : DEFAULT_SETTINGS.ttsProvider,
      llmProvider: isLlmProvider(raw.llmProvider) ? raw.llmProvider : DEFAULT_SETTINGS.llmProvider,
      localAsrModel: isLocalAsrModel(raw.localAsrModel) ? raw.localAsrModel : DEFAULT_SETTINGS.localAsrModel,
      localGatewayUrl: raw.localGatewayUrl?.trim() || DEFAULT_SETTINGS.localGatewayUrl,
      localLlmModel: raw.localLlmModel?.trim() || DEFAULT_SETTINGS.localLlmModel,
      localTtsVoice: raw.localTtsVoice?.trim() || DEFAULT_SETTINGS.localTtsVoice,
      latencyMode: isLatencyMode(raw.latencyMode) ? raw.latencyMode : DEFAULT_SETTINGS.latencyMode,
      preferBrowserAsr: typeof raw.preferBrowserAsr === 'boolean'
        ? raw.preferBrowserAsr
        : DEFAULT_SETTINGS.preferBrowserAsr,
      localLlmKeepAlive: raw.localLlmKeepAlive?.trim() || DEFAULT_SETTINGS.localLlmKeepAlive,
      localLlmNumCtx: toPositiveInteger(raw.localLlmNumCtx, DEFAULT_SETTINGS.localLlmNumCtx),
      cloudFallbackEnabled: typeof raw.cloudFallbackEnabled === 'boolean'
        ? raw.cloudFallbackEnabled
        : DEFAULT_SETTINGS.cloudFallbackEnabled,
    }
  }

  // 从 localStorage 加载设置
  const loadSettings = (): AppSettings => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<AppSettings>
        return normalizeSettings(parsed)
      }
    } catch (e) {
      console.warn('加载设置失败:', e)
    }
    return normalizeSettings({})
  }

  // 状态
  const settings = ref<AppSettings>(loadSettings())

  // 计算属性
  const isConfigured = () => {
    const requiresApiKey = settings.value.asrProvider === 'glm'
      || settings.value.ttsProvider === 'glm'
      || settings.value.llmProvider === 'glm'
    return !requiresApiKey || !!settings.value.apiKey.trim()
  }

  // 方法
  function updateSettings(newSettings: Partial<AppSettings>) {
    settings.value = normalizeSettings({ ...settings.value, ...newSettings })
  }

  function resetSettings() {
    settings.value = normalizeSettings({})
  }

  // 监听变化并保存到 localStorage
  watch(
    settings,
    (newSettings) => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(newSettings))
      } catch (e) {
        console.warn('保存设置失败:', e)
      }
    },
    { deep: true }
  )

  return {
    settings,
    isConfigured,
    updateSettings,
    resetSettings,
  }
})
