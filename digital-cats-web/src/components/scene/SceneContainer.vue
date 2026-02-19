<script setup lang="ts">
/**
 * 3D 场景容器组件
 */
import { ref, onMounted, onUnmounted, watch } from 'vue'
import { SceneManager } from '@/three/scene/SceneManager'
import { CatModel } from '@/three/models/CatModel'
import { AnimationController } from '@/three/animation/AnimationController'
import { LipSyncDriver } from '@/three/animation/LipSyncDriver'
import { useConversationStore } from '@/stores/conversation'
import type { ConversationStatus, EmotionType } from '@/types'

// Props
const props = defineProps<{
  modelPath?: string
}>()

// Emits
const emit = defineEmits<{
  (e: 'ready'): void
  (e: 'error', message: string): void
}>()

// Refs
const containerRef = ref<HTMLDivElement | null>(null)

// Store
const store = useConversationStore()

// Three.js 相关
let sceneManager: SceneManager | null = null
let catModel: CatModel | null = null
let animationController: AnimationController | null = null
let lipSyncDriver: LipSyncDriver | null = null

// 加载状态
const isLoading = ref(true)
const loadingProgress = ref(0)
const loadingMessage = ref('正在初始化场景...')
const isModelFallback = ref(false)

// 监听状态变化
watch(() => store.status, (newStatus: ConversationStatus) => {
  if (animationController) {
    animationController.setState(newStatus === 'error' ? 'idle' : newStatus)
  }
})

watch(() => store.currentEmotion, (newEmotion: EmotionType) => {
  if (animationController) {
    animationController.setEmotion(newEmotion)
  }
})

// 初始化场景
async function initScene() {
  if (!containerRef.value) return

  try {
    loadingMessage.value = '正在创建场景...'

    // 创建场景管理器
    sceneManager = new SceneManager(containerRef.value)

    loadingMessage.value = '正在加载猫咪模型...'
    loadingProgress.value = 10

    // 创建猫咪模型
    catModel = new CatModel({
      modelPath: props.modelPath || '/models/cat/cat.glb',
      scale: 1,
      position: { x: 0, y: 0, z: 0 },
    })

    // 加载模型
    await catModel.load((progress) => {
      loadingProgress.value = 10 + progress.percentage * 0.8
    })

    loadingProgress.value = 90
    loadingMessage.value = '正在初始化动画...'

    // 将模型添加到场景
    const model = catModel.getModel()
    if (model) {
      sceneManager.addToScene(model)
    }

    // 创建动画控制器
    animationController = new AnimationController(catModel)

    // 创建嘴型同步驱动器
    lipSyncDriver = new LipSyncDriver(catModel)

    // 添加更新回调
    sceneManager.addUpdateCallback((delta) => {
      catModel?.update(delta)
      animationController?.update(delta)
      lipSyncDriver?.update()
    })

    isModelFallback.value = catModel.isUsingProceduralFallback()

    loadingProgress.value = 100
    loadingMessage.value = '准备就绪！'

    // 开始渲染
    sceneManager.start()

    // 播放待机动画
    catModel.playIdleAnimation()

    isLoading.value = false
    emit('ready')

  } catch (error) {
    console.error('场景初始化失败:', error)
    emit('error', error instanceof Error ? error.message : '场景初始化失败')
  }
}

// 设置嘴型开合
function setMouthOpen(amount: number) {
  lipSyncDriver?.feedAudioData({
    volume: amount,
    frequency: 0,
    timestamp: performance.now(),
  })
}

// 开始嘴型同步
function startLipSync() {
  lipSyncDriver?.start()
}

// 停止嘴型同步
function stopLipSync() {
  lipSyncDriver?.stop()
}

// 暴露方法
defineExpose({
  setMouthOpen,
  startLipSync,
  stopLipSync,
})

onMounted(() => {
  initScene()
})

onUnmounted(() => {
  sceneManager?.dispose()
  catModel?.dispose()
})
</script>

<template>
  <div class="scene-container" ref="containerRef">
    <!-- 加载状态 -->
    <div v-if="isLoading" class="loading-overlay">
      <div class="loading-content">
        <div class="loading-spinner"></div>
        <p class="loading-message">{{ loadingMessage }}</p>
        <div class="loading-bar">
          <div class="loading-progress" :style="{ width: `${loadingProgress}%` }"></div>
        </div>
      </div>
    </div>

    <div v-if="!isLoading && isModelFallback" class="fallback-badge">
      未检测到模型文件，已使用程序化猫咪
    </div>
  </div>
</template>

<style scoped>
.scene-container {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: linear-gradient(180deg, #FFF9F0 0%, #FFE8D6 100%);
}

.loading-overlay {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(180deg, #FFF9F0 0%, #FFE8D6 100%);
  z-index: 10;
}

.loading-content {
  text-align: center;
}

.loading-spinner {
  width: 48px;
  height: 48px;
  border: 3px solid #F5E6D3;
  border-top-color: #FF9F5A;
  border-radius: 50%;
  animation: spin 1s linear infinite;
  margin: 0 auto 16px;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.loading-message {
  font-family: 'Nunito', sans-serif;
  font-size: 14px;
  color: #8B7355;
  margin-bottom: 12px;
}

.loading-bar {
  width: 200px;
  height: 4px;
  background: #F5E6D3;
  border-radius: 2px;
  overflow: hidden;
  margin: 0 auto;
}

.loading-progress {
  height: 100%;
  background: linear-gradient(90deg, #FF9F5A, #FFB86C);
  transition: width 0.3s ease;
}

.fallback-badge {
  position: absolute;
  right: 16px;
  bottom: 16px;
  z-index: 8;
  padding: 8px 12px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.9);
  color: #8B7355;
  font-size: 12px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
}
</style>
