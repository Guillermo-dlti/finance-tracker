/**
 * Gray placeholders in the shape of what is loading, with a soft shine
 * passing over them. Hidden from screen readers: QueryState announces
 * "Cargando…" instead.
 */
export type SkeletonShape = 'rows' | 'hero' | 'chart' | 'days' | 'card' | 'ring'

export function Skeleton({ shape = 'rows', rows = 3 }: { shape?: SkeletonShape; rows?: number }) {
  return (
    <div className={`skeleton skeleton--${shape}`} aria-hidden="true">
      {shape === 'hero' && <HeroBones />}
      {shape === 'rows' && <RowBones count={rows} />}
      {shape === 'chart' && <ChartBones />}
      {shape === 'card' && <span className="bone bone--card" />}
      {shape === 'ring' && (
        <>
          <span className="bone bone--caption" />
          <span className="bone bone--ring" />
          <span className="bone bone--tiles" />
        </>
      )}
      {shape === 'days' && (
        <>
          <span className="bone bone--caption" />
          <RowBones count={2} />
          <span className="bone bone--caption" />
          <RowBones count={3} />
        </>
      )}
    </div>
  )
}

function HeroBones() {
  return (
    <>
      <span className="bone bone--label" />
      <span className="bone bone--figure" />
      <span className="bone bone--label bone--short" />
      <span className="bone bone--bar" />
    </>
  )
}

/** Varied widths so it reads as text, not as a grid of blocks. */
const TITLE_WIDTHS = ['58%', '44%', '66%', '50%', '38%']

function RowBones({ count }: { count: number }) {
  return (
    <div className="group skeleton__group">
      {Array.from({ length: count }, (_, i) => (
        <div className="skeleton__row" key={i}>
          <span className="skeleton__text">
            <span className="bone" style={{ width: TITLE_WIDTHS[i % TITLE_WIDTHS.length] }} />
            <span className="bone bone--small" style={{ width: '34%' }} />
          </span>
          <span className="bone bone--value" />
        </div>
      ))}
    </div>
  )
}

function ChartBones() {
  return (
    <div className="group group--padded skeleton__group">
      {['82%', '60%', '41%', '27%'].map((width) => (
        <div className="skeleton__chart-row" key={width}>
          <span className="bone bone--small" style={{ width: '30%' }} />
          <span className="bone bone--bar" style={{ width }} />
        </div>
      ))}
    </div>
  )
}
