import type { ReactNode } from 'react'

export type CartonOwner = 'mine' | 'others'

/** Cartons from the bottom of the pallet up. */
export type CartonGroup = { count: number; owner: CartonOwner }

type Point = [x: number, y: number, z: number]

/** Cartons along the two sides of one layer, seen from above one corner. */
export type PalletBase = { columns: number; rows: number }

const defaultBase: PalletBase = { columns: 5, rows: 4 }
const halfWidth = 44
const halfHeight = 22
const layerHeight = 40

const faces: Record<CartonOwner | 'brand', { top: string; left: string; right: string }> = {
  mine: { top: '#ffd894', left: '#ffc15e', right: '#e39e34' },
  others: { top: '#a9dacb', left: '#7dbba9', right: '#5a9c8b' },
  brand: { top: '#2f8577', left: '#15665c', right: '#0c4f48' },
}

const wood = { top: '#cfa36b', left: '#ad7f48', right: '#8a6234' }

function at([x, y, z]: Point) {
  return `${((x - y) * halfWidth).toFixed(1)} ${((x + y) * halfHeight - z * layerHeight).toFixed(1)}`
}

function shape(points: Point[]) {
  return `M${points.map(at).join('L')}Z`
}

function line(points: Point[]) {
  return `M${points.map(at).join('L')}`
}

function cartonPaths(groups: CartonGroup[], { columns, rows }: PalletBase) {
  const perLayer = columns * rows
  const owners = groups.flatMap((group) => Array<CartonOwner>(group.count).fill(group.owner))
  const paths = {
    mine: { top: '', left: '', right: '' },
    others: { top: '', left: '', right: '' },
    tape: '',
  }

  owners.forEach((owner, index) => {
    const z = Math.floor(index / perLayer)
    const y = Math.floor((index % perLayer) / columns)
    const x = index % columns
    const face = paths[owner]
    // Only faces with no carton in front of them are drawn.
    if (index + perLayer >= owners.length) {
      face.top += shape([[x, y, z + 1], [x + 1, y, z + 1], [x + 1, y + 1, z + 1], [x, y + 1, z + 1]])
      paths.tape += line([[x + 0.03, y + 0.5, z + 1], [x + 0.97, y + 0.5, z + 1]])
    }
    if (y === rows - 1 || index + columns >= owners.length) {
      face.left += shape([[x, y + 1, z], [x + 1, y + 1, z], [x + 1, y + 1, z + 1], [x, y + 1, z + 1]])
    }
    if (x === columns - 1 || index + 1 >= owners.length) {
      face.right += shape([[x + 1, y, z], [x + 1, y + 1, z], [x + 1, y + 1, z + 1], [x + 1, y, z + 1]])
    }
  })

  return paths
}

function woodPaths({ columns, rows }: PalletBase) {
  const left = (from: number, to: number, low: number, high: number) =>
    shape([[from, rows, low], [to, rows, low], [to, rows, high], [from, rows, high]])
  const right = (from: number, to: number, low: number, high: number) =>
    shape([[columns, from, low], [columns, to, low], [columns, to, high], [columns, from, high]])

  return {
    top: shape([[0, 0, 0], [columns, 0, 0], [columns, rows, 0], [0, rows, 0]]),
    left: left(0, columns, -0.2, 0) + feet(columns).map(([from, to]) => left(from, to, -0.65, -0.2)).join(''),
    right: right(0, rows, -0.2, 0) + feet(rows).map(([from, to]) => right(from, to, -0.65, -0.2)).join(''),
  }
}

/** Where the three feet along a side start and end; narrower on a small pallet. */
function feet(side: number): Array<[number, number]> {
  const width = Math.min(0.7, side / 5)
  return [0, (side - width) / 2, side - width].map((from) => [from, from + width])
}

/** The dashed outline of the space still to fill, with a line at each level. */
function outlinePath(levels: number[], { columns, rows }: PalletBase) {
  const top = Math.max(...levels)
  const corners: Array<[number, number]> = [[0, rows], [columns, rows], [columns, 0]]
  return [
    ...levels.map((level) => line(corners.map(([x, y]): Point => [x, y, level]))),
    line([[0, rows, top], [0, 0, top], [columns, 0, top]]),
    ...corners.map(([x, y]) => line([[x, y, 0], [x, y, top]])),
  ].join('')
}

/** Just large enough for the outline and the pallet under it. */
function fittedViewBox(top: number, { columns, rows }: PalletBase) {
  const x = -rows * halfWidth - 14
  const y = -top * layerHeight - 10
  const width = (columns + rows) * halfWidth + 28
  const height = (columns + rows) * halfHeight + top * layerHeight + 52
  return `${x} ${y} ${width} ${height}`
}

type PalletProps = {
  groups: CartonGroup[]
  base?: PalletBase
  /** Heights, in layers, marked on the dashed outline. */
  levels?: number[]
  /** Defaults to a box that fits the drawing. */
  viewBox?: string
  outline: string
  /** The line between cartons, normally the colour behind the drawing. */
  gap: string
  /** Draw every carton in the brand green, for the amber panel. */
  brand?: boolean
  tape?: boolean
  label?: string
  className?: string
  children?: ReactNode
}

export function Pallet({
  groups,
  base = defaultBase,
  levels = [5],
  viewBox,
  outline,
  gap,
  brand = false,
  tape = false,
  label,
  className,
  children,
}: PalletProps) {
  const cartons = cartonPaths(groups, base)
  const wooden = woodPaths(base)
  const owners: CartonOwner[] = ['others', 'mine']

  return (
    <svg
      viewBox={viewBox ?? fittedViewBox(Math.max(...levels), base)}
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path d={outlinePath(levels, base)} fill="none" stroke={outline} strokeWidth="1.75" strokeDasharray="6 7" />
      <path d={wooden.right} fill={wood.right} />
      <path d={wooden.left} fill={wood.left} />
      <path d={wooden.top} fill={wood.top} />
      <g stroke={gap} strokeWidth="1.6" strokeLinejoin="round">
        {owners.map((owner) => {
          const colors = faces[brand ? 'brand' : owner]
          return (
            <g key={owner}>
              <path d={cartons[owner].top} fill={colors.top} />
              <path d={cartons[owner].left} fill={colors.left} />
              <path d={cartons[owner].right} fill={colors.right} />
            </g>
          )
        })}
      </g>
      {tape && <path d={cartons.tape} fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="4" />}
      {children}
    </svg>
  )
}
