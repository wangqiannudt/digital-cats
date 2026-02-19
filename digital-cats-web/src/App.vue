<script setup lang="ts">
/**
 * 数字猫咪 - 主应用组件
 */
import { ref, watch, onUnmounted } from 'vue'
import SceneContainer from '@/components/scene/SceneContainer.vue'
import RecordButton from '@/components/controls/RecordButton.vue'
import StatusBar from '@/components/controls/StatusBar.vue'
import ChatHistory from '@/components/chat/ChatHistory.vue'
import SettingsPanel from '@/components/settings/SettingsPanel.vue'
import { useConversationStore } from '@/stores/conversation'
import { useSettingsStore } from '@/stores/settings'
import { useConversation } from '@/composables/useConversation'

// Stores
const conversationStore = useConversationStore()
const settingsStore = useSettingsStore()

// Composable
const {
  cancel,
  reconfigure,
  startCapture,
  stopCaptureAndProcess,
  onAudioLevel,
} = useConversation()

// Refs
const sceneContainerRef = ref<InstanceType<typeof SceneContainer> | null>(null)
const showSettings = ref(false)
const showChat = ref(false)
const sceneReady = ref(false)

// 状态
const errorMessage = ref<string | null>(null)

let unsubscribeAudioLevel: (() => void) | null = null

// 监听说话状态 - 统一驱动嘴型动画
watch(
  () => conversationStore.status,
  (status) => {
    if (status === 'speaking') {
      sceneContainerRef.value?.startLipSync()
    } else if (status === 'idle' || status === 'error') {
      sceneContainerRef.value?.stopLipSync()
      sceneContainerRef.value?.setMouthOpen(0)
    }
  }
)

// 场景就绪
function handleSceneReady() {
  sceneReady.value = true
  reconfigure()
  unsubscribeAudioLevel = onAudioLevel((level) => {
    sceneContainerRef.value?.setMouthOpen(level)
  })
}

// 场景错误
function handleSceneError(message: string) {
  errorMessage.value = message
}

// 语音开始
async function handleSpeechStart() {
  try {
    cancel()
    await startCapture()
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '语音识别启动失败'
    conversationStore.setStatus('error')
  }
}

// 语音结束
async function handleCaptureEnd() {
  try {
    await stopCaptureAndProcess()
  } catch (error) {
    console.error('处理语音失败:', error)
    errorMessage.value = error instanceof Error ? error.message : '处理失败'
  }
}

// 语音错误
function handleSpeechError(message: string) {
  errorMessage.value = message
}

// 打开设置
function openSettings() {
  showSettings.value = true
}

// 关闭设置
function closeSettings() {
  showSettings.value = false
  // 重新初始化服务
  reconfigure()
}

// 切换聊天记录
function toggleChat() {
  showChat.value = !showChat.value
}

// 清除错误
function clearError() {
  errorMessage.value = null
  conversationStore.setError(null)
  conversationStore.setStatus('idle')
}

// 场景点击（触控交互）
function handleSceneClick() {
  // 可以添加触控交互逻辑
}

onUnmounted(() => {
  unsubscribeAudioLevel?.()
})
</script>

<template>
  <div class="app-container">
    <!-- 3D 场景 -->
    <div class="scene-wrapper" @click="handleSceneClick">
      <SceneContainer
        ref="sceneContainerRef"
        @ready="handleSceneReady"
        @error="handleSceneError"
      />
    </div>

    <!-- 顶部导航 -->
    <header class="top-nav">
      <button class="nav-button" @click="toggleChat">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      </button>

      <h1 class="app-title">{{ settingsStore.settings.catName }}</h1>

      <button class="nav-button" @click="openSettings">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </button>
    </header>

    <!-- 状态栏 -->
    <div class="status-wrapper">
      <StatusBar />
    </div>

    <!-- 聊天记录 -->
    <Transition name="slide-up">
      <div v-if="showChat" class="chat-wrapper">
        <ChatHistory />
      </div>
    </Transition>

    <!-- 底部控制区 -->
    <footer class="bottom-controls">
      <RecordButton
        v-if="sceneReady"
        @capture-start="handleSpeechStart"
        @capture-end="handleCaptureEnd"
        @capture-cancel="cancel"
        @error="handleSpeechError"
      />
    </footer>

    <!-- 设置面板 -->
    <Transition name="fade">
      <SettingsPanel v-if="showSettings" @close="closeSettings" />
    </Transition>

    <!-- 错误提示 -->
    <Transition name="fade">
      <div v-if="errorMessage" class="error-toast" @click="clearError">
        <span>{{ errorMessage }}</span>
        <button class="toast-close">×</button>
      </div>
    </Transition>

    <!-- 首次使用提示 -->
    <Transition name="fade">
      <div v-if="!settingsStore.isConfigured() && sceneReady" class="welcome-hint">
        <p>点击右上角设置按钮，配置接口密钥开始对话</p>
      </div>
    </Transition>
  </div>
</template>

<style>
/* 全局样式 */
@import url('https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700&family=Playfair+Display:wght@500;600;700&display=swap');

* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

html, body, #app {
  width: 100%;
  height: 100%;
  overflow: hidden;
}

body {
  font-family: 'Nunito', sans-serif;
  background: linear-gradient(180deg, #FFF9F0 0%, #FFE8D6 100%);
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
</style>

<style scoped>
.app-container {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.scene-wrapper {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 1;
}

.top-nav {
  position: relative;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  padding-top: max(16px, env(safe-area-inset-top));
}

.nav-button {
  width: 44px;
  height: 44px;
  border: none;
  background: rgba(255, 255, 255, 0.9);
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 10px rgba(139, 115, 85, 0.1);
  transition: all 0.2s;
}

.nav-button:hover {
  transform: scale(1.05);
  box-shadow: 0 4px 16px rgba(139, 115, 85, 0.15);
}

.nav-button svg {
  width: 20px;
  height: 20px;
  color: #5A4A3A;
}

.app-title {
  font-family: 'Playfair Display', serif;
  font-size: 24px;
  font-weight: 600;
  color: #3D3448;
  text-shadow: 0 2px 4px rgba(255, 255, 255, 0.5);
}

.status-wrapper {
  position: relative;
  z-index: 10;
  display: flex;
  justify-content: center;
  padding: 0 20px;
}

.chat-wrapper {
  position: relative;
  z-index: 10;
  margin: 16px 20px;
}

.bottom-controls {
  position: relative;
  z-index: 10;
  display: flex;
  justify-content: center;
  padding: 20px;
  padding-bottom: max(20px, env(safe-area-inset-bottom));
  margin-top: auto;
}

.error-toast {
  position: fixed;
  top: 80px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 100;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 20px;
  background: rgba(255, 123, 123, 0.95);
  border-radius: 12px;
  box-shadow: 0 4px 20px rgba(255, 123, 123, 0.3);
  cursor: pointer;
}

.error-toast span {
  font-size: 14px;
  color: white;
}

.toast-close {
  width: 20px;
  height: 20px;
  border: none;
  background: rgba(255, 255, 255, 0.3);
  border-radius: 50%;
  color: white;
  font-size: 14px;
  cursor: pointer;
}

.welcome-hint {
  position: fixed;
  bottom: 140px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 10;
  padding: 12px 24px;
  background: rgba(255, 255, 255, 0.95);
  border-radius: 16px;
  box-shadow: 0 4px 20px rgba(139, 115, 85, 0.15);
}

.welcome-hint p {
  font-size: 14px;
  color: #5A4A3A;
  text-align: center;
}

/* 过渡动画 */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.slide-up-enter-active,
.slide-up-leave-active {
  transition: all 0.3s ease;
}

.slide-up-enter-from,
.slide-up-leave-to {
  opacity: 0;
  transform: translateY(20px);
}
</style>
