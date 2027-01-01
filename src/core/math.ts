import type { Point, SnapPoint } from '../contracts'

export function snap(hostId: string, index: number, point: Point): SnapPoint {
  return { x: point.x, y: point.y, anchor: { hostId, index } }
}

export function polar(start: Point, end: Point) {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const length = Math.hypot(dx, dy)
  const angle = length ? (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360 : 0
  return { angle, length }
}

export function project(start: Point, angle: number, length: number): Point {
  const radians = (angle % 360) * Math.PI / 180
  return { x: start.x + length * Math.sin(radians), y: start.y - length * Math.cos(radians) }
}

export function rotatePoint(point: Point, pivot: Point, degrees: number): Point {
  if (degrees % 360 === 0) return { x: point.x, y: point.y }
  const radians = (degrees % 360) * Math.PI / 180
  const dx = point.x - pivot.x
  const dy = point.y - pivot.y
  return {
    x: pivot.x + dx * Math.cos(radians) - dy * Math.sin(radians),
    y: pivot.y + dx * Math.sin(radians) + dy * Math.cos(radians),
  }
}

