import { describe, expect, it } from 'vitest'
import { LipSyncDriver } from './LipSyncDriver'

describe('LipSyncDriver', () => {
  it('maps volume to mouth open when active', () => {
    let mouthOpen = 0
    const fakeModel = {
      setMouthOpen: (value: number) => {
        mouthOpen = value
      },
    }

    const driver = new LipSyncDriver(fakeModel as never, {
      volumeThreshold: 0.1,
      maxMouthOpen: 1,
      smoothFactor: 1,
      delay: 0,
    })

    driver.start()
    driver.feedAudioData({
      volume: 0.8,
      frequency: 0,
      timestamp: performance.now(),
    })
    driver.update()

    expect(mouthOpen).toBeGreaterThan(0.5)
  })
})
