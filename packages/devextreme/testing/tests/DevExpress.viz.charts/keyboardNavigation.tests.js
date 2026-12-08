import $ from 'jquery';
import executeAsyncMock from '../../helpers/executeAsyncMock.js';
import keyboardMock from '../../helpers/keyboardMock.js';
import localization from 'localization';
import * as clientExporter from 'exporter';
import { Deferred } from 'core/utils/deferred';
import { stubSeam } from '../../helpers/moduleSeam.js';
import dxChart from 'viz/chart';
import dxPieChart from 'viz/pie_chart';
import dxPolarChart from 'viz/polar_chart';

const LIVE_REGION_SELECTOR = '.dx-chart-live-region';
const FOCUS_RING_SELECTOR = '.dxc-focus-ring';
const LEGEND_SELECTOR = '.dxc-legend';
const LEGEND_ITEM_SELECTOR = '.dxc-legend [role="button"]';
const EXPORT_BUTTON_SELECTOR = '.dx-export-menu-button';
const EXPORT_MENU_ITEM_SELECTOR = '.dx-export-menu-list-item';
const EXPORT_FOCUS_RING_SELECTOR = '.dx-export-menu-focus-ring';
const PRINT_IMAGE_SRC = '/packages/devextreme/testing/content/exporterTestsContent/test-image.png';
const FOCUS_RING_LINE_DISTANCE = 3;
const EDGE_SEARCH_STEP = 0.25;
const EDGE_SEARCH_LIMIT = 200;
const EDGE_TOLERANCE = 0.5;
const RIGHT = { x: 1, y: 0 };
const LEFT = { x: -1, y: 0 };
const DOWN_RIGHT = { x: Math.SQRT1_2, y: Math.SQRT1_2 };
const ROOM_AROUND_PIE = { top: 20, bottom: 20, left: 20, right: 20 };

const CHART_INSTRUCTIONS = 'Use arrow keys to move between points and series, Home and End to jump to the first and last point, Enter to click a point, Escape to clear.';

const MONTHLY_DATA = [
    { month: 'Jan', sales: 1, costs: 4 },
    { month: 'Feb', sales: 2, costs: 5 },
    { month: 'Mar', sales: 3, costs: 6 },
];

const SALES_SERIES = { valueField: 'sales', name: 'Sales' };
const COSTS_SERIES = { valueField: 'costs', name: 'Costs' };

QUnit.testStart(function() {
    $('#qunit-fixture').html('<div id="chartContainer"></div>');
    $('#chartContainer').css({
        width: '600px',
        height: '400px'
    });
});

const moduleSetup = {
    beforeEach: function() {
        this.$container = $('#chartContainer');
        executeAsyncMock.setup();
    },
    afterEach: function() {
        executeAsyncMock.teardown();
    },
    createChart: function(options) {
        return new dxChart(this.$container, $.extend({
            dataSource: MONTHLY_DATA,
            commonSeriesSettings: { argumentField: 'month' },
            series: [SALES_SERIES],
            animation: { enabled: false }
        }, options));
    },
    createPieChart: function(options) {
        return new dxPieChart(this.$container, $.extend({
            dataSource: MONTHLY_DATA,
            series: { argumentField: 'month', valueField: 'sales' },
            animation: { enabled: false }
        }, options));
    },
    createPolarChart: function(options) {
        return new dxPolarChart(this.$container, $.extend({
            animation: { enabled: false }
        }, options));
    },
    getChartElement: function() {
        return this.$container.get(0);
    },
    focusChart: function() {
        this.getChartElement().focus();
    },
    pressKey: function(key, options) {
        keyboardMock(document.activeElement).keyDown(key, options);
    },
    pressKeys: function(keys) {
        return keys.map((key) => {
            this.pressKey(key);
            return this.getAnnouncement();
        });
    },
    dispatchKeyDown: function(key, modifiers) {
        const event = new KeyboardEvent('keydown', $.extend({ key, bubbles: true, cancelable: true }, modifiers));
        document.activeElement.dispatchEvent(event);
        return event;
    },
    getRaisingKeyNames: function(spy, keyEvents) {
        return spy.getCalls().map((call) => Object.keys(keyEvents).find((name) => keyEvents[name] === call.args[0].event.originalEvent));
    },
    getAnnouncement: function() {
        return this.$container.find(LIVE_REGION_SELECTOR).text();
    },
    getLegendItems: function() {
        return this.$container.find(LEGEND_ITEM_SELECTOR).toArray();
    },
    getCenter: function(element) {
        const rect = element.getBoundingClientRect();
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    },
    findVisibleEdge: function(element, from, direction) {
        let edge = null;
        for(let distance = 0; distance < EDGE_SEARCH_LIMIT; distance += EDGE_SEARCH_STEP) {
            const point = { x: from.x + direction.x * distance, y: from.y + direction.y * distance };
            if(!document.elementsFromPoint(point.x, point.y).includes(element)) {
                break;
            }
            edge = point;
        }
        return edge;
    },
    shiftPoint: function(point, direction, distance) {
        return { x: point.x + direction.x * distance, y: point.y + direction.y * distance };
    },
    isInStroke: function(shape, point) {
        const localPoint = new DOMPoint(point.x, point.y).matrixTransform(shape.getScreenCTM().inverse());
        return shape.isPointInStroke(localPoint);
    },
    getStrokedShapes: function(ringSelector) {
        return this.$container.find(ringSelector).find('rect, circle, path').toArray()
            .filter((shape) => shape.getAttribute('stroke') && shape.getAttribute('stroke') !== 'none');
    },
    checkRingAroundEdge: function(assert, ringSelector, edge, direction, lineColor) {
        const shapes = this.getStrokedShapes(ringSelector);
        const line = shapes.find((shape) => getComputedStyle(shape).stroke === lineColor);
        assert.ok(edge, 'the element edge is found');
        assert.ok(line, 'the ring has a line in the expected color');
        const pointInsideEdge = this.shiftPoint(edge, direction, -EDGE_SEARCH_STEP);
        assert.deepEqual(
            shapes.filter((shape) => this.isInStroke(shape, pointInsideEdge)),
            [],
            'the ring leaves the element edge uncovered'
        );
        assert.ok(
            this.isInStroke(line, this.shiftPoint(edge, direction, FOCUS_RING_LINE_DISTANCE)),
            'the ring line runs 3px away from the element edge'
        );
    }
};

QUnit.module('Chart element', moduleSetup);

QUnit.test('chart element is a focusable application with instructions', function(assert) {
    this.createChart();
    const element = this.getChartElement();

    assert.strictEqual(element.getAttribute('tabindex'), '0', 'tabindex');
    assert.strictEqual(element.getAttribute('role'), 'application', 'role');
    assert.strictEqual(element.getAttribute('aria-roledescription'), 'chart', 'role description');
    assert.strictEqual(element.getAttribute('aria-description'), CHART_INSTRUCTIONS, 'instructions');
});

QUnit.test('turning keyboardNavigation.enabled off at runtime removes the keyboard attributes, turning it on restores them', function(assert) {
    const chart = this.createChart();
    const element = this.getChartElement();
    assert.strictEqual(element.getAttribute('tabindex'), '0', 'focusable while enabled');

    chart.option('keyboardNavigation.enabled', false);

    assert.strictEqual(element.getAttribute('tabindex'), null, 'tabindex removed');
    assert.strictEqual(element.getAttribute('role'), null, 'role removed');
    assert.strictEqual(element.getAttribute('aria-label'), null, 'label removed');
    assert.strictEqual(this.$container.find(LIVE_REGION_SELECTOR).length, 0, 'live region removed');

    chart.option('keyboardNavigation.enabled', true);

    assert.strictEqual(element.getAttribute('tabindex'), '0', 'focusable again');
    assert.strictEqual(this.$container.find(LIVE_REGION_SELECTOR).length, 1, 'live region restored');
});

QUnit.test('chart created with keyboardNavigation.enabled false ignores arrow keys until the option is turned on', function(assert) {
    const chart = this.createChart({ keyboardNavigation: { enabled: false } });
    const element = this.getChartElement();
    element.setAttribute('tabindex', '-1');
    element.focus();
    assert.strictEqual(document.activeElement, element, 'key events reach the chart element');

    this.pressKey('right');

    assert.strictEqual(element.getAttribute('role'), null, 'no role while disabled');
    assert.strictEqual(this.$container.find(FOCUS_RING_SELECTOR).length, 0, 'no focus ring while disabled');

    chart.option('keyboardNavigation.enabled', true);
    this.pressKey('right');

    assert.strictEqual(this.$container.find(FOCUS_RING_SELECTOR).length, 1, 'focus ring once enabled');
    assert.strictEqual(this.getAnnouncement(), 'Sales, Jan, 1, 1 of 3', 'announcement once enabled');
});

QUnit.test('disabled chart is removed from the tab order and comes back when enabled', function(assert) {
    const chart = this.createChart();
    const element = this.getChartElement();
    assert.strictEqual(element.getAttribute('tabindex'), '0', 'focusable before disabling');

    chart.option('disabled', true);
    assert.strictEqual(element.getAttribute('tabindex'), null, 'not focusable while disabled');

    chart.option('disabled', false);
    assert.strictEqual(element.getAttribute('tabindex'), '0', 'focusable after enabling');
});

QUnit.test('label is the title until the chart is focused, then the generated summary', function(assert) {
    this.createChart({
        title: 'Sales report',
        valueAxis: { visualRange: [0, 10] }
    });
    const element = this.getChartElement();
    assert.strictEqual(element.getAttribute('aria-label'), 'Sales report', 'label before focus');

    this.focusChart();

    assert.strictEqual(
        element.getAttribute('aria-label'),
        'Sales report. Type: line. Series (1): Sales. Argument axis, from Jan to Mar. Value axis, from 0 to 10',
        'label after focus'
    );
});

QUnit.test('label of a chart without a title is the default chart name', function(assert) {
    this.createChart();

    assert.strictEqual(this.getChartElement().getAttribute('aria-label'), 'Chart');
});

QUnit.test('accessibility.description replaces the generated label', function(assert) {
    this.createChart({ title: 'Sales report', accessibility: { description: 'Monthly sales, growing' } });
    const element = this.getChartElement();

    this.focusChart();

    assert.strictEqual(element.getAttribute('aria-label'), 'Monthly sales, growing');
});

QUnit.test('accessibility.description changed at runtime updates the label', function(assert) {
    const chart = this.createChart({ title: 'Sales report' });
    const element = this.getChartElement();
    assert.strictEqual(element.getAttribute('aria-label'), 'Sales report', 'label before the change');

    chart.option('accessibility.description', 'Monthly sales, growing');

    assert.strictEqual(element.getAttribute('aria-label'), 'Monthly sales, growing', 'label after the change');
});

QUnit.module('Point navigation', moduleSetup);

QUnit.test('ArrowRight announces the first point, then the next ones; the last point stays put', function(assert) {
    this.createChart();
    this.focusChart();

    assert.deepEqual(this.pressKeys(['right', 'right', 'right', 'right']), [
        'Sales, Jan, 1, 1 of 3',
        'Sales, Feb, 2, 2 of 3',
        'Sales, Mar, 3, 3 of 3',
        'Sales, Mar, 3, 3 of 3 ',
    ]);
});

QUnit.test('Home and End move to the first and the last point', function(assert) {
    this.createChart();
    this.focusChart();

    assert.deepEqual(this.pressKeys(['right', 'end', 'home']), [
        'Sales, Jan, 1, 1 of 3',
        'Sales, Mar, 3, 3 of 3',
        'Sales, Jan, 1, 1 of 3',
    ]);
});

QUnit.test('ArrowDown and ArrowUp move between series at the same argument', function(assert) {
    this.createChart({ series: [SALES_SERIES, COSTS_SERIES] });
    this.focusChart();

    assert.deepEqual(this.pressKeys(['right', 'right', 'down', 'up']), [
        'Sales, Jan, 1, 1 of 3',
        'Sales, Feb, 2, 2 of 3',
        'Costs, Feb, 5, 2 of 3',
        'Sales, Feb, 2, 2 of 3',
    ]);
});

QUnit.test('rotated chart: ArrowDown moves along the argument axis, ArrowRight moves between series', function(assert) {
    this.createChart({ rotated: true, series: [SALES_SERIES, COSTS_SERIES] });
    this.focusChart();

    const announcements = this.pressKeys(['down', 'down', 'right']);

    assert.deepEqual(announcements.slice(0, 2).map((text) => text.split(', ')[0]), ['Sales', 'Sales'], 'ArrowDown stays in the series');
    assert.notStrictEqual(announcements[0], announcements[1], 'ArrowDown moves to another point');
    assert.strictEqual(announcements[2].split(', ')[0], 'Costs', 'ArrowRight moves to the next series');
});

QUnit.test('Escape removes the focus ring, the next arrow key shows it again', function(assert) {
    this.createChart();
    this.focusChart();

    this.pressKey('right');
    assert.strictEqual(this.$container.find(FOCUS_RING_SELECTOR).length, 1, 'ring after ArrowRight');

    this.pressKey('esc');
    assert.strictEqual(this.$container.find(FOCUS_RING_SELECTOR).length, 0, 'no ring after Escape');

    this.pressKey('right');
    assert.strictEqual(this.$container.find(FOCUS_RING_SELECTOR).length, 1, 'ring after the next arrow key');
    assert.strictEqual(this.getAnnouncement(), 'Sales, Jan, 1, 1 of 3 ', 'the same point is announced again');
});

QUnit.test('Enter raises onPointClick for the focused point', function(assert) {
    const onPointClick = sinon.spy();
    this.createChart({ onPointClick });
    this.focusChart();

    this.pressKeys(['right', 'right', 'enter']);

    assert.strictEqual(onPointClick.callCount, 1, 'one click');
    assert.strictEqual(onPointClick.lastCall.args[0].target.argument, 'Feb', 'clicked point');
});

QUnit.test('Shift+Enter raises onArgumentAxisClick, Ctrl+Enter raises onSeriesClick', function(assert) {
    const onArgumentAxisClick = sinon.spy();
    const onSeriesClick = sinon.spy();
    const onPointClick = sinon.spy();
    this.createChart({ onArgumentAxisClick, onSeriesClick, onPointClick });
    this.focusChart();

    this.pressKey('right');
    this.pressKey('enter', { shiftKey: true });
    this.pressKey('enter', { ctrlKey: true });

    assert.strictEqual(onArgumentAxisClick.callCount, 1, 'argument axis click');
    assert.strictEqual(onArgumentAxisClick.lastCall.args[0].argument, 'Jan', 'clicked argument');
    assert.strictEqual(onSeriesClick.callCount, 1, 'series click');
    assert.strictEqual(onSeriesClick.lastCall.args[0].target.name, 'Sales', 'clicked series');
    assert.strictEqual(onPointClick.callCount, 0, 'no point click');
});

QUnit.test('stacked point announces the stack total without floating point noise', function(assert) {
    this.createChart({
        dataSource: [{ month: 'Jan', sales: 0.1, costs: 0.2 }],
        commonSeriesSettings: { argumentField: 'month', type: 'stackedbar' },
        series: [SALES_SERIES, COSTS_SERIES]
    });
    this.focusChart();

    assert.deepEqual(this.pressKeys(['right', 'down']), [
        'Sales, Jan, 0.1, total 0.3, 1 of 1',
        'Costs, Jan, 0.2, total 0.3, 1 of 1',
    ]);
});

QUnit.test('full-stacked point announces its percent', function(assert) {
    this.createChart({
        commonSeriesSettings: { argumentField: 'month', type: 'fullstackedbar' },
        series: [SALES_SERIES, COSTS_SERIES]
    });
    this.focusChart();

    assert.deepEqual(this.pressKeys(['right']), ['Sales, Jan, 1, 20%, 1 of 3']);
});

QUnit.test('customizePointDescription replaces the point text, the position stays', function(assert) {
    this.createChart({
        accessibility: {
            customizePointDescription: (pointInfo) => `${pointInfo.argumentText} brought ${pointInfo.valueText}`
        }
    });
    this.focusChart();

    assert.deepEqual(this.pressKeys(['right']), ['Jan brought 1, 1 of 3']);
});

QUnit.test('customizePointDescription returning an empty string keeps the default text', function(assert) {
    const customizePointDescription = sinon.stub().returns('');
    this.createChart({ accessibility: { customizePointDescription } });
    this.focusChart();

    assert.deepEqual(this.pressKeys(['right']), ['Sales, Jan, 1, 1 of 3']);
    assert.strictEqual(customizePointDescription.lastCall.args[0].argumentText, 'Jan', 'callback gets the point texts');
});

QUnit.test('announcements are taken from the localization dictionary', function(assert) {
    const locale = localization.locale();
    localization.loadMessages({ it: { 'vizChart-pointPosition': 'punto {0} di {1}' } });
    localization.locale('it');
    try {
        this.createChart();
        this.focusChart();

        assert.deepEqual(this.pressKeys(['right']), ['Sales, Jan, 1, punto 1 di 3']);
    } finally {
        localization.locale(locale);
    }
});

QUnit.module('Pie and polar order', moduleSetup);

QUnit.test('pie: ArrowRight goes clockwise and wraps around', function(assert) {
    this.createPieChart();
    this.focusChart();

    const arguments_ = this.pressKeys(['right', 'right', 'right', 'right']).map((text) => text.split(':')[0]);

    assert.deepEqual(arguments_, ['Jan', 'Feb', 'Mar', 'Jan']);
});

QUnit.test('pie with segmentsDirection anticlockwise: ArrowRight still goes clockwise', function(assert) {
    this.createPieChart({ segmentsDirection: 'anticlockwise' });
    this.focusChart();

    const arguments_ = this.pressKeys(['right', 'right', 'right']).map((text) => text.split(':')[0]);

    assert.deepEqual(arguments_, ['Jan', 'Mar', 'Feb']);
});

QUnit.test('pie: summary on focus names the slices and their total', function(assert) {
    this.createPieChart();

    this.focusChart();

    assert.strictEqual(this.getChartElement().getAttribute('aria-label'), 'Chart. Type: pie. Slices: 3, total 6');
});

QUnit.test('polar chart visits the points by angle starting at the top', function(assert) {
    this.createPolarChart({
        dataSource: [
            { direction: 'N', speed: 1 },
            { direction: 'E', speed: 2 },
            { direction: 'S', speed: 3 },
            { direction: 'W', speed: 4 },
        ],
        series: { argumentField: 'direction', valueField: 'speed', name: 'Wind' }
    });
    this.focusChart();

    assert.deepEqual(this.pressKeys(['right', 'right', 'right', 'right']), [
        'Wind, N, 1, 1 of 4',
        'Wind, E, 2, 2 of 4',
        'Wind, S, 3, 3 of 4',
        'Wind, W, 4, 4 of 4',
    ]);
});

QUnit.module('Legend', moduleSetup);

QUnit.test('legend items are buttons named after the series, only the first one is in the tab order', function(assert) {
    this.createChart({ series: [SALES_SERIES, COSTS_SERIES] });
    const items = this.getLegendItems();

    assert.strictEqual(this.$container.find(LEGEND_SELECTOR).attr('role'), 'group', 'legend role');
    assert.strictEqual(this.$container.find(LEGEND_SELECTOR).attr('aria-label'), 'Legend', 'legend label');
    assert.deepEqual(items.map((item) => item.getAttribute('aria-label')), ['Sales', 'Costs'], 'item names');
    assert.deepEqual(items.map((item) => item.getAttribute('tabindex')), ['0', '-1'], 'item tab order');
});

QUnit.test('ArrowRight on a legend item moves focus to the next item', function(assert) {
    this.createChart({ series: [SALES_SERIES, COSTS_SERIES] });
    const items = this.getLegendItems();
    items[0].focus();

    this.pressKey('right');

    assert.strictEqual(document.activeElement, items[1], 'focused item');
    assert.deepEqual(items.map((item) => item.getAttribute('tabindex')), ['-1', '0'], 'item tab order');
    assert.strictEqual(this.$container.find(FOCUS_RING_SELECTOR).length, 1, 'focus ring');
});

QUnit.test('Enter on a legend item raises onLegendClick for its series', function(assert) {
    const onLegendClick = sinon.spy();
    this.createChart({ series: [SALES_SERIES, COSTS_SERIES], onLegendClick });
    this.getLegendItems()[1].focus();

    this.pressKey('enter');

    assert.strictEqual(onLegendClick.callCount, 1, 'one click');
    assert.strictEqual(onLegendClick.lastCall.args[0].target.name, 'Costs', 'clicked series');
});

QUnit.test('legend item of a hidden series is described as hidden', function(assert) {
    this.createChart({ series: [SALES_SERIES, $.extend({ visible: false }, COSTS_SERIES)] });
    const items = this.getLegendItems();

    assert.deepEqual(items.map((item) => item.getAttribute('aria-description')), [null, 'hidden']);
});

QUnit.test('focus stays on the legend item when its click hides the series and redraws the legend', function(assert) {
    this.createChart({
        series: [SALES_SERIES, COSTS_SERIES],
        onLegendClick: (e) => e.target.hide()
    });
    this.getLegendItems()[1].focus();

    this.pressKey('enter');

    const items = this.getLegendItems();
    assert.strictEqual(document.activeElement, items[1], 'focused item');
    assert.strictEqual(items[1].getAttribute('aria-description'), 'hidden', 'item state');
});

QUnit.module('Click events from the keyboard', moduleSetup);

QUnit.test('chart: onPointClick, onArgumentAxisClick, onSeriesClick and onLegendClick get the keydown event that raised them', function(assert) {
    const onPointClick = sinon.spy();
    const onArgumentAxisClick = sinon.spy();
    const onSeriesClick = sinon.spy();
    const onLegendClick = sinon.spy();
    this.createChart({ series: [SALES_SERIES, COSTS_SERIES], onPointClick, onArgumentAxisClick, onSeriesClick, onLegendClick });
    this.focusChart();
    this.pressKey('right');

    const keyEvents = {
        enter: this.dispatchKeyDown('Enter'),
        shiftEnter: this.dispatchKeyDown('Enter', { shiftKey: true }),
        ctrlEnter: this.dispatchKeyDown('Enter', { ctrlKey: true }),
    };
    this.getLegendItems()[1].focus();
    keyEvents.legendEnter = this.dispatchKeyDown('Enter');

    assert.deepEqual(this.getRaisingKeyNames(onPointClick, keyEvents), ['enter'], 'point click');
    assert.deepEqual(this.getRaisingKeyNames(onArgumentAxisClick, keyEvents), ['shiftEnter'], 'argument axis click');
    assert.deepEqual(this.getRaisingKeyNames(onSeriesClick, keyEvents), ['enter', 'ctrlEnter', 'legendEnter'], 'series click, also after the point and legend clicks');
    assert.deepEqual(this.getRaisingKeyNames(onLegendClick, keyEvents), ['legendEnter'], 'legend click');
});

QUnit.test('pie: onPointClick and onLegendClick get the keydown event that raised them', function(assert) {
    const onPointClick = sinon.spy();
    const onLegendClick = sinon.spy();
    this.createPieChart({ onPointClick, onLegendClick });
    this.focusChart();
    this.pressKey('right');

    const keyEvents = { enter: this.dispatchKeyDown('Enter') };
    this.getLegendItems()[1].focus();
    keyEvents.legendEnter = this.dispatchKeyDown('Enter');

    assert.deepEqual(this.getRaisingKeyNames(onPointClick, keyEvents), ['enter'], 'point click');
    assert.deepEqual(this.getRaisingKeyNames(onLegendClick, keyEvents), ['legendEnter'], 'legend click');
});

QUnit.test('polar chart: onPointClick, onArgumentAxisClick, onSeriesClick and onLegendClick get the keydown event that raised them', function(assert) {
    const onPointClick = sinon.spy();
    const onArgumentAxisClick = sinon.spy();
    const onSeriesClick = sinon.spy();
    const onLegendClick = sinon.spy();
    this.createPolarChart({
        dataSource: MONTHLY_DATA,
        commonSeriesSettings: { argumentField: 'month' },
        series: [SALES_SERIES, COSTS_SERIES],
        onPointClick,
        onArgumentAxisClick,
        onSeriesClick,
        onLegendClick
    });
    this.focusChart();
    this.pressKey('right');

    const keyEvents = {
        enter: this.dispatchKeyDown('Enter'),
        shiftEnter: this.dispatchKeyDown('Enter', { shiftKey: true }),
        ctrlEnter: this.dispatchKeyDown('Enter', { ctrlKey: true }),
    };
    this.getLegendItems()[1].focus();
    keyEvents.legendEnter = this.dispatchKeyDown('Enter');

    assert.deepEqual(this.getRaisingKeyNames(onPointClick, keyEvents), ['enter'], 'point click');
    assert.deepEqual(this.getRaisingKeyNames(onArgumentAxisClick, keyEvents), ['shiftEnter'], 'argument axis click');
    assert.deepEqual(this.getRaisingKeyNames(onSeriesClick, keyEvents), ['enter', 'ctrlEnter', 'legendEnter'], 'series click, also after the point and legend clicks');
    assert.deepEqual(this.getRaisingKeyNames(onLegendClick, keyEvents), ['legendEnter'], 'legend click');
});

QUnit.module('Focus ring', $.extend({}, moduleSetup, {
    beforeEach: function() {
        moduleSetup.beforeEach.call(this);
        $('#qunit-fixture').addClass('qunit-fixture-visible');
    },
    afterEach: function() {
        $('#qunit-fixture').removeClass('qunit-fixture-visible');
        moduleSetup.afterEach.call(this);
    }
}));

QUnit.test('ring of a point marker is a circle 3px outside the hovered marker, in the title color over the chart background', function(assert) {
    const chart = this.createChart({ title: 'Sales', theme: 'generic.dark', containerBackgroundColor: '#123456' });
    this.focusChart();
    this.pressKey('right');
    const marker = chart.getAllSeries()[0].getAllPoints()[0].graphic.element;
    const titleColor = getComputedStyle(this.$container.find('.dxc-title text').get(0)).fill;
    const edge = this.findVisibleEdge(marker, this.getCenter(marker), DOWN_RIGHT);

    this.checkRingAroundEdge(assert, FOCUS_RING_SELECTOR, edge, DOWN_RIGHT, titleColor);
    assert.deepEqual(
        this.getStrokedShapes(FOCUS_RING_SELECTOR).map((shape) => getComputedStyle(shape).stroke),
        ['rgb(18, 52, 86)', titleColor],
        'the line lies on a band of the chart background'
    );
});

QUnit.test('ring of a bar is a rectangle 3px outside the bar', function(assert) {
    const chart = this.createChart({ title: 'Sales', commonSeriesSettings: { argumentField: 'month', type: 'bar' } });
    this.focusChart();
    this.pressKey('right');
    const bar = chart.getAllSeries()[0].getAllPoints()[0].graphic.element;
    const titleColor = getComputedStyle(this.$container.find('.dxc-title text').get(0)).fill;
    const center = this.getCenter(bar);

    this.checkRingAroundEdge(assert, FOCUS_RING_SELECTOR, this.findVisibleEdge(bar, center, RIGHT), RIGHT, titleColor);
});

QUnit.test('ring of a point without a marker is a dot in the series color inside a circle', function(assert) {
    const chart = this.createChart({ commonSeriesSettings: { argumentField: 'month', type: 'spline', point: { visible: false } } });
    this.focusChart();
    this.pressKey('right');
    const circles = this.$container.find(FOCUS_RING_SELECTOR).find('circle').toArray();
    const dot = circles.find((circle) => circle.getAttribute('fill') === chart.getAllSeries()[0].getColor());

    assert.ok(dot, 'a dot in the series color');
    assert.deepEqual(
        circles.map((circle) => [circle.getAttribute('cx'), circle.getAttribute('cy')]),
        circles.map(() => [dot.getAttribute('cx'), dot.getAttribute('cy')]),
        'the ring is centered on the dot'
    );
    this.checkRingAroundEdge(
        assert,
        FOCUS_RING_SELECTOR,
        this.findVisibleEdge(dot, this.getCenter(dot), DOWN_RIGHT),
        DOWN_RIGHT,
        getComputedStyle(circles.find((circle) => circle.getAttribute('stroke-width') === '2')).stroke
    );
});

QUnit.test('ring of a pie slice with room around it follows its outer arc 3px outside', function(assert) {
    const chart = this.createPieChart({ title: 'Sales', dataSource: [{ month: 'Jan', sales: 1 }], margin: ROOM_AROUND_PIE });
    this.focusChart();
    this.pressKey('right');
    const slice = chart.getAllSeries()[0].getAllPoints()[0].graphic.element;
    const titleColor = getComputedStyle(this.$container.find('.dxc-title text').get(0)).fill;
    const edge = this.findVisibleEdge(slice, this.getCenter(slice), DOWN_RIGHT);

    this.checkRingAroundEdge(assert, FOCUS_RING_SELECTOR, edge, DOWN_RIGHT, titleColor);
});

QUnit.test('ring of a pie slice that reaches the chart edge moves its arc inward to stay inside the chart', function(assert) {
    const chart = this.createPieChart({ title: 'Sales', dataSource: [{ month: 'Jan', sales: 1 }] });
    this.focusChart();
    this.pressKey('right');
    const slice = chart.getAllSeries()[0].getAllPoints()[0].graphic.element;
    const titleColor = getComputedStyle(this.$container.find('.dxc-title text').get(0)).fill;
    const line = this.getStrokedShapes(FOCUS_RING_SELECTOR).find((shape) => getComputedStyle(shape).stroke === titleColor);
    const chartBottom = this.$container.find('svg').get(0).getBoundingClientRect().bottom;
    const lineOuterBottom = line.getBoundingClientRect().bottom + Number(line.getAttribute('stroke-width')) / 2;

    assert.ok(chartBottom - slice.getBoundingClientRect().bottom < FOCUS_RING_LINE_DISTANCE, 'the slice leaves less room below it than the ring needs');
    assert.roughEqual(lineOuterBottom, chartBottom, EDGE_TOLERANCE, 'the outer edge of the ring line meets the bottom edge of the chart');
});

QUnit.test('ring of a doughnut slice follows its inner arc 3px inside the hole', function(assert) {
    const chart = this.createPieChart({ title: 'Sales', type: 'doughnut', dataSource: [{ month: 'Jan', sales: 1 }] });
    this.focusChart();
    this.pressKey('right');
    const slice = chart.getAllSeries()[0].getAllPoints()[0].graphic.element;
    const titleColor = getComputedStyle(this.$container.find('.dxc-title text').get(0)).fill;
    const rect = slice.getBoundingClientRect();
    const pointInBand = { x: rect.right - 2, y: rect.top + rect.height / 2 };
    const innerEdge = this.findVisibleEdge(slice, pointInBand, LEFT);

    this.checkRingAroundEdge(assert, FOCUS_RING_SELECTOR, innerEdge, LEFT, titleColor);
});

QUnit.test('ring of a legend item leaves the item text uncovered and replaces the browser outline', function(assert) {
    this.createChart({ title: 'Sales', series: [SALES_SERIES, COSTS_SERIES] });
    const item = this.getLegendItems()[0];
    const text = item.querySelector('text');
    const titleColor = getComputedStyle(this.$container.find('.dxc-title text').get(0)).fill;
    item.focus();

    this.checkRingAroundEdge(assert, FOCUS_RING_SELECTOR, this.findVisibleEdge(text, this.getCenter(text), RIGHT), RIGHT, titleColor);
    assert.strictEqual(getComputedStyle(item).outlineStyle, 'none', 'no browser outline');
});

QUnit.test('export button focused from the keyboard gets a ring 3px outside the button over the export background color', function(assert) {
    this.createChart({ export: { enabled: true, backgroundColor: '#123456' } });
    const button = this.$container.find(EXPORT_BUTTON_SELECTOR).get(0);
    const buttonShape = button.querySelector('rect');
    button.focus();
    this.pressKey('enter');
    const menuTextColor = getComputedStyle(document.activeElement.querySelector('text')).fill;
    this.pressKey('esc');

    this.checkRingAroundEdge(
        assert,
        EXPORT_FOCUS_RING_SELECTOR,
        this.findVisibleEdge(buttonShape, this.getCenter(buttonShape), RIGHT),
        RIGHT,
        menuTextColor
    );
    assert.deepEqual(
        this.getStrokedShapes(EXPORT_FOCUS_RING_SELECTOR).map((shape) => getComputedStyle(shape).stroke),
        ['rgb(18, 52, 86)', menuTextColor],
        'the line lies on a band of the export background color'
    );
    assert.strictEqual(getComputedStyle(button).outlineStyle, 'none', 'no browser outline');
});

QUnit.test('focused menu item gets a ring 3px inside the item in its text color, only one item has it', function(assert) {
    this.createChart({ export: { enabled: true, formats: ['PNG', 'PDF'] } });
    this.$container.find(EXPORT_BUTTON_SELECTOR).get(0).focus();
    this.pressKeys(['enter', 'down']);
    const item = document.activeElement;
    const itemShape = item.querySelector('rect');
    const edge = this.findVisibleEdge(itemShape, this.getCenter(itemShape), RIGHT);
    const rings = this.$container.find(EXPORT_FOCUS_RING_SELECTOR).toArray();

    assert.strictEqual(item.getAttribute('aria-label'), 'PNG file', 'focused item');
    assert.deepEqual(rings.map((ring) => ring.parentNode), [item], 'the ring belongs to the focused item only');
    assert.strictEqual(getComputedStyle(rings[0]).stroke, getComputedStyle(item.querySelector('text')).fill, 'ring color');
    assert.ok(this.isInStroke(rings[0], this.shiftPoint(edge, LEFT, FOCUS_RING_LINE_DISTANCE)), 'the ring runs 3px inside the item edge');
    assert.notOk(this.isInStroke(rings[0], this.shiftPoint(edge, RIGHT, -EDGE_SEARCH_STEP)), 'the ring leaves the item edge');
    assert.strictEqual(getComputedStyle(item).outlineStyle, 'none', 'no browser outline');
});

QUnit.test('ring of a focused point is left out of the exported SVG file and stays on the chart', function(assert) {
    const done = assert.async();
    const savedFiles = [];
    const chart = this.createChart({
        onFileSaving: (e) => {
            e.cancel = true;
            savedFiles.push(e.data);
        }
    });
    this.focusChart();
    this.pressKey('right');
    const ring = this.$container.find(FOCUS_RING_SELECTOR).get(0);

    chart.exportTo('chart', 'SVG').done(() => {
        assert.strictEqual(this.$container.find(FOCUS_RING_SELECTOR).get(0), ring, 'the same ring stays in the chart');
        savedFiles[0].text().then((markup) => {
            const exportedSvg = new DOMParser().parseFromString(markup, 'image/svg+xml');
            assert.ok(exportedSvg.querySelector('.dxc-series path'), 'the file has the series line');
            assert.strictEqual(exportedSvg.querySelector(FOCUS_RING_SELECTOR), null, 'the file has no focus ring');
            done();
        });
    });
});

QUnit.module('Export menu', $.extend({}, moduleSetup, {
    beforeEach: function() {
        moduleSetup.beforeEach.call(this);
        this.exporter = stubSeam(clientExporter, 'export').returns(new Deferred());
    },
    afterEach: function() {
        this.exporter.restore();
        moduleSetup.afterEach.call(this);
    }
}));

QUnit.test('export button is a collapsed menu button in the tab order', function(assert) {
    this.createChart({ export: { enabled: true } });
    const button = this.$container.find(EXPORT_BUTTON_SELECTOR).get(0);

    assert.strictEqual(button.getAttribute('role'), 'button', 'role');
    assert.strictEqual(button.getAttribute('tabindex'), '0', 'tabindex');
    assert.strictEqual(button.getAttribute('aria-haspopup'), 'menu', 'popup');
    assert.strictEqual(button.getAttribute('aria-expanded'), 'false', 'collapsed');
    assert.strictEqual(button.getAttribute('aria-label'), 'Exporting/Printing', 'name');
});

QUnit.test('Enter on the export button opens the menu and focuses its first item, arrows move through the items', function(assert) {
    this.createChart({ export: { enabled: true, formats: ['PNG', 'PDF'] } });
    const button = this.$container.find(EXPORT_BUTTON_SELECTOR).get(0);
    button.focus();

    this.pressKey('enter');

    assert.strictEqual(button.getAttribute('aria-expanded'), 'true', 'expanded');
    const focusedNames = [document.activeElement.getAttribute('aria-label')];
    ['down', 'down', 'down', 'up'].forEach((key) => {
        this.pressKey(key);
        focusedNames.push(document.activeElement.getAttribute('aria-label'));
    });
    assert.deepEqual(focusedNames, ['Print', 'PNG file', 'PDF file', 'Print', 'PDF file'], 'focused items');
    assert.deepEqual(
        this.$container.find(EXPORT_MENU_ITEM_SELECTOR).toArray().map((item) => item.getAttribute('role')),
        ['menuitem', 'menuitem', 'menuitem'],
        'item roles'
    );
});

QUnit.test('Enter on a format item exports in that format and returns focus to the export button', function(assert) {
    const chart = this.createChart({ export: { enabled: true, formats: ['PNG', 'PDF'] } });
    const exportTo = sinon.spy(chart, 'exportTo');
    const button = this.$container.find(EXPORT_BUTTON_SELECTOR).get(0);
    button.focus();

    this.pressKeys(['enter', 'end', 'enter']);

    assert.strictEqual(exportTo.callCount, 1, 'exported once');
    assert.deepEqual(exportTo.lastCall.args, [undefined, 'PDF'], 'format');
    assert.strictEqual(this.exporter.callCount, 1, 'exporter reached');
    assert.strictEqual(document.activeElement, button, 'focus returned');
    assert.strictEqual(button.getAttribute('aria-expanded'), 'false', 'collapsed');
});

QUnit.test('Enter on the print item prints and returns focus to the export button', function(assert) {
    const chart = this.createChart({ export: { enabled: true, formats: ['PNG'] } });
    const print = sinon.spy(chart, 'print');
    const exportTo = sinon.spy(chart, 'exportTo');
    const button = this.$container.find(EXPORT_BUTTON_SELECTOR).get(0);
    button.focus();

    this.pressKeys(['enter', 'enter']);

    assert.strictEqual(print.callCount, 1, 'printed');
    assert.strictEqual(exportTo.callCount, 0, 'not exported');
    assert.strictEqual(this.exporter.callCount, 1, 'exporter reached');
    assert.strictEqual(document.activeElement, button, 'focus returned');
});

QUnit.test('focus taken by the print frame returns to the export button when the frame is removed', function(assert) {
    const done = assert.async();
    const printed = new Deferred();
    const printWindow = {
        focus: () => window.frames[0].focus(),
        print: function() {
            this.afterPrintHandler();
        },
        addEventListener: function(name, handler) {
            this.afterPrintHandler = handler;
        }
    };
    this.createChart({
        export: {
            enabled: true,
            formats: ['PNG'],
            __test: {
                deferred: printed,
                imageSrc: PRINT_IMAGE_SRC,
                mockWindow: printWindow,
                checkAssertions: () => {
                    assert.strictEqual(document.activeElement, window.frames[0].frameElement, 'the print frame takes the focus while printing');
                }
            }
        }
    });
    const button = this.$container.find(EXPORT_BUTTON_SELECTOR).get(0);
    button.focus();
    this.pressKeys(['enter', 'enter']);

    this.exporter.lastCall.args[1].fileSavingAction({ data: 'imageData' });

    printed.done(() => {
        assert.strictEqual(document.activeElement, button, 'focus is back on the export button');
        done();
    });
});

QUnit.test('Escape closes the export menu and returns focus to the export button', function(assert) {
    this.createChart({ export: { enabled: true } });
    const button = this.$container.find(EXPORT_BUTTON_SELECTOR).get(0);
    button.focus();
    this.pressKey('enter');
    assert.notStrictEqual(document.activeElement, button, 'focus is in the menu');

    this.pressKey('esc');

    assert.strictEqual(document.activeElement, button, 'focus returned');
    assert.strictEqual(button.getAttribute('aria-expanded'), 'false', 'collapsed');
});
