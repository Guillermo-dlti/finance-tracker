import type { ReactNode } from 'react'
import { LargeTitle } from './LargeTitle'

/** Header of a pushed screen: "‹ Parent" link, then the large title that collapses on scroll. */
export function BackHeader({
  title,
  backTo,
  backLabel,
  action,
}: {
  title: string
  backTo: string
  /** Name of the screen it goes back to. */
  backLabel: string
  action?: ReactNode
}) {
  return <LargeTitle title={title} back={{ to: backTo, label: backLabel }} action={action} />
}
