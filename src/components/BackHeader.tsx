import type { MouseEvent, ReactNode } from 'react'
import { LargeTitle } from './LargeTitle'

/** Header of a pushed screen: "‹ Parent" link, then the large title that collapses on scroll. */
export function BackHeader({
  title,
  backTo,
  backLabel,
  action,
  onBack,
}: {
  title: string
  backTo: string
  /** Name of the screen it goes back to. */
  backLabel: string
  action?: ReactNode
  /** Takes over the back link (it still points to `backTo`). */
  onBack?: (e: MouseEvent<HTMLAnchorElement>) => void
}) {
  return (
    <LargeTitle
      title={title}
      back={{ to: backTo, label: backLabel, onClick: onBack }}
      action={action}
    />
  )
}
