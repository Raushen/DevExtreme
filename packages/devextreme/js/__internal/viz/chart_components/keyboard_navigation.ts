import messageLocalization from '@ts/core/localization/message';
import { renderer as $ } from '@ts/core/renderer';
import { adjust } from '@ts/core/utils/math';
import { HIDDEN_FOR_EXPORT } from '@ts/core/utils/svg';
import { isDefined, isFunction } from '@ts/core/utils/type';
import type { EngineEvent } from '@ts/events/core/events_engine';
import eventsEngine from '@ts/events/core/events_engine';
import { addNamespace, isCommandKeyPressed, normalizeKeyName } from '@ts/events/utils/index';
import type { ThemeValue } from '@ts/viz/core/base_theme_manager';
import type { FocusRingArc, FocusRingColors } from '@ts/viz/core/focus_ring';
import { drawArcFocusRing, drawCircleFocusRing, drawRectFocusRing } from '@ts/viz/core/focus_ring';
import type { RendererInstance, SvgElementInstance } from '@ts/viz/core/renderers/renderer';

const EVENT_NAMESPACE = 'dxChartKeyboardNavigation';
const KEYDOWN_EVENT = addNamespace('keydown', EVENT_NAMESPACE);
const FOCUSIN_EVENT = addNamespace('focusin', EVENT_NAMESPACE);
const FOCUSOUT_EVENT = addNamespace('focusout', EVENT_NAMESPACE);

const LIVE_REGION_CLASS = 'dx-chart-live-region';
const REPEATED_ANNOUNCEMENT_SUFFIX = '\u00A0';
const FOCUS_RING_CLASS = 'dxc-focus-ring';
const MARKERLESS_POINT_DOT_RADIUS = 3;
const ARC_GRAPHIC_TYPE = 'arc';

const PIE_TRACKER_TYPE = 'PieTracker';
const POLAR_WIDGET_TYPE = 'polar';
const ANTICLOCKWISE_DIRECTION = 'anticlockwise';
const STACKED_TYPE_PREFIX = 'stacked';
const FULL_STACKED_TYPE_PREFIX = 'fullstacked';

const ELEMENT_ATTRIBUTES = ['tabindex', 'role', 'aria-roledescription', 'aria-label', 'aria-description'];
const LEGEND_ATTRIBUTES = ['role', 'aria-label', 'aria-description'];
const LEGEND_ITEM_ATTRIBUTES = ['tabindex', 'role', 'aria-label', 'aria-description'];

const VISUALLY_HIDDEN_STYLE = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  margin: '-1px',
  padding: '0',
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
  border: '0',
};

const SERIES_TYPE_MESSAGE_KEYS: Record<string, string> = {
  area: 'vizChart-seriesTypeArea',
  stackedarea: 'vizChart-seriesTypeArea',
  fullstackedarea: 'vizChart-seriesTypeArea',
  splinearea: 'vizChart-seriesTypeArea',
  stackedsplinearea: 'vizChart-seriesTypeArea',
  fullstackedsplinearea: 'vizChart-seriesTypeArea',
  steparea: 'vizChart-seriesTypeArea',
  bar: 'vizChart-seriesTypeBar',
  stackedbar: 'vizChart-seriesTypeBar',
  fullstackedbar: 'vizChart-seriesTypeBar',
  bubble: 'vizChart-seriesTypeBubble',
  candlestick: 'vizChart-seriesTypeCandlestick',
  doughnut: 'vizChart-seriesTypeDoughnut',
  donut: 'vizChart-seriesTypeDoughnut',
  line: 'vizChart-seriesTypeLine',
  stackedline: 'vizChart-seriesTypeLine',
  fullstackedline: 'vizChart-seriesTypeLine',
  spline: 'vizChart-seriesTypeLine',
  stackedspline: 'vizChart-seriesTypeLine',
  fullstackedspline: 'vizChart-seriesTypeLine',
  stepline: 'vizChart-seriesTypeLine',
  pie: 'vizChart-seriesTypePie',
  rangearea: 'vizChart-seriesTypeRangeArea',
  rangebar: 'vizChart-seriesTypeRangeBar',
  scatter: 'vizChart-seriesTypeScatter',
  stock: 'vizChart-seriesTypeStock',
};

type PlotDirection = 'previousPoint' | 'nextPoint' | 'previousSeries' | 'nextSeries' | 'firstPoint' | 'lastPoint';

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PointFormatObject {
  argumentText?: string;
  valueText?: string;
  percentText?: string;
  total?: number;
  sizeText?: string;
  openValueText?: string;
  highValueText?: string;
  lowValueText?: string;
  closeValueText?: string;
  rangeValue1Text?: string;
  rangeValue2Text?: string;
}

interface PointAnchor {
  x: number;
  y: number;
}

interface PointPosition {
  primary: number;
  secondary: number;
}

interface NavigableSeries {
  name?: string;
  type?: string;
  isVisible: () => boolean;
  getOptions: () => { widgetType?: string };
  getVisiblePoints: () => NavigablePoint[];
  getPointsByKeys: (argument: unknown, argumentIndex?: number) => NavigablePoint[];
}

interface PointGraphic {
  element: Element;
  type?: string;
  attr: (name: string) => unknown;
}

interface NavigablePoint {
  argument: unknown;
  initialValue: unknown;
  series: NavigableSeries;
  graphic?: PointGraphic | null;
  hasValue: () => boolean;
  isVisible: () => boolean | undefined;
  isSelected: () => boolean;
  getMarkerVisibility: () => boolean | undefined;
  getTooltipParams: () => PointAnchor;
  getColor: () => string;
  _getFormatObject: (tooltip: unknown) => PointFormatObject;
}

interface LegendItemView {
  group: { element: Element };
  label: { attr: (name: 'text') => string | undefined };
  tracker: { id?: number; argument?: unknown; argumentIndex?: number };
}

function isDefinedText(value: unknown): value is string {
  return typeof value === 'string' && value !== '';
}

function toKeyboardEvent(event: EngineEvent): KeyboardEvent {
  return (event.originalEvent ?? event) as unknown as KeyboardEvent;
}

function getTitleText(title: unknown): string {
  if (typeof title === 'string') {
    return title;
  }
  return (title as { text?: string } | undefined)?.text ?? '';
}

function removeAttributes(element: Element, names: string[]): void {
  names.forEach((name) => element.removeAttribute(name));
}

function getStrokeHalfWidth(graphic: PointGraphic): number {
  const stroke = graphic.attr('stroke');
  if (!isDefined(stroke) || stroke === 'none') {
    return 0;
  }
  return (Number(graphic.attr('stroke-width')) || 0) / 2;
}

function getArcOutline(graphic: PointGraphic): FocusRingArc {
  const strokeHalfWidth = getStrokeHalfWidth(graphic);
  const innerRadius = Number(graphic.attr('innerRadius'));
  return {
    x: Number(graphic.attr('x')),
    y: Number(graphic.attr('y')),
    innerRadius: innerRadius > 0 ? innerRadius - strokeHalfWidth : 0,
    outerRadius: Number(graphic.attr('outerRadius')) + strokeHalfWidth,
    startAngle: Number(graphic.attr('startAngle')),
    endAngle: Number(graphic.attr('endAngle')),
  };
}

export class ChartKeyboardNavigation {
  private readonly chart: ThemeValue;

  private readonly element: HTMLElement;

  private readonly isPie: boolean;

  private isAttached = false;

  private liveRegion: HTMLElement | null = null;

  private focusRing: SvgElementInstance | null = null;

  private legendElement: Element | null = null;

  private focusedPoint: NavigablePoint | null = null;

  private isPointIndicatorShown = false;

  private focusedSeriesIndex = 0;

  private focusedArgument: unknown = undefined;

  private legendItemIndex = 0;

  private lastAnnouncement = '';

  constructor(chart: ThemeValue) {
    this.chart = chart;
    this.isPie = chart._trackerType === PIE_TRACKER_TYPE;
    this.element = chart._$element.get(0);
  }

  refresh(): void {
    if (!this.isEnabled()) {
      this.detach();
      return;
    }
    this.attach();
    this.updateLabel();
    this.prepareLegend();

    const { activeElement } = document;
    if (activeElement === this.element && this.focusedPoint && this.isPointIndicatorShown) {
      const point = this.restoreFocusedPoint();
      if (point) {
        this.focusPoint(point, false);
      } else {
        this.hidePointIndicator();
      }
    } else if (this.findLegendItemIndex(activeElement) >= 0 && activeElement?.matches(':focus-visible')) {
      this.showLegendItemFocus(this.findLegendItemIndex(activeElement));
    }
  }

  dispose(): void {
    this.isPointIndicatorShown = false;
    this.detach();
  }

  private isEnabled(): boolean {
    return this.chart.option('keyboardNavigation.enabled') !== false
      && !this.chart.option('disabled');
  }

  private attach(): void {
    if (this.isAttached) {
      return;
    }
    this.isAttached = true;
    this.liveRegion = this.createLiveRegion();

    $(this.element).attr({
      tabindex: 0,
      role: 'application',
      'aria-roledescription': messageLocalization.format('vizChart-roleDescription'),
      'aria-description': messageLocalization.format('vizChart-instructions'),
    });

    eventsEngine.on(this.element, KEYDOWN_EVENT, (event: EngineEvent) => this.handleKeyDown(event));
    eventsEngine.on(this.element, FOCUSIN_EVENT, (event: EngineEvent) => this.handleFocusIn(event));
    eventsEngine.on(
      this.element,
      FOCUSOUT_EVENT,
      (event: EngineEvent) => this.handleFocusOut(event),
    );
  }

  private detach(): void {
    if (!this.isAttached) {
      return;
    }
    if (this.isPointIndicatorShown) {
      this.hidePointIndicator();
    }
    this.isAttached = false;
    eventsEngine.off(this.element, `.${EVENT_NAMESPACE}`);
    this.removeFocusRing();
    this.liveRegion?.remove();
    this.liveRegion = null;
    removeAttributes(this.element, ELEMENT_ATTRIBUTES);
    this.releaseLegend();
    this.focusedPoint = null;
    this.focusedArgument = undefined;
    this.focusedSeriesIndex = 0;
    this.legendItemIndex = 0;
    this.lastAnnouncement = '';
  }

  private createLiveRegion(): HTMLElement {
    const liveRegion = $('<div>')
      .addClass(LIVE_REGION_CLASS)
      .attr({ 'aria-live': 'polite', 'aria-atomic': 'true' })
      .css(VISUALLY_HIDDEN_STYLE)
      .appendTo(this.element);
    return liveRegion.get(0);
  }

  private announce(text: string): void {
    if (!this.liveRegion) {
      return;
    }
    const message = text === this.lastAnnouncement ? `${text}${REPEATED_ANNOUNCEMENT_SUFFIX}` : text;
    this.lastAnnouncement = message;
    this.liveRegion.textContent = message;
  }

  private updateLabel(): void {
    $(this.element).attr({ 'aria-label': this.getLabel(document.activeElement === this.element) });
  }

  private getLabel(isFocused: boolean): string {
    const description = this.chart.option('accessibility.description');
    if (isDefinedText(description)) {
      return description;
    }
    return isFocused ? this.describeChart() : this.getTitle();
  }

  private getTitle(): string {
    const title = getTitleText(this.chart.option('title'));
    return isDefinedText(title) ? title : messageLocalization.format('vizChart-defaultLabel');
  }

  private getAllSeries(): NavigableSeries[] {
    return (this.chart.series ?? []) as NavigableSeries[];
  }

  private getNavigableSeries(): NavigableSeries[] {
    return this.getAllSeries().filter(
      (series) => series.isVisible() && this.getNavigablePoints(series).length > 0,
    );
  }

  private getNavigablePoints(series: NavigableSeries): NavigablePoint[] {
    const points = series.getVisiblePoints().filter(
      (point) => point.hasValue() && point.isVisible() !== false,
    );
    if (this.isPie) {
      return points;
    }
    return points
      .map((point) => ({ point, position: this.getPointPosition(point) }))
      .sort((first, second) => first.position.primary - second.position.primary
        || first.position.secondary - second.position.secondary)
      .map(({ point }) => point);
  }

  private getPointPosition(point: NavigablePoint): PointPosition {
    if (point.series.getOptions().widgetType === POLAR_WIDGET_TYPE) {
      const angle = this.chart.getArgumentAxis().getTranslator().translate(point.argument);
      return { primary: angle, secondary: 0 };
    }
    const anchor = point.getTooltipParams();
    return this.chart._isRotated()
      ? { primary: anchor.y, secondary: anchor.x }
      : { primary: anchor.x, secondary: -anchor.y };
  }

  private restoreFocusedPoint(): NavigablePoint | null {
    const seriesList = this.getNavigableSeries();
    const series = seriesList[Math.min(this.focusedSeriesIndex, seriesList.length - 1)];
    if (!series) {
      return null;
    }
    const points = this.getNavigablePoints(series);
    if (this.focusedPoint && points.includes(this.focusedPoint)) {
      return this.focusedPoint;
    }
    return points.find((point) => this.isSameArgument(point.argument, this.focusedArgument))
      ?? points[0];
  }

  private isSameArgument(first: unknown, second: unknown): boolean {
    return first !== undefined && second !== undefined
      && (first as object).valueOf() === (second as object).valueOf();
  }

  private getPlotDirection(keyName: string): PlotDirection | null {
    const isRotated = !this.isPie && !!this.chart._isRotated();
    const isAnticlockwise = this.isPie
      && this.chart.option('segmentsDirection') === ANTICLOCKWISE_DIRECTION;
    switch (keyName) {
      case 'rightArrow':
        if (isRotated) {
          return 'nextSeries';
        }
        return isAnticlockwise ? 'previousPoint' : 'nextPoint';
      case 'leftArrow':
        if (isRotated) {
          return 'previousSeries';
        }
        return isAnticlockwise ? 'nextPoint' : 'previousPoint';
      case 'downArrow':
        return isRotated ? 'nextPoint' : 'nextSeries';
      case 'upArrow':
        return isRotated ? 'previousPoint' : 'previousSeries';
      case 'home':
        return 'firstPoint';
      case 'end':
        return 'lastPoint';
      default:
        return null;
    }
  }

  private handleKeyDown(event: EngineEvent): void {
    const keyboardEvent = toKeyboardEvent(event);
    const legendItemIndex = this.findLegendItemIndex(event.target);
    if (legendItemIndex >= 0) {
      this.handleLegendKeyDown(event, keyboardEvent, legendItemIndex);
      return;
    }
    if (event.target !== this.element) {
      return;
    }

    const keyName = normalizeKeyName(keyboardEvent);
    const direction = this.getPlotDirection(keyName);
    if (direction) {
      event.preventDefault();
      this.movePointFocus(direction);
      return;
    }

    switch (keyName) {
      case 'enter':
      case 'space':
        if (this.focusedPoint && this.isPointIndicatorShown) {
          event.preventDefault();
          this.activatePoint(event, keyboardEvent);
        }
        break;
      case 'escape':
        if (this.isPointIndicatorShown) {
          event.preventDefault();
          this.hidePointIndicator();
        }
        break;
      default:
        break;
    }
  }

  private movePointFocus(direction: PlotDirection): void {
    const seriesList = this.getNavigableSeries();
    if (!seriesList.length) {
      return;
    }

    const current = this.focusedPoint ? this.restoreFocusedPoint() : null;
    if (!current) {
      this.focusedSeriesIndex = 0;
      this.focusPoint(this.getNavigablePoints(seriesList[0])[0], true);
      return;
    }
    if (!this.isPointIndicatorShown) {
      this.focusPoint(current, true);
      return;
    }

    const seriesIndex = Math.max(seriesList.indexOf(current.series), 0);
    const points = this.getNavigablePoints(seriesList[seriesIndex]);
    const pointIndex = Math.max(points.indexOf(current), 0);

    switch (direction) {
      case 'nextPoint':
      case 'previousPoint': {
        const step = direction === 'nextPoint' ? 1 : -1;
        const nextIndex = this.isPie
          ? (pointIndex + step + points.length) % points.length
          : Math.min(Math.max(pointIndex + step, 0), points.length - 1);
        this.focusPoint(points[nextIndex], true);
        break;
      }
      case 'firstPoint':
        this.focusPoint(points[0], true);
        break;
      case 'lastPoint':
        this.focusPoint(points[points.length - 1], true);
        break;
      case 'nextSeries':
      case 'previousSeries': {
        const step = direction === 'nextSeries' ? 1 : -1;
        const targetSeries = seriesList[seriesIndex + step];
        if (targetSeries) {
          this.focusedSeriesIndex = seriesIndex + step;
          this.focusPoint(this.findCounterpart(current, targetSeries), true);
        }
        break;
      }
      default:
        break;
    }
  }

  private findCounterpart(point: NavigablePoint, series: NavigableSeries): NavigablePoint {
    const points = this.getNavigablePoints(series);
    const sameArgument = points.find(
      (candidate) => this.isSameArgument(candidate.argument, point.argument),
    );
    if (sameArgument || this.isPie) {
      return sameArgument ?? points[0];
    }
    const { primary } = this.getPointPosition(point);
    const distanceTo = (candidate: NavigablePoint): number => Math.abs(
      this.getPointPosition(candidate).primary - primary,
    );
    return points.reduce((nearest, candidate) => (
      distanceTo(candidate) < distanceTo(nearest) ? candidate : nearest
    ), points[0]);
  }

  private focusPoint(point: NavigablePoint | undefined, shouldAnnounce: boolean): void {
    if (!point) {
      return;
    }
    const tracker = this.chart._tracker;
    const seriesList = this.getNavigableSeries();

    this.focusedPoint = point;
    this.focusedArgument = point.argument;
    this.focusedSeriesIndex = Math.max(seriesList.indexOf(point.series), 0);

    tracker.clearHover();
    tracker._setHoveredPoint(point);
    if (this.chart._tooltip.isEnabled()) {
      tracker._showTooltip(point);
    }
    this.drawPointFocusRing(point);
    this.isPointIndicatorShown = true;

    if (shouldAnnounce) {
      this.announce(this.describePoint(point));
    }
  }

  private hidePointIndicator(): void {
    const tracker = this.chart._tracker;
    tracker.clearHover();
    tracker._hideTooltip(tracker.pointAtShownTooltip);
    this.removeFocusRing();
    this.isPointIndicatorShown = false;
  }

  private activatePoint(event: EngineEvent, keyboardEvent: KeyboardEvent): void {
    const point = this.focusedPoint;
    if (!point) {
      return;
    }
    const tracker = this.chart._tracker;

    const isEnter = normalizeKeyName(keyboardEvent) === 'enter';
    if (!this.isPie && isEnter && keyboardEvent.shiftKey) {
      this.chart._eventTrigger('argumentAxisClick', { argument: point.argument, event });
    } else if (
      !this.isPie && isEnter && isCommandKeyPressed(keyboardEvent)
    ) {
      this.chart._eventTrigger('seriesClick', { target: point.series, event });
    } else {
      tracker._pointClick(point, event);
    }

    if (!this.isAttached) {
      return;
    }
    const restored = this.restoreFocusedPoint();
    if (restored) {
      this.focusPoint(restored, false);
      this.announce(this.describePoint(restored));
    }
  }

  private handleFocusIn(event: EngineEvent): void {
    if (event.target === this.element) {
      this.updateLabel();
      return;
    }
    const legendItemIndex = this.findLegendItemIndex(event.target);
    if (legendItemIndex >= 0 && (event.target as Element).matches(':focus-visible')) {
      this.showLegendItemFocus(legendItemIndex);
    }
  }

  private handleFocusOut(event: EngineEvent): void {
    const next = (event.relatedTarget ?? null) as Node | null;
    if (event.target === this.element && this.isPointIndicatorShown) {
      this.hidePointIndicator();
    }
    if (this.findLegendItemIndex(event.target) >= 0) {
      this.chart._tracker.clearHover();
      this.removeFocusRing();
    }
    if (!next || !this.element.contains(next)) {
      this.announce('');
    }
  }

  private describePointContent(point: NavigablePoint, formatObject: PointFormatObject): string {
    const customizeDescription = this.chart.option('accessibility.customizePointDescription');
    if (isFunction(customizeDescription)) {
      const text = customizeDescription.call(formatObject, formatObject);
      if (isDefinedText(text)) {
        return text;
      }
    }

    const parts: (string | undefined)[] = [];
    if (this.isPie) {
      if (this.getNavigableSeries().length > 1) {
        parts.push(point.series.name);
      }
      parts.push(`${formatObject.argumentText}: ${formatObject.valueText}`);
      parts.push(formatObject.percentText);
      return parts.filter(isDefinedText).join(', ');
    }

    parts.push(point.series.name);
    parts.push(formatObject.argumentText);
    if (isDefinedText(formatObject.openValueText)) {
      parts.push(messageLocalization.format(
        'vizChart-financialValues',
        formatObject.openValueText,
        formatObject.highValueText,
        formatObject.lowValueText,
        formatObject.closeValueText,
      ));
    } else if (isDefinedText(formatObject.rangeValue1Text)) {
      parts.push(messageLocalization.format(
        'vizChart-rangeValues',
        formatObject.rangeValue1Text,
        formatObject.rangeValue2Text,
      ));
    } else {
      parts.push(formatObject.valueText);
    }
    if (isDefinedText(formatObject.sizeText)) {
      parts.push(messageLocalization.format('vizChart-size', formatObject.sizeText));
    }
    const seriesType = point.series.type ?? '';
    if (seriesType.startsWith(FULL_STACKED_TYPE_PREFIX)) {
      parts.push(formatObject.percentText);
    } else if (seriesType.startsWith(STACKED_TYPE_PREFIX) && formatObject.total !== undefined) {
      parts.push(messageLocalization.format('vizChart-total', this.formatValue(formatObject.total)));
    }
    return parts.filter(isDefinedText).join(', ');
  }

  private describePoint(point: NavigablePoint): string {
    const formatObject = point._getFormatObject(this.chart._tooltip);
    const points = this.getNavigablePoints(point.series);
    const parts = [this.describePointContent(point, formatObject)];

    if (point.isSelected()) {
      parts.push(messageLocalization.format('vizChart-selected'));
    }
    parts.push(messageLocalization.format('vizChart-pointPosition', points.indexOf(point) + 1, points.length));

    return parts.filter(isDefinedText).join(', ');
  }

  private formatValue(value: number): string {
    return String(this.chart._tooltip.formatValue(adjust(value)));
  }

  private describeAxis(axis: ThemeValue, caption: string): string {
    if (!axis) {
      return '';
    }
    const options = axis.getOptions();
    const range = axis.visualRange();
    const title = getTitleText(options.title);
    const label = isDefinedText(title) ? `${caption} ${title}` : caption;
    if (range?.startValue === undefined || range?.endValue === undefined) {
      return label;
    }
    return messageLocalization.format(
      'vizChart-axisRange',
      label,
      axis.formatLabel(range.startValue, options.label),
      axis.formatLabel(range.endValue, options.label),
    );
  }

  private getSeriesTypeName(series: NavigableSeries): string {
    const type = series.type ?? '';
    const messageKey = SERIES_TYPE_MESSAGE_KEYS[type];
    return messageKey ? messageLocalization.format(messageKey) : type;
  }

  private describeChart(): string {
    const seriesList = this.getAllSeries().filter((series) => series.isVisible());
    const typeNames = [...new Set(seriesList.map((series) => this.getSeriesTypeName(series)))]
      .filter(isDefinedText);
    const parts = [this.getTitle()];

    if (typeNames.length) {
      parts.push(messageLocalization.format('vizChart-typeSummary', typeNames.join(', ')));
    }
    if (this.isPie && seriesList.length === 1) {
      const points = this.getNavigablePoints(seriesList[0]);
      const total = points.reduce(
        (sum, point) => sum + (Number(point.initialValue) || 0),
        0,
      );
      parts.push(messageLocalization.format('vizChart-sliceSummary', points.length, this.formatValue(total)));
    } else {
      const names = seriesList.map((series) => series.name).filter(isDefinedText).join(', ');
      parts.push(messageLocalization.format('vizChart-seriesSummary', seriesList.length, names));
    }
    if (!this.isPie) {
      parts.push(this.describeAxis(this.chart.getArgumentAxis(), messageLocalization.format('vizChart-argumentAxis')));
      parts.push(this.describeAxis(this.chart.getValueAxis(), messageLocalization.format('vizChart-valueAxis')));
    }

    return parts.filter(isDefinedText).join('. ');
  }

  private getRootRelativeRect(element: Element): Rect {
    const root = this.chart._renderer.root.element.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    return {
      x: rect.left - root.left,
      y: rect.top - root.top,
      width: rect.width,
      height: rect.height,
    };
  }

  private getRenderer(): RendererInstance {
    return this.chart._renderer as RendererInstance;
  }

  private createFocusRingGroup(): SvgElementInstance {
    this.removeFocusRing();
    const renderer = this.getRenderer();
    const group = renderer.g()
      .attr({ class: FOCUS_RING_CLASS, 'pointer-events': 'none', [HIDDEN_FOR_EXPORT]: true })
      .append(renderer.root);
    this.focusRing = group;
    return group;
  }

  private getFocusRingColors(): FocusRingColors {
    const themeManager = this.chart._themeManager;
    return {
      ring: themeManager.theme('title').font.color,
      halo: themeManager.getOptions('containerBackgroundColor'),
    };
  }

  private getGraphicBox(graphic: PointGraphic): Rect {
    const rect = this.getRootRelativeRect(graphic.element);
    const strokeHalfWidth = getStrokeHalfWidth(graphic);
    return {
      x: rect.x - strokeHalfWidth,
      y: rect.y - strokeHalfWidth,
      width: rect.width + strokeHalfWidth * 2,
      height: rect.height + strokeHalfWidth * 2,
    };
  }

  private drawPointFocusRing(point: NavigablePoint): void {
    const renderer = this.getRenderer();
    const group = this.createFocusRingGroup();
    const colors = this.getFocusRingColors();
    const { graphic } = point;

    if (graphic?.type === ARC_GRAPHIC_TYPE) {
      drawArcFocusRing(renderer, group, getArcOutline(graphic), colors, this.chart._canvas);
      return;
    }

    if (graphic && point.getMarkerVisibility() !== false) {
      const box = this.getGraphicBox(graphic);
      if (graphic.element instanceof SVGCircleElement) {
        const radius = box.width / 2;
        const centerY = box.y + box.height / 2;
        drawCircleFocusRing(renderer, group, box.x + radius, centerY, radius, colors);
      } else {
        drawRectFocusRing(renderer, group, box, colors, Number(graphic.attr('rx')) || 0);
      }
      return;
    }

    const anchor = point.getTooltipParams();
    drawCircleFocusRing(renderer, group, anchor.x, anchor.y, MARKERLESS_POINT_DOT_RADIUS, colors);
    renderer.circle(anchor.x, anchor.y, MARKERLESS_POINT_DOT_RADIUS)
      .attr({ fill: point.getColor(), stroke: 'none' })
      .append(group);
  }

  private removeFocusRing(): void {
    this.focusRing?.remove();
    this.focusRing?.dispose();
    this.focusRing = null;
  }

  private prepareLegend(): void {
    const legendElement: Element | undefined = this.chart._legendGroup?.element;
    const items = this.getLegendItems();
    if (!legendElement || !items.length) {
      this.releaseLegend();
      return;
    }
    if (this.legendElement !== legendElement) {
      this.releaseLegend();
      this.legendElement = legendElement;
    }
    legendElement.setAttribute('role', 'group');
    legendElement.setAttribute('aria-label', messageLocalization.format('vizChart-legendLabel'));
    legendElement.setAttribute('aria-description', messageLocalization.format('vizChart-legendInstructions'));

    this.legendItemIndex = Math.min(this.legendItemIndex, items.length - 1);
    items.forEach((item, index) => {
      const itemElement = item.group.element;
      itemElement.setAttribute('role', 'button');
      itemElement.setAttribute('tabindex', index === this.legendItemIndex ? '0' : '-1');
      itemElement.setAttribute('aria-label', item.label.attr('text') ?? '');
      $(itemElement).css('outline', 'none');
      if (this.isLegendItemVisible(item)) {
        itemElement.removeAttribute('aria-description');
      } else {
        itemElement.setAttribute('aria-description', messageLocalization.format('vizChart-hidden'));
      }
    });
  }

  private releaseLegend(): void {
    if (!this.legendElement) {
      return;
    }
    removeAttributes(this.legendElement, LEGEND_ATTRIBUTES);
    this.legendElement.querySelectorAll('[role="button"]').forEach((itemElement) => {
      removeAttributes(itemElement, LEGEND_ITEM_ATTRIBUTES);
      $(itemElement).css('outline', '');
    });
    this.legendElement = null;
  }

  private getLegendItems(): LegendItemView[] {
    const items = (this.chart._legend?._items ?? []) as LegendItemView[];
    return items.filter((item) => item.group?.element?.isConnected);
  }

  private findLegendItemIndex(target: unknown): number {
    if (!this.legendElement || !target) {
      return -1;
    }
    return this.getLegendItems().findIndex((item) => item.group.element === target);
  }

  private isLegendItemVisible(item: LegendItemView): boolean {
    const seriesList = this.getAllSeries();
    if (this.isPie) {
      return seriesList.some((series) => series
        .getPointsByKeys(item.tracker.argument, item.tracker.argumentIndex)
        .some((point) => point.isVisible()));
    }
    return seriesList[item.tracker.id ?? -1]?.isVisible() ?? true;
  }

  private handleLegendKeyDown(
    event: EngineEvent,
    keyboardEvent: KeyboardEvent,
    index: number,
  ): void {
    const lastIndex = this.getLegendItems().length - 1;
    switch (normalizeKeyName(keyboardEvent)) {
      case 'rightArrow':
      case 'downArrow':
        event.preventDefault();
        this.moveLegendFocus(Math.min(index + 1, lastIndex));
        break;
      case 'leftArrow':
      case 'upArrow':
        event.preventDefault();
        this.moveLegendFocus(Math.max(index - 1, 0));
        break;
      case 'home':
        event.preventDefault();
        this.moveLegendFocus(0);
        break;
      case 'end':
        event.preventDefault();
        this.moveLegendFocus(lastIndex);
        break;
      case 'enter':
      case 'space':
        event.preventDefault();
        this.activateLegendItem(event, index);
        break;
      case 'escape':
        event.preventDefault();
        this.chart._tracker.clearHover();
        this.removeFocusRing();
        break;
      default:
        break;
    }
  }

  private activateLegendItem(event: EngineEvent, index: number): void {
    const item = this.getLegendItems()[index];
    this.legendItemIndex = index;
    this.chart._tracker._legendClick(item.tracker, event);

    if (!this.isAttached) {
      return;
    }
    const { activeElement } = document;
    if (!activeElement || activeElement === document.body) {
      this.moveLegendFocus(this.legendItemIndex);
    }
  }

  private moveLegendFocus(index: number): void {
    const items = this.getLegendItems();
    const item = items[index];
    if (!item) {
      return;
    }
    this.legendItemIndex = index;
    items.forEach((legendItem, itemIndex) => {
      legendItem.group.element.setAttribute('tabindex', itemIndex === index ? '0' : '-1');
    });
    (item.group.element as SVGElement).focus();
  }

  private showLegendItemFocus(index: number): void {
    const item = this.getLegendItems()[index];
    if (!item) {
      return;
    }
    this.legendItemIndex = index;
    const rect = this.getRootRelativeRect(item.group.element);
    this.chart._tracker._hoverLegendItem(rect.x + rect.width / 2, rect.y + rect.height / 2);
    const group = this.createFocusRingGroup();
    drawRectFocusRing(this.getRenderer(), group, rect, this.getFocusRingColors());
  }
}
