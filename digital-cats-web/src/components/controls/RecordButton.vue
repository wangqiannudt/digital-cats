<script setup lang="ts">
/**
 * 录音按钮组件 - 仅负责按住/松开手势
 */
import { ref, computed, onUnmounted } from 'vue'
import { useConversationStore } from '@/stores/conversation'

// Emits
const emit = defineEmits<{
  (e: 'captureStart'): void
  (e: 'captureEnd'): void
  (e: 'captureCancel'): void
  (e: 'error', message: string): void
}>()

// Stores
const conversationStore = useConversationStore()

// 状态
const isPressed = ref(false)
const volumeLevel = ref(0)
let animationFrame: number | null = null

// 计算属性
const buttonClass = computed(() => ({
  'record-button': true,
  'is-recording': isPressed.value,
}))

// 音量动画
function startVolumeAnimation() {
  const animate = () => {
    if (!isPressed.value) return
    // 模拟音量变化
    volumeLevel.value = 0.3 + Math.random() * 0.5
    conversationStore.setAudioLevel(volumeLevel.value)
    animationFrame = requestAnimationFrame(animate)
  }
  animate()
}

function stopVolumeAnimation() {
  if (animationFrame) {
    cancelAnimationFrame(animationFrame)
    animationFrame = null
  }
  volumeLevel.value = 0
  conversationStore.setAudioLevel(0)
}

// 开始语音识别
async function startListening() {
  if (conversationStore.status === 'speaking' || conversationStore.status === 'thinking') {
    emit('error', '正在处理中，请稍后再试')
    return
  }

  if (isPressed.value) {
    return
  }

  try {
    isPressed.value = true
    conversationStore.setRecording(true)
    startVolumeAnimation()
    emit('captureStart')
  } catch (error) {
    isPressed.value = false
    conversationStore.setRecording(false)
    emit('error', error instanceof Error ? error.message : '语音识别启动失败')
  }
}

// 停止语音识别
async function stopListening() {
  if (!isPressed.value) return

  try {
    isPressed.value = false
    stopVolumeAnimation()
    conversationStore.setRecording(false)
    emit('captureEnd')
  } catch (error) {
    emit('error', error instanceof Error ? error.message : '语音识别失败')
  }
}

// 取消
function cancelListening() {
  if (!isPressed.value) return

  stopVolumeAnimation()
  isPressed.value = false
  conversationStore.setRecording(false)
  emit('captureCancel')
}

// 鼠标/触摸事件处理
function handlePointerDown() {
  startListening()
}

function handlePointerUp() {
  stopListening()
}

// 清理
onUnmounted(() => {
  cancelListening()
})

// 暴露方法
defineExpose({
  cancelListening,
})
</script>

<template>
  <div class="record-button-container">
    <button
      :class="buttonClass"
      @pointerdown="handlePointerDown"
      @pointerup="handlePointerUp"
    >
      <div class="button-content">
        <!-- 麦克风图标 -->
        <svg
          v-if="!isPressed"
          class="mic-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <line x1="12" y1="19" x2="12" y2="23" />
          <line x1="8" y1="23" x2="16" y2="23" />
        </svg>

        <!-- 录音波形 -->
        <div v-else class="waveform">
          <div
            v-for="i in 5"
            :key="i"
            class="wave-bar"
            :style="{
              height: `${20 + volumeLevel * 30 * (0.5 + Math.random() * 0.5)}px`,
              animationDelay: `${i * 0.1}s`
            }"
          ></div>
        </div>
      </div>

      <!-- 波纹效果 -->
      <div v-if="isPressed" class="ripple-container">
        <div class="ripple ripple-1"></div>
        <div class="ripple ripple-2"></div>
        <div class="ripple ripple-3"></div>
      </div>
    </button>

    <!-- 提示文字 -->
    <p class="hint-text">
      <template v-if="isPressed">
        正在倾听...
      </template>
      <template v-else>
        按住说话
      </template>
    </p>
  </div>
</template>

<style scoped>
.record-button-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.record-button {
  position: relative;
  width: 72px;
  height: 72px;
  border-radius: 50%;
  border: none;
  background: linear-gradient(135deg, #FF9F5A 0%, #FFB86C 100%);
  box-shadow: 0 4px 20px rgba(255, 159, 90, 0.4);
  cursor: pointer;
  transition: all 0.3s ease;
  overflow: visible;
}

.record-button:hover:not(.is-disabled) {
  transform: scale(1.05);
  box-shadow: 0 6px 24px rgba(255, 159, 90, 0.5);
}

.record-button:active:not(.is-disabled),
.record-button.is-recording {
  transform: scale(0.95);
  background: linear-gradient(135deg, #FF7B7B 0%, #FF9F5A 100%);
}

.record-button.is-disabled {
  background: #D4C4B0;
  cursor: not-allowed;
  box-shadow: none;
}

.button-content {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
}

.mic-icon {
  width: 28px;
  height: 28px;
  color: white;
}

.waveform {
  display: flex;
  align-items: center;
  gap: 3px;
  height: 40px;
}

.wave-bar {
  width: 4px;
  background: white;
  border-radius: 2px;
  animation: wave 0.5s ease-in-out infinite alternate;
}

@keyframes wave {
  from {
    transform: scaleY(0.5);
  }
  to {
    transform: scaleY(1);
  }
}

.ripple-container {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  pointer-events: none;
}

.ripple {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  border: 2px solid rgba(255, 159, 90, 0.5);
  animation: ripple 2s ease-out infinite;
}

.ripple-1 {
  width: 72px;
  height: 72px;
  animation-delay: 0s;
}

.ripple-2 {
  width: 72px;
  height: 72px;
  animation-delay: 0.5s;
}

.ripple-3 {
  width: 72px;
  height: 72px;
  animation-delay: 1s;
}

@keyframes ripple {
  0% {
    width: 72px;
    height: 72px;
    opacity: 1;
  }
  100% {
    width: 120px;
    height: 120px;
    opacity: 0;
  }
}

.hint-text {
  font-family: 'Nunito', sans-serif;
  font-size: 12px;
  color: #8B7355;
  text-align: center;
}
</style>
