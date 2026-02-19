/**
 * 音频播放器 - 播放 TTS 音频并提供音量分析
 */
import type { AudioAnalysisData } from '@/types'

export interface AudioPlayerOptions {
  onVolumeChange?: (data: AudioAnalysisData) => void
  onEnded?: () => void
  onStarted?: () => void
}

export class AudioPlayer {
  private audioContext: AudioContext | null = null
  private audioElement: HTMLAudioElement | null = null
  private analyser: AnalyserNode | null = null
  private sourceNode: MediaElementAudioSourceNode | null = null
  private isPlaying: boolean = false
  private options: AudioPlayerOptions
  private volumeCheckInterval: number | null = null

  constructor(options: AudioPlayerOptions = {}) {
    this.options = options
  }

  updateOptions(options: AudioPlayerOptions): void {
    this.options = { ...this.options, ...options }
  }

  /**
   * 播放音频 URL
   */
  async play(audioUrl: string): Promise<void> {
    // 初始化音频上下文
    if (!this.audioContext) {
      this.audioContext = new AudioContext()
    }

    // 创建音频元素
    this.audioElement = new Audio(audioUrl)
    this.audioElement.crossOrigin = 'anonymous'

    // 创建分析器
    this.analyser = this.audioContext.createAnalyser()
    this.analyser.fftSize = 256

    // 连接音频源到分析器
    this.sourceNode = this.audioContext.createMediaElementSource(this.audioElement)
    this.sourceNode.connect(this.analyser)
    this.analyser.connect(this.audioContext.destination)

    // 设置事件监听
    this.audioElement.onended = () => {
      this.isPlaying = false
      this.stopVolumeMonitoring()
      this.options.onEnded?.()
    }

    this.audioElement.onplay = () => {
      this.isPlaying = true
      this.startVolumeMonitoring()
      this.options.onStarted?.()
    }

    // 播放
    await this.audioElement.play()
  }

  /**
   * 播放 Blob
   */
  async playBlob(blob: Blob): Promise<void> {
    const url = URL.createObjectURL(blob)
    try {
      await this.play(url)
    } finally {
      // 播放完成后释放 URL
      URL.revokeObjectURL(url)
    }
  }

  /**
   * 停止播放
   */
  stop(): void {
    if (this.audioElement) {
      this.audioElement.pause()
      this.audioElement.currentTime = 0
    }

    this.isPlaying = false
    this.stopVolumeMonitoring()
  }

  /**
   * 暂停播放
   */
  pause(): void {
    if (this.audioElement) {
      this.audioElement.pause()
    }

    this.isPlaying = false
    this.stopVolumeMonitoring()
  }

  /**
   * 恢复播放
   */
  resume(): void {
    if (this.audioElement && this.audioElement.paused) {
      this.audioElement.play()
    }
  }

  /**
   * 开始监听音量
   */
  private startVolumeMonitoring(): void {
    if (!this.analyser) return

    const dataArray = new Uint8Array(this.analyser.frequencyBinCount)

    const checkVolume = () => {
      if (!this.isPlaying || !this.analyser) return

      this.analyser.getByteFrequencyData(dataArray)

      // 计算平均音量
      let sum = 0
      let maxFreq = 0
      let maxIdx = 0

      for (let i = 0; i < dataArray.length; i++) {
        const sample = dataArray[i] ?? 0
        sum += sample
        if (sample > maxFreq) {
          maxFreq = sample
          maxIdx = i
        }
      }

      const average = sum / dataArray.length
      const normalizedVolume = average / 255

      // 计算主要频率
      const nyquist = (this.audioContext?.sampleRate ?? 48000) / 2
      const frequency = (maxIdx / dataArray.length) * nyquist

      // 回调
      this.options.onVolumeChange?.({
        volume: normalizedVolume,
        frequency,
        timestamp: performance.now(),
      })

      this.volumeCheckInterval = window.requestAnimationFrame(checkVolume)
    }

    checkVolume()
  }

  /**
   * 停止音量监听
   */
  private stopVolumeMonitoring(): void {
    if (this.volumeCheckInterval) {
      cancelAnimationFrame(this.volumeCheckInterval)
      this.volumeCheckInterval = null
    }
  }

  /**
   * 是否正在播放
   */
  getIsPlaying(): boolean {
    return this.isPlaying
  }

  /**
   * 获取当前播放时间
   */
  getCurrentTime(): number {
    return this.audioElement?.currentTime ?? 0
  }

  /**
   * 获取总时长
   */
  getDuration(): number {
    return this.audioElement?.duration ?? 0
  }

  /**
   * 设置音量
   */
  setVolume(volume: number): void {
    if (this.audioElement) {
      this.audioElement.volume = Math.max(0, Math.min(1, volume))
    }
  }

  /**
   * 销毁
   */
  dispose(): void {
    this.stop()

    if (this.sourceNode) {
      this.sourceNode.disconnect()
      this.sourceNode = null
    }

    if (this.audioElement) {
      this.audioElement.src = ''
      this.audioElement = null
    }

    if (this.audioContext) {
      this.audioContext.close()
      this.audioContext = null
    }

    this.analyser = null
  }
}
