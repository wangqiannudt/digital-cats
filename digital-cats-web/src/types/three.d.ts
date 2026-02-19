import * as THREE from 'three'

declare module 'three' {
  interface Object3D {
    // 猫咪模型的 morph targets
    morphTargetDictionary?: Record<string, number>
    morphTargetInfluences?: number[]
  }

  interface SkinnedMesh {
    morphTargetDictionary?: Record<string, number>
    morphTargetInfluences?: number[]
  }
}

// GLTF/GLB 模型扩展
export interface CatModelExtensions {
  morphTargets: {
    mouthOpen: number
    mouthSmile: number
    eyeBlink: number
    eyebrowRaise: number
    earTwitch: number
  }
}

export interface CatGLTF {
  scene: THREE.Group
  animations: THREE.AnimationClip[]
  animationMixer?: THREE.AnimationMixer
  morphTargets?: CatModelExtensions['morphTargets']
}
