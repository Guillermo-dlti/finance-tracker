import { describe, expect, it } from 'vitest'
import { cardOffset, cardPose, dotIndexAt, nearestIndex, scrollLeftFor } from './cardGeometry'

describe('cardOffset', () => {
  it('counts cards from the one centered by the scroll', () => {
    expect(cardOffset(2, 250)).toBe(1)
    expect(cardOffset(1, 125)).toBe(0.5)
    expect(cardOffset(0, 500)).toBe(-2)
  })
})

describe('nearestIndex and scrollLeftFor', () => {
  it('finds the card closest to the center, within the ends', () => {
    expect(nearestIndex(0, 3)).toBe(0)
    expect(nearestIndex(130, 3)).toBe(1)
    expect(nearestIndex(120, 3)).toBe(0)
    expect(nearestIndex(-40, 3)).toBe(0)
    expect(nearestIndex(900, 3)).toBe(2)
  })

  it('scrolls a card into the center', () => {
    expect(scrollLeftFor(2)).toBe(500)
    expect(nearestIndex(scrollLeftFor(2), 3)).toBe(2)
  })
})

describe('cardPose', () => {
  it('puts the front card flat and on top', () => {
    const pose = cardPose(0)
    expect(pose.transform).toBe('translateX(0px) perspective(1100px) translate3d(0px, 0px, 0px) rotateY(0deg)')
    expect(pose.opacity).toBe(1)
    expect(pose.zIndex).toBe(100)
    expect(pose.shineX).toBe(0)
  })

  it('turns a neighbor away and pushes it back, seen from the center', () => {
    expect(cardPose(1).transform).toBe(
      'translateX(-250px) perspective(1100px) translate3d(250px, 0px, -140px) rotateY(-24deg)',
    )
    expect(cardPose(-1).transform).toBe(
      'translateX(250px) perspective(1100px) translate3d(-250px, 0px, -140px) rotateY(24deg)',
    )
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

  it('stays flat with reduced motion', () => {
    expect(cardPose(1, true).transform).toBe('none')
    expect(cardPose(1.35, true).opacity).toBe(0.5)
  })
})

describe('dotIndexAt', () => {
  // Three dots over x = 100..178 (26 px each).
  const at = (x: number) => dotIndexAt(x, 100, 78, 3)

  it('maps the finger to the dot under it', () => {
    expect(at(100)).toBe(0)
    expect(at(125)).toBe(0)
    expect(at(126)).toBe(1)
    expect(at(151)).toBe(1)
    expect(at(152)).toBe(2)
    expect(at(177)).toBe(2)
  })

  it('clamps to the ends when the finger leaves the dots', () => {
    expect(at(-50)).toBe(0)
    expect(at(178)).toBe(2)
    expect(at(900)).toBe(2)
  })

  it('handles a single dot or no width', () => {
    expect(dotIndexAt(50, 0, 26, 1)).toBe(0)
    expect(dotIndexAt(50, 0, 0, 3)).toBe(0)
    expect(dotIndexAt(50, 0, 26, 0)).toBe(0)
  })
})
