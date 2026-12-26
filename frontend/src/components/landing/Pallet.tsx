import type { ReactNode } from 'react'

export type CartonOwner = 'mine' | 'others'

/** Cartons from the bottom of the pallet up. */
export type CartonGroup = { count: number; owner: CartonOwner }

type Point = [x: number, y: number, z: number]

// A pallet layer is 5 × 4 cartons, seen from above one corner.
const columns = 5
const rows = 4
const perLayer = columns * rows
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

function cartonPaths(groups: CartonGroup[]) {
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

function woodPaths() {
  const left = (from: number, to: number, low: number, high: number) =>
    shape([[from, rows, low], [to, rows, low], [to, rows, high], [from, rows, high]])
  const right = (from: number, to: number, low: number, high: number) =>
    shape([[columns, from, low], [columns, to, low], [columns, to, high], [columns, from, high]])

  return {
    top: shape([[0, 0, 0], [columns, 0, 0], [columns, rows, 0], [0, rows, 0]]),
    left: left(0, 5, -0.2, 0) + left(0, 0.7, -0.65, -0.2) + left(2.15, 2.85, -0.65, -0.2) + left(4.3, 5, -0.65, -0.2),
    right: right(0, 4, -0.2, 0) + right(0, 0.7, -0.65, -0.2) + right(1.65, 2.35, -0.65, -0.2) + right(3.3, 4, -0.65, -0.2),
  }
}

/** The dashed outline of the space still to fill, with a line at each level. */
function outlinePath(levels: number[]) {
  const top = Math.max(...levels)
  const corners: Array<[number, number]> = [[0, rows], [columns, rows], [columns, 0]]
  return [
    ...levels.map((level) => line(corners.map(([x, y]): Point => [x, y, level]))),
    line([[0, rows, top], [0, 0, top], [columns, 0, top]]),
    ...corners.map(([x, y]) => line([[x, y, 0], [x, y, top]])),
  ].join('')
}

const woodShape = woodPaths()

type PalletProps = {
  groups: CartonGroup[]
  /** Heights, in layers, marked on the dashed outline. */
  levels?: number[]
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
  levels = [5],
  viewBox = '-190 -210 424 450',
  outline,
  gap,
  brand = false,
  tape = false,
  label,
  className,
  children,
}: PalletProps) {
  const cartons = cartonPaths(groups)
  const owners: CartonOwner[] = ['others', 'mine']

  return (
    <svg
      viewBox={viewBox}
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path d={outlinePath(levels)} fill="none" stroke={outline} strokeWidth="1.75" strokeDasharray="6 7" />
      <path d={woodShape.right} fill={wood.right} />
      <path d={woodShape.left} fill={wood.left} />
      <path d={woodShape.top} fill={wood.top} />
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
