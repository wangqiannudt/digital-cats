/**
 * 对话状态管理 - Pinia Store
 */
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { ConversationStatus, Message, EmotionType, ThinkingPhase } from '@/types'

interface ConversationTiming {
  asrMs: number
  llmMs: number
  ttsMs: number
  totalMs: number
  timestamp: number
}

const MAX_TIMING_HISTORY = 12

export const useConversationStore = defineStore('conversation', () => {
  // 状态
  const status = ref<ConversationStatus>('idle')
  const messages = ref<Message[]>([])
  const currentEmotion = ref<EmotionType>('neutral')
  const isRecording = ref(false)
  const audioLevel = ref(0)
  const errorMessage = ref<string | null>(null)
  const thinkingPhase = ref<ThinkingPhase>(null)
  const recentTimings = ref<ConversationTiming[]>([])

  // 计算属性
  const isIdle = computed(() => status.value === 'idle')
  const isListening = computed(() => status.value === 'listening')
  const isThinking = computed(() => status.value === 'thinking')
  const isSpeaking = computed(() => status.value === 'speaking')
  const isError = computed(() => status.value === 'error')

  const messageCount = computed(() => messages.value.length)
  const lastMessage = computed(() =>
    messages.value.length > 0 ? messages.value[messages.value.length - 1] : null
  )

  // 方法
  function setStatus(newStatus: ConversationStatus) {
    status.value = newStatus
  }

  function setRecording(value: boolean) {
    isRecording.value = value
  }

  function setAudioLevel(level: number) {
    audioLevel.value = Math.max(0, Math.min(1, level))
  }

  function setEmotion(emotion: EmotionType) {
    currentEmotion.value = emotion
  }

  function addMessage(message: Omit<Message, 'id' | 'timestamp'>) {
    const newMessage: Message = {
      ...message,
      id: `msg-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: Date.now(),
    }
    messages.value.push(newMessage)
    return newMessage
  }

  function clearMessages() {
    messages.value = []
  }

  function setError(error: string | null) {
    errorMessage.value = error
  }

  function setThinkingPhase(phase: ThinkingPhase) {
    thinkingPhase.value = phase
  }

  function pushTiming(timing: Omit<ConversationTiming, 'timestamp'>) {
    recentTimings.value = [
      {
        ...timing,
        timestamp: Date.now(),
      },
      ...recentTimings.value,
    ].slice(0, MAX_TIMING_HISTORY)
  }

  function reset() {
    status.value = 'idle'
    currentEmotion.value = 'neutral'
    isRecording.value = false
    audioLevel.value = 0
    errorMessage.value = null
    thinkingPhase.value = null
  }

  return {
    // 状态
    status,
    messages,
    currentEmotion,
    isRecording,
    audioLevel,
    errorMessage,
    thinkingPhase,
    recentTimings,

    // 计算属性
    isIdle,
    isListening,
    isThinking,
    isSpeaking,
    isError,
    messageCount,
    lastMessage,

    // 方法
    setStatus,
    setRecording,
    setAudioLevel,
    setEmotion,
    addMessage,
    clearMessages,
    setError,
    setThinkingPhase,
    pushTiming,
    reset,
  }
})
