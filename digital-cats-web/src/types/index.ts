/**
 * 数字猫咪 - 类型定义
 */

declare global {
  interface Window {
    SpeechRecognition?: new () => {
      continuous: boolean
      interimResults: boolean
      lang: string
      onresult: ((event: unknown) => void) | null
      onend: (() => void) | null
      onerror: ((event: unknown) => void) | null
      start(): void
      stop(): void
    }
    webkitSpeechRecognition?: new () => {
      continuous: boolean
      interimResults: boolean
      lang: string
      onresult: ((event: unknown) => void) | null
      onend: (() => void) | null
      onerror: ((event: unknown) => void) | null
      start(): void
      stop(): void
    }
  }
}

export {}

// 动画状态
export type AnimationState = 'idle' | 'listening' | 'thinking' | 'speaking'
export type AsrProvider = 'browser' | 'glm' | 'local'
export type TtsProvider = 'browser' | 'glm' | 'local'
export type LlmProvider = 'glm' | 'local'
export type SpeechProvider = AsrProvider | TtsProvider
export type LatencyMode = 'balanced' | 'quality' | 'fast'
export type ThinkingPhase = '识别中' | '理解中' | '组织回复中' | '合成中' | null

// 情感类型
export type EmotionType = 'neutral' | 'happy' | 'curious' | 'sad' | 'angry' | 'surprised'

// 对话状态
export type ConversationStatus = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error'

// 消息
export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  emotion?: EmotionType
  timestamp: number
}

// 猫咪动画配置
export interface CatAnimationConfig {
  idleAnimations: string[]
  speakingBlendshapes: string[]
  emotionMapping: Record<EmotionType, EmotionConfig>
}

// 表情配置
export interface EmotionConfig {
  eyebrowOffset: number      // 眉毛偏移
  eyeOpenness: number        // 眼睛开合度
  mouthCornerOffset: number  // 嘴角偏移
  earRotation: number        // 耳朵旋转
  headTilt: number           // 头部倾斜
}

// GLM-5 API 响应
export interface GLM5Response {
  success: boolean
  data?: unknown
  error?: string
}

// ASR 响应
export interface ASRResponse {
  text: string
  confidence: number
}

// LLM 响应
export interface LLMResponse {
  content: string
  emotion: EmotionType
  timing?: {
    llm_ms?: number
  }
}

// TTS 响应
export interface TTSResponse {
  audioUrl: string
  duration: number
}

// 音频分析数据
export interface AudioAnalysisData {
  volume: number       // 0-1
  frequency: number    // 主要频率
  timestamp: number
}

// 场景配置
export interface SceneConfig {
  backgroundColor: number
  ambientLightColor: number
  ambientLightIntensity: number
  mainLightColor: number
  mainLightIntensity: number
  enableParticles: boolean
  enableShadows: boolean
}

// 触控交互事件
export interface TouchInteractionEvent {
  type: 'tap' | 'hold' | 'pet' | 'drag'
  position: { x: number; y: number }
  duration?: number
}

// 猫咪配置
export interface CatConfig {
  name: string
  modelPath: string
  scale: number
  position: { x: number; y: number; z: number }
}

// 应用设置
export interface AppSettings {
  apiKey: string
  catName: string
  voiceEnabled: boolean
  subtitlesEnabled: boolean
  volume: number
  asrProvider: AsrProvider
  ttsProvider: TtsProvider
  llmProvider: LlmProvider
  localGatewayUrl: string
  localLlmModel: string
  localAsrModel: 'small' | 'base'
  localTtsVoice: string
  latencyMode: LatencyMode
  preferBrowserAsr: boolean
  localLlmKeepAlive: string
  localLlmNumCtx: number
  cloudFallbackEnabled: boolean
}
