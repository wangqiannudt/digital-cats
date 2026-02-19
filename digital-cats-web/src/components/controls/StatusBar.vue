<script setup lang="ts">
/**
 * 状态显示组件
 */
import { computed } from 'vue'
import { useConversationStore } from '@/stores/conversation'

const store = useConversationStore()

// 状态文本映射
const statusText = computed(() => {
  switch (store.status) {
    case 'listening':
      return '正在倾听...'
    case 'thinking':
      return store.thinkingPhase ?? '处理中...'
    case 'speaking':
      return '正在回复...'
    case 'error':
      return store.errorMessage || '处理失败'
    default:
      return ''
  }
})

// 是否显示状态
const showStatus = computed(() => store.status !== 'idle')
</script>

<template>
  <Transition name="fade">
    <div v-if="showStatus" class="status-bar">
      <div class="status-indicator" :class="store.status">
        <!-- 思考动画 -->
        <div v-if="store.status === 'thinking'" class="thinking-dots">
          <span></span>
          <span></span>
          <span></span>
        </div>

        <!-- 倾听动画 -->
        <div v-else-if="store.status === 'listening'" class="listening-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          </svg>
        </div>

        <!-- 说话动画 -->
        <div v-else-if="store.status === 'speaking'" class="speaking-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
          </svg>
        </div>

        <div v-else-if="store.status === 'error'" class="error-icon">!</div>
      </div>

      <span class="status-text">{{ statusText }}</span>
    </div>
  </Transition>
</template>

<style scoped>
.status-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  background: rgba(255, 255, 255, 0.9);
  backdrop-filter: blur(10px);
  border-radius: 20px;
  box-shadow: 0 2px 10px rgba(139, 115, 85, 0.1);
}

.status-indicator {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
}

.thinking-dots {
  display: flex;
  gap: 4px;
}

.thinking-dots span {
  width: 6px;
  height: 6px;
  background: #FF9F5A;
  border-radius: 50%;
  animation: bounce 1.4s ease-in-out infinite;
}

.thinking-dots span:nth-child(1) {
  animation-delay: 0s;
}

.thinking-dots span:nth-child(2) {
  animation-delay: 0.2s;
}

.thinking-dots span:nth-child(3) {
  animation-delay: 0.4s;
}

@keyframes bounce {
  0%, 80%, 100% {
    transform: scale(0.6);
    opacity: 0.5;
  }
  40% {
    transform: scale(1);
    opacity: 1;
  }
}

.listening-icon svg,
.speaking-icon svg {
  width: 20px;
  height: 20px;
  color: #FF9F5A;
}

.listening-icon svg {
  animation: pulse 1s ease-in-out infinite;
}

.speaking-icon svg {
  animation: speak 0.5s ease-in-out infinite alternate;
}

@keyframes pulse {
  0%, 100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.1);
  }
}

@keyframes speak {
  0% {
    transform: scale(1);
  }
  100% {
    transform: scale(1.1);
  }
}

.status-text {
  font-family: 'Nunito', sans-serif;
  font-size: 14px;
  color: #5A4A3A;
}

.error-icon {
  color: #E85858;
  font-weight: 700;
  font-size: 16px;
}

/* 过渡动画 */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease, transform 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}
</style>
