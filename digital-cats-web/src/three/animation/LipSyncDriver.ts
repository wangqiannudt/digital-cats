/**
 * 嘴型同步驱动器 - 从音频分析数据驱动嘴型
 */
import type { AudioAnalysisData } from '@/types'
import { CatModel } from '../models/CatModel'

export interface LipSyncConfig {
  // 音量阈值，低于此值不张开嘴
  volumeThreshold: number
  // 嘴型开合最大值
  maxMouthOpen: number
  // 平滑系数
  smoothFactor: number
  // 延迟（毫秒）
  delay: number
}

const DEFAULT_CONFIG: LipSyncConfig = {
  volumeThreshold: 0.05,
  maxMouthOpen: 0.8,
  smoothFactor: 0.3,
  delay: 50,
}

export class LipSyncDriver {
  private catModel: CatModel
  private config: LipSyncConfig
  private isRunning: boolean = false
  private currentMouthOpen: number = 0
  private targetMouthOpen: number = 0
  private audioBuffer: AudioAnalysisData[] = []

  constructor(catModel: CatModel, config: Partial<LipSyncConfig> = {}) {
    this.catModel = catModel
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  /**
   * 开始嘴型同步
   */
  start(): void {
    this.isRunning = true
    this.audioBuffer = []
    this.currentMouthOpen = 0
    this.targetMouthOpen = 0
  }

  /**
   * 停止嘴型同步
   */
  stop(): void {
    this.isRunning = false
    this.catModel.setMouthOpen(0)
    this.audioBuffer = []
  }

  /**
   * 输入音频分析数据
   */
  feedAudioData(data: AudioAnalysisData): void {
    if (!this.isRunning) return

    this.audioBuffer.push(data)

    // 限制缓冲区大小
    if (this.audioBuffer.length > 100) {
      this.audioBuffer.shift()
    }
  }

  /**
   * 更新（每帧调用）
   */
  update(): void {
    if (!this.isRunning) return

    const now = performance.now()

    // 处理延迟的音频数据
    while (
      this.audioBuffer.length > 0 &&
      this.audioBuffer[0] &&
      now - this.audioBuffer[0].timestamp >= this.config.delay
    ) {
      const data = this.audioBuffer.shift()!

      // 计算嘴型开合度
      if (data.volume > this.config.volumeThreshold) {
        // 使用非线性映射使嘴型变化更自然
        const normalizedVolume = (data.volume - this.config.volumeThreshold) /
          (1 - this.config.volumeThreshold)
        this.targetMouthOpen = Math.pow(normalizedVolume, 0.7) * this.config.maxMouthOpen
      } else {
        this.targetMouthOpen = 0
      }
    }

    // 平滑过渡
    this.currentMouthOpen += (this.targetMouthOpen - this.currentMouthOpen) *
      this.config.smoothFactor

    // 应用到模型
    this.catModel.setMouthOpen(this.currentMouthOpen)

  }

  /**
   * 获取当前嘴型开合度
   */
  getMouthOpenAmount(): number {
    return this.currentMouthOpen
  }

  /**
   * 更新配置
   */
  updateConfig(config: Partial<LipSyncConfig>): void {
    this.config = { ...this.config, ...config }
  }

  /**
   * 是否正在运行
   */
  isActive(): boolean {
    return this.isRunning
  }
}
