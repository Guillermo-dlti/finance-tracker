/** tabIndex of a radio: the chosen one, or the first if none is chosen. */
export function radioTabIndex(checked: boolean, index: number, anyChecked: boolean): number {
  return checked || (!anyChecked && index === 0) ? 0 : -1
}
