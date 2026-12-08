import type { RendererInstance, SvgElementInstance } from '@ts/viz/core/renderers/renderer';
import type { BBox } from '@ts/viz/core/types';
import { getCosAndSin, normalizeAngle } from '@ts/viz/core/utils';

export const FOCUS_RING_WIDTH = 2;
export const FOCUS_RING_GAP = 2;
const FOCUS_RING_OUTER_GAP = 1;
const FOCUS_RING_HALO_WIDTH = FOCUS_RING_GAP + FOCUS_RING_WIDTH + FOCUS_RING_OUTER_GAP;
const FOCUS_RING_CENTER_OFFSET = FOCUS_RING_GAP + FOCUS_RING_WIDTH / 2;
const FOCUS_RING_HALO_CENTER_OFFSET = FOCUS_RING_HALO_WIDTH / 2;
const FOCUS_RING_LINE_OUTER_OFFSET = FOCUS_RING_CENTER_OFFSET + FOCUS_RING_WIDTH / 2;
const FULL_CIRCLE = 360;

export interface FocusRingColors {
  ring: string;
  halo: string;
}

export interface FocusRingArc {
  x: number;
  y: number;
  innerRadius: number;
  outerRadius: number;
  startAngle: number;
  endAngle: number;
}

export interface FocusRingBounds {
  width: number;
  height: number;
}

interface CanvasEdge {
  angle: number;
  room: number;
}

interface FocusRingStroke {
  color: string;
  width: number;
  offset: number;
}

function getStrokes(colors: FocusRingColors): FocusRingStroke[] {
  return [
    { color: colors.halo, width: FOCUS_RING_HALO_WIDTH, offset: FOCUS_RING_HALO_CENTER_OFFSET },
    { color: colors.ring, width: FOCUS_RING_WIDTH, offset: FOCUS_RING_CENTER_OFFSET },
  ];
}

function getStrokeAttributes(stroke: FocusRingStroke): Record<string, string | number> {
  return { fill: 'none', stroke: stroke.color, 'stroke-width': stroke.width };
}

export function drawRectFocusRing(
  renderer: RendererInstance,
  group: SvgElementInstance,
  box: BBox,
  colors: FocusRingColors,
  cornerRadius = 0,
): void {
  getStrokes(colors).forEach((stroke) => {
    const outerOffset = stroke.offset + stroke.width / 2;
    renderer.rect(
      box.x - outerOffset,
      box.y - outerOffset,
      box.width + outerOffset * 2,
      box.height + outerOffset * 2,
    ).attr({
      ...getStrokeAttributes(stroke),
      rx: cornerRadius + stroke.offset,
      ry: cornerRadius + stroke.offset,
    }).append(group);
  });
}

export function drawCircleFocusRing(
  renderer: RendererInstance,
  group: SvgElementInstance,
  x: number,
  y: number,
  radius: number,
  colors: FocusRingColors,
): void {
  getStrokes(colors).forEach((stroke) => {
    renderer.circle(x, y, radius + stroke.offset)
      .attr(getStrokeAttributes(stroke))
      .append(group);
  });
}

function isAngleInArc(angle: number, arc: FocusRingArc): boolean {
  const span = normalizeAngle(arc.endAngle - arc.startAngle) || FULL_CIRCLE;
  return normalizeAngle(angle - arc.startAngle) <= span;
}

function getArcReach(arc: FocusRingArc, radius: number, angle: number): number {
  if (isAngleInArc(angle, arc)) {
    return radius;
  }
  return Math.max(
    radius * getCosAndSin(arc.startAngle - angle).cos,
    radius * getCosAndSin(arc.endAngle - angle).cos,
    0,
  );
}

function getCanvasEdges(arc: FocusRingArc, bounds: FocusRingBounds): CanvasEdge[] {
  return [
    { angle: 0, room: bounds.width - arc.x },
    { angle: 90, room: arc.y },
    { angle: 180, room: arc.x },
    { angle: 270, room: bounds.height - arc.y },
  ];
}

function getArcInwardShift(arc: FocusRingArc, bounds: FocusRingBounds): number {
  const lineReach = arc.outerRadius + FOCUS_RING_LINE_OUTER_OFFSET;
  const overflows = getCanvasEdges(arc, bounds)
    .map(({ angle, room }) => getArcReach(arc, lineReach, angle) - room);
  return Math.max(0, ...overflows);
}

export function drawArcFocusRing(
  renderer: RendererInstance,
  group: SvgElementInstance,
  arc: FocusRingArc,
  colors: FocusRingColors,
  bounds: FocusRingBounds,
): void {
  const inwardShift = getArcInwardShift(arc, bounds);
  getStrokes(colors).forEach((stroke) => {
    const innerRadius = arc.innerRadius > 0 ? Math.max(arc.innerRadius - stroke.offset, 0) : 0;
    renderer.arc(
      arc.x,
      arc.y,
      innerRadius,
      arc.outerRadius + stroke.offset - inwardShift,
      arc.startAngle,
      arc.endAngle,
    ).attr({ ...getStrokeAttributes(stroke), 'stroke-linejoin': 'round' }).append(group);
  });
}
