/**
 * 模型加载器 - GLB/GLTF 模型加载封装
 */
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import type { CatGLTF } from '@/types/three'

export interface LoadProgress {
  loaded: number
  total: number
  percentage: number
}

export type ProgressCallback = (progress: LoadProgress) => void

export class ModelLoader {
  private gltfLoader: GLTFLoader
  private loadingManager: THREE.LoadingManager

  constructor() {
    this.loadingManager = new THREE.LoadingManager()

    // 初始化 GLTF 加载器
    this.gltfLoader = new GLTFLoader(this.loadingManager)

    // 配置 DRACO 解码器（用于压缩模型）
    const dracoLoader = new DRACOLoader()
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/')
    this.gltfLoader.setDRACOLoader(dracoLoader)
  }

  /**
   * 加载 GLB/GLTF 模型
   */
  async loadGLTF(
    url: string,
    onProgress?: ProgressCallback
  ): Promise<CatGLTF> {
    return new Promise((resolve, reject) => {
      this.gltfLoader.load(
        url,
        (gltf) => {
          const result: CatGLTF = {
            scene: gltf.scene,
            animations: gltf.animations,
          }

          // 提取 morph targets
          this.extractMorphTargets(result, gltf.scene)

          resolve(result)
        },
        (progressEvent) => {
          if (onProgress && progressEvent.total > 0) {
            const progress: LoadProgress = {
              loaded: progressEvent.loaded,
              total: progressEvent.total,
              percentage: (progressEvent.loaded / progressEvent.total) * 100,
            }
            onProgress(progress)
          }
        },
        (error) => {
          reject(new Error(`模型加载失败: ${error}`))
        }
      )
    })
  }

  /**
   * 提取 morph targets
   */
  private extractMorphTargets(result: CatGLTF, object: THREE.Object3D): void {
    object.traverse((child) => {
      if (child instanceof THREE.SkinnedMesh || child instanceof THREE.Mesh) {
        const mesh = child as THREE.SkinnedMesh | THREE.Mesh

        if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
          // 找到包含面部表情的 mesh
          const dict = mesh.morphTargetDictionary
          const morphNames = Object.keys(dict)

          // 查找嘴部相关的 morph targets
          const mouthOpenKey = morphNames.find(name =>
            /mouth|open|jaw/i.test(name)
          )
          const smileKey = morphNames.find(name =>
            /smile|happy|grin/i.test(name)
          )
          const blinkKey = morphNames.find(name =>
            /blink|eye|close/i.test(name)
          )
          const browKey = morphNames.find(name =>
            /brow|eyebrow|raise/i.test(name)
          )
          const earKey = morphNames.find(name =>
            /ear|twitch/i.test(name)
          )

          if (mouthOpenKey || smileKey) {
            result.morphTargets = {
              mouthOpen: mouthOpenKey ? (dict[mouthOpenKey] ?? -1) : -1,
              mouthSmile: smileKey ? (dict[smileKey] ?? -1) : -1,
              eyeBlink: blinkKey ? (dict[blinkKey] ?? -1) : -1,
              eyebrowRaise: browKey ? (dict[browKey] ?? -1) : -1,
              earTwitch: earKey ? (dict[earKey] ?? -1) : -1,
            }
          }
        }
      }
    })
  }

  /**
   * 加载纹理
   */
  async loadTexture(url: string): Promise<THREE.Texture> {
    const textureLoader = new THREE.TextureLoader()
    return new Promise((resolve, reject) => {
      textureLoader.load(
        url,
        (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace
          resolve(texture)
        },
        undefined,
        reject
      )
    })
  }

  /**
   * 设置模型阴影
   */
  setupModelShadows(model: THREE.Object3D): void {
    model.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true
        child.receiveShadow = true

        // 优化材质
        if (child.material instanceof THREE.MeshStandardMaterial) {
          child.material.envMapIntensity = 0.8
        }
      }
    })
  }

  /**
   * 获取加载管理器
   */
  getLoadingManager(): THREE.LoadingManager {
    return this.loadingManager
  }
}

// 单例实例
export const modelLoader = new ModelLoader()
