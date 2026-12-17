import { describe, expect, it } from 'vitest'
import { cardOffset, cardPose, dragOffset, releaseIndex } from './cardGeometry'

describe('cardOffset', () => {
  it('counts cards from the front and follows the drag', () => {
    expect(cardOffset(2, 1, 0)).toBe(1)
    expect(cardOffset(1, 1, 125)).toBe(0.5)
    expect(cardOffset(0, 1, -250)).toBe(-2)
  })
})

describe('cardPose', () => {
  it('puts the front card flat and on top', () => {
    const pose = cardPose(0)
    expect(pose.transform).toBe('translate3d(0px, 0px, 0px) rotateY(0deg)')
    expect(pose.opacity).toBe(1)
    expect(pose.zIndex).toBe(100)
    expect(pose.shineX).toBe(0)
  })

  it('turns a neighbor away and pushes it back', () => {
    expect(cardPose(1).transform).toBe('translate3d(250px, 0px, -140px) rotateY(-24deg)')
    expect(cardPose(-1).transform).toBe('translate3d(-250px, 0px, -140px) rotateY(24deg)')
    expect(cardPose(1).opacity).toBe(1)
    expect(cardPose(1).zIndex).toBeLessThan(cardPose(0.5).zIndex)
  })

  it('fades after one card away and is gone past 1.7', () => {
    expect(cardPose(1.35).opacity).toBe(0.5)
    expect(cardPose(-1.7).opacity).toBe(0)
    expect(cardPose(3).opacity).toBe(0)
  })

  it('moves the shine against the offset, within limits', () => {
    expect(cardPose(1).shineX).toBe(-60)
    expect(cardPose(-0.5).shineX).toBe(30)
    expect(cardPose(4).shineX).toBe(-90)
  })

  it('only slides with reduced motion', () => {
    expect(cardPose(1, true).transform).toBe('translate3d(250px, 0px, 0px)')
    expect(cardPose(1.35, true).opacity).toBe(0.5)
  })
})

describe('dragOffset', () => {
  it('follows the finger between cards', () => {
    expect(dragOffset(-100, 1, 3)).toBe(-100)
    expect(dragOffset(100, 1, 3)).toBe(100)
  })

  it('resists past the first and last cards', () => {
    expect(dragOffset(100, 0, 3)).toBe(35)
    expect(dragOffset(-100, 2, 3)).toBe(-35)
    expect(dragOffset(-100, 0, 1)).toBe(-35)
  })
})

describe('releaseIndex', () => {
  it('changes card past 60 px', () => {
    expect(releaseIndex(1, -61, 0, 3)).toBe(2)
    expect(releaseIndex(1, 60, 0, 3)).toBe(0)
  })

  it('stays under 60 px when slow', () => {
    expect(releaseIndex(1, -40, -0.1, 3)).toBe(1)
    expect(releaseIndex(1, 40, 0.2, 3)).toBe(1)
  })

  it('changes card on a fast flick', () => {
    expect(releaseIndex(1, -20, -0.8, 3)).toBe(2)
    expect(releaseIndex(1, 20, 0.8, 3)).toBe(0)
  })

  it('ignores speed against the drag or on a tap', () => {
    expect(releaseIndex(1, 3, 0.9, 3)).toBe(1)
    expect(releaseIndex(1, -20, 0.9, 3)).toBe(1)
  })

  it('never leaves the ends', () => {
    expect(releaseIndex(0, 200, 0, 3)).toBe(0)
    expect(releaseIndex(2, -200, -2, 3)).toBe(2)
  })
})
