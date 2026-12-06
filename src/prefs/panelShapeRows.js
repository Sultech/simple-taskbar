// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {BAR_PREVIEW_BACKDROP, previewBarThickness, previewIconSize} from './barAppearancePreview.js';
import {bindPanelLabels, watchPanelLabels} from './panelLabels.js';
import {fillRoundedRectangle, roundedRectangle, setColor} from './choiceCards.js';
import {addToggleButtons, alignSwitchColumn, createSwitchExpanderRow, createSwitchRow} from './preferencesWidgets.js';
import {createPreviewArea, setPreviewLabel, trackPreviewPointer} from './featurePreview.js';
import {BAR_PREVIEW_APPS, drawBarItems, fitBarToItems} from './barItems.js';
import {createPreviewIconLookup, createStartIconLookup} from './previewIcons.js';
import {addSliderRow} from './sliderRow.js';
import {setUnavailableReason} from './availabilityNotices.js';
import {positionIsVertical} from '../shared/panelPositionUtils.js';
import {taskbarIconButtonWidth} from '../shared/panelSizing.js';

const EDGES = Object.freeze(['top', 'bottom', 'left', 'right']);
const PREVIEW_HEIGHT = 200;
const PREVIEW_SCREEN_WIDTH = 1280;
const FIT_LENGTH = 0.44;
const PREVIEW_REVEAL_DISTANCE = 10;
const WINDOW = [0.21, 0.21, 0.21];
const OTHER_BAR = [0.3, 0.3, 0.3];

function shapeKeys(dock) {
    if (dock) {
        return {
            prefix: 'dock',
            positionKey: 'dock-position',
            heightKey: 'dock-panel-height',
            isDynamic: settings => !settings.get_boolean('dock-panel-mode'),
            setDynamic: (settings, dynamic) => settings.set_boolean('dock-panel-mode', !dynamic),
            floatingKey: dynamic => dynamic ? 'dock-floating' : 'dock-panel-mode-floating',
            watched: ['dock-panel-mode', 'dock-floating', 'dock-panel-mode-floating'],
            autoHideKey: 'dock-autohide-enabled',
            dodgeKey: 'dock-dodge-windows-enabled',
        };
    }
    return {
        prefix: 'taskbar',
        positionKey: 'panel-position',
        heightKey: 'panel-height',
        isDynamic: settings => settings.get_boolean('taskbar-dynamic'),
        setDynamic: (settings, dynamic) => settings.set_boolean('taskbar-dynamic', dynamic),
        floatingKey: dynamic => dynamic ? 'taskbar-dynamic-floating' : 'taskbar-floating',
        watched: ['taskbar-dynamic', 'taskbar-floating', 'taskbar-dynamic-floating'],
        autoHideKey: 'panel-autohide-enabled',
        dodgeKey: 'panel-dodge-windows-enabled',
    };
}

export function addIcon(row, iconName) {
    row.add_prefix(new Gtk.Image({icon_name: iconName}));
    return row;
}

const FLOATING_GAP_ICONS = Object.freeze({
    top: 'go-top-symbolic',
    bottom: 'go-bottom-symbolic',
    left: 'go-first-symbolic',
    right: 'go-last-symbolic',
});

function addBarPositionIcon(row, settings, connectSettings, positionKey, iconForPosition) {
    const image = new Gtk.Image();
    row.add_prefix(image);
    const sync = () => {
        image.icon_name = iconForPosition(settings.get_string(positionKey));
    };
    connectSettings(settings, `changed::${positionKey}`, sync);
    sync();
    return row;
}

export function addBarAxisIcon(row, settings, connectSettings, positionKey, [horizontalIcon, verticalIcon]) {
    return addBarPositionIcon(row, settings, connectSettings, positionKey,
        position => positionIsVertical(position) ? verticalIcon : horizontalIcon);
}

export function addCardSwitch(card, settings, {key, title, tooltip, iconName}) {
    const row = createSwitchRow(settings, {key, title});
    row.tooltip_text = tooltip;
    card.add(addIcon(row, iconName));
    return row;
}

export function expanderRows(expander) {
    return alignSwitchColumn(row => expander.add_row(row), row => expander.remove(row));
}

export function createCardSwitchExpander(settings, {key, title, tooltip, iconName}, connectSettings) {
    const row = createSwitchExpanderRow(settings, {title, getKey: () => key}, connectSettings);
    row.tooltip_text = tooltip;
    return addIcon(row, iconName);
}

export function addCardSwitchExpander(card, settings, params, connectSettings) {
    const row = createCardSwitchExpander(settings, params, connectSettings);
    card.add(row);
    return row;
}

export function addCardGroup(page, params = {}) {
    const group = page.addGroup(params);
    const list = new Gtk.ListBox({
        selection_mode: Gtk.SelectionMode.NONE,
        css_classes: ['boxed-list-separate'],
    });
    group.add(list);
    return {group, ...alignSwitchColumn(row => list.append(row), row => list.remove(row))};
}

export function barShapeKeys(dock) {
    const keys = shapeKeys(dock);
    return [keys.positionKey, ...keys.watched, `${keys.prefix}-corner-radius`];
}

export function barPreviewShape(settings, dock) {
    const keys = shapeKeys(dock);
    const position = settings.get_string(keys.positionKey);
    const horizontal = position === 'top' || position === 'bottom';
    const dynamic = keys.isDynamic(settings);
    const floating = settings.get_boolean(keys.floatingKey(dynamic));
    const cornerRadius = dynamic || floating ? settings.get_int(`${keys.prefix}-corner-radius`) : 0;
    return {horizontal, position, floating, dynamic, cornerRadius};
}

function realIconMetrics(settings, dock, realThickness) {
    const iconSize = previewIconSize(settings, dock, realThickness);
    const buttonPadding = taskbarIconButtonWidth(iconSize) - iconSize;
    return {
        iconRatio: iconSize / realThickness,
        iconSpacing: (buttonPadding + Math.max(0, settings.get_int('icon-spacing'))) / realThickness,
    };
}

function itemIconCount(items) {
    return [...items.left, ...items.center, ...items.right]
        .reduce((count, id) => count + (id === 'applications' ? BAR_PREVIEW_APPS.length : 1), 0);
}

function barGeometry(settings, keys, shape, width, height, area = {x: 0, y: 0, width, height}, items = null) {
    const {position, horizontal, floating, dynamic, cornerRadius} = shape;
    const dock = keys.prefix === 'dock';
    const scale = width / PREVIEW_SCREEN_WIDTH;
    const realThickness = previewBarThickness(settings, dock);
    const thickness = Math.max(8, realThickness * scale);
    const {iconRatio, iconSpacing} = realIconMetrics(settings, dock, realThickness);
    const gap = floating ? Math.max(4, settings.get_int(`${keys.prefix}-floating-gap`) * scale) : 0;
    const span = horizontal ? area.width : area.height;
    const fitLength = () => {
        const icon = thickness * iconRatio;
        const spacing = thickness * iconSpacing;
        const count = items ? itemIconCount(items) : BAR_PREVIEW_APPS.length;
        const contents = count * icon + Math.max(0, count - 1) * spacing;
        const maximum = span * settings.get_int(`${keys.prefix}-max-length`) / 100;
        return Math.min(span - gap * 2, maximum, contents + spacing + 2 * settings.get_int(`${keys.prefix}-side-padding`) * scale);
    };
    const length = !dynamic ? span - gap * 2 : dock ? fitLength() : span * FIT_LENGTH;
    const offset = (span - length) / 2;
    const radius = Math.min(cornerRadius * scale, thickness / 2);
    const metrics = {iconRatio, iconSpacing, itemScale: 1};
    if (horizontal) {
        const y = position === 'top' ? area.y + gap : area.y + area.height - thickness - gap;
        return {x: area.x + offset, y, width: length, height: thickness, radius, horizontal, position, floating, dynamic, ...metrics};
    }
    const x = position === 'left' ? area.x + gap : area.x + area.width - thickness - gap;
    return {x, y: area.y + offset, width: thickness, height: length, radius, horizontal, position, floating, dynamic, ...metrics};
}

function dockWorkArea(settings, width, height) {
    const panel = barGeometry(settings, shapeKeys(false), barPreviewShape(settings, false), width, height);
    const top = panel.y + panel.height;
    const left = panel.x + panel.width;
    switch (panel.position) {
    case 'top':
        return {x: 0, y: top, width, height: height - top};
    case 'bottom':
        return {x: 0, y: 0, width, height: panel.y};
    case 'left':
        return {x: left, y: 0, width: width - left, height};
    default:
        return {x: 0, y: 0, width: panel.x, height};
    }
}

function drawSolidBar(cr, bar, color) {
    fillRoundedRectangle(cr, bar.x, bar.y, bar.width, bar.height, bar.radius, color);
}

function pointerAtPreviewEdge(pointer, position, width, height) {
    if (!pointer)
        return false;

    const distance = {
        top: pointer.y,
        bottom: height - pointer.y,
        left: pointer.x,
        right: width - pointer.x,
    }[position];
    return distance <= PREVIEW_REVEAL_DISTANCE;
}

export function addBarPreview(page, settings, connectSettings, {dock, previewTheme, visibility = null}) {
    const keys = shapeKeys(dock);
    const panelKeys = shapeKeys(false);
    const dockKeys = shapeKeys(true);
    const group = page.addGroup({});
    const area = createPreviewArea(_('Preview of the Dock'), PREVIEW_HEIGHT);
    if (!dock)
        watchPanelLabels(settings, connectSettings, panel => setPreviewLabel(area, panel ? _('Preview of the panel') : _('Preview of the taskbar')));
    group.add(area);
    const redraw = () => area.queue_draw();
    const currentPointer = visibility ? trackPreviewPointer(area) : () => null;
    const lookupIcons = {
        app: createPreviewIconLookup(area, connectSettings),
        start: createStartIconLookup(area, connectSettings, settings),
    };
    area.set_draw_func((_area, cr, width, height) => {
        const shape = barPreviewShape(settings, dock);
        const autoHide = visibility && settings.get_boolean(visibility.autoHideKey);
        const dodging = visibility && settings.get_boolean(visibility.dodgeKey);
        const windowX = dodging && !shape.horizontal ? (shape.position === 'left' ? 0 : width * 0.5) : width * 0.25;
        const windowY = dodging && shape.horizontal ? (shape.position === 'top' ? 0 : height * 0.48) : height * 0.22;
        roundedRectangle(cr, 0, 0, width, height, 12);
        setColor(cr, BAR_PREVIEW_BACKDROP);
        cr.fillPreserve();
        cr.clip();
        fillRoundedRectangle(cr, windowX, windowY, width * 0.5, height * 0.52, 8, WINDOW);
        if (dock)
            drawSolidBar(cr, barGeometry(settings, panelKeys, barPreviewShape(settings, false), width, height), OTHER_BAR);
        else if (settings.get_boolean('dock-mode'))
            drawSolidBar(cr, barGeometry(settings, dockKeys, barPreviewShape(settings, true), width, height, dockWorkArea(settings, width, height)), OTHER_BAR);
        const pointerReveal = (autoHide || dodging) && (autoHide || settings.get_boolean(visibility.pointerRevealKey)) &&
            pointerAtPreviewEdge(currentPointer(), shape.position, width, height);
        if ((!autoHide && !dodging) || pointerReveal) {
            const items = previewTheme.items();
            const text = previewTheme.text();
            let bar = dock
                ? barGeometry(settings, keys, shape, width, height, dockWorkArea(settings, width, height), items)
                : barGeometry(settings, keys, shape, width, height);
            if (!dock && shape.dynamic)
                bar = fitBarToItems(cr, bar, items, width, height, settings.get_int(`${keys.prefix}-max-length`) / 100, text);
            previewTheme.paint(cr, bar);
            drawBarItems(cr, bar, items, shape.dynamic, {color: previewTheme.foreground(), lookupIcons, text});
        }
        cr.$dispose();
    });
    for (const key of new Set([
        ...barShapeKeys(false),
        ...barShapeKeys(true),
        keys.heightKey,
        panelKeys.heightKey,
        `${keys.prefix}-floating-gap`,
        `${keys.prefix}-max-length`,
        'taskbar-floating-gap',
        'app-alignment',
        'default-panel-window-app-alignment',
        'default-gnome-panel',
        'default-panel-show-running-windows',
        'icon-size',
        'icon-spacing',
        'icon-edge-padding',
        'panel-height-follow-icon-size',
        'dock-panel-height-follow-icon-size',
        'taskbar-highlight-edge-gap',
        'dock-highlight-edge-gap',
        'taskbar-side-padding',
        'dock-side-padding',
        'dock-mode',
        dockKeys.heightKey,
        'dock-floating-gap',
        ...(visibility ? [visibility.autoHideKey, visibility.dodgeKey, visibility.pointerRevealKey] : []),
    ]))
        connectSettings(settings, `changed::${key}`, redraw);
    previewTheme.watch(redraw);
    return group;
}

function bindBarTooltip(row, settings, connectSettings, dock, [dockText, taskbarText, panelText]) {
    if (dock)
        row.tooltip_text = dockText;
    else
        bindPanelLabels(settings, connectSettings, [[row, 'tooltip_text', [taskbarText, panelText]]]);
    return row;
}

export function addBarLayoutRows(page, settings, connectSettings, {dock, setPosition, previewTheme}) {
    const keys = shapeKeys(dock);
    const isDynamic = () => keys.isDynamic(settings);
    const preview = addBarPreview(page, settings, connectSettings, {dock, previewTheme});
    const layout = addCardGroup(page, {title: _('Placement')});

    const positionRow = addIcon(new Adw.ActionRow({
        title: _('Position'),
    }), 'preferences-desktop-display-symbolic');
    bindBarTooltip(positionRow, settings, connectSettings, dock, [
        _('Screen edge the Dock sits on'),
        _('Screen edge the taskbar sits on'),
        _('Screen edge the panel sits on'),
    ]);
    const edgeLabels = {top: _('Top'), bottom: _('Bottom'), left: _('Left'), right: _('Right')};
    const setPositionActive = addToggleButtons(positionRow,
        EDGES.map(edge => ({value: edge, label: edgeLabels[edge]})), setPosition);
    layout.add(positionRow);

    const shapeRow = addIcon(new Adw.ActionRow({
        title: _('Shape'),
        tooltip_text: _('Full width or only as long as needed'),
    }), 'zoom-fit-best-symbolic');
    const setShapeActive = addToggleButtons(shapeRow, [
        {value: false, label: _('Full Width')},
        {value: true, label: _('Fit to Contents')},
    ], dynamic => keys.setDynamic(settings, dynamic));
    layout.add(shapeRow);

    const floatingRow = addIcon(new Adw.SwitchRow({
        title: _('Floating'),
    }), 'view-restore-symbolic');
    bindBarTooltip(floatingRow, settings, connectSettings, dock, [
        _('Leave a gap between the Dock and the screen edge'),
        _('Leave a gap between the taskbar and the screen edge'),
        _('Leave a gap between the panel and the screen edge'),
    ]);
    let syncingFloating = false;
    floatingRow.connect('notify::active', () => {
        if (!syncingFloating)
            settings.set_boolean(keys.floatingKey(isDynamic()), floatingRow.active);
    });
    layout.add(floatingRow);

    const sync = () => {
        setPositionActive(settings.get_string(keys.positionKey));
        setShapeActive(isDynamic());
        syncingFloating = true;
        floatingRow.active = settings.get_boolean(keys.floatingKey(isDynamic()));
        syncingFloating = false;
    };
    for (const key of [...keys.watched, keys.positionKey])
        connectSettings(settings, `changed::${key}`, sync);
    sync();

    const size = addCardGroup(page, {title: _('Size')});
    return {groups: [preview, layout.group, size.group], size};
}

export function addShapeSizeRows(page, size, settings, connectSettings, {dock, highlightAvailable = () => true}) {
    const keys = shapeKeys(dock);
    const {prefix} = keys;
    const isDynamic = () => keys.isDynamic(settings);
    const isFloating = () => settings.get_boolean(keys.floatingKey(isDynamic()));
    const slider = (key, title, iconName, lower, upper, tooltips, unit = 'px') => {
        const row = addSliderRow(size, settings, {key, title, subtitle: '', unit, lower, upper}, connectSettings);
        if (iconName instanceof Function)
            addBarPositionIcon(row, settings, connectSettings, keys.positionKey, iconName);
        else
            addIcon(row, iconName);
        return bindBarTooltip(row, settings, connectSettings, dock, tooltips);
    };

    const maxLengthRow = slider(`${prefix}-max-length`,
        _('Maximum Length'),
        position => positionIsVertical(position) ? 'object-flip-vertical-symbolic' : 'object-flip-horizontal-symbolic', 1, 90, [
            _('Limit the Dock to this percentage of the monitor length'),
            _('Limit the taskbar to this percentage of the monitor length'),
            _('Limit the panel to this percentage of the monitor length'),
        ], '%');
    const floatingGapRow = slider(`${prefix}-floating-gap`, _('Floating Gap'), position => FLOATING_GAP_ICONS[position], 1, 32, [
        _('Distance between the floating Dock and the screen edge'),
        _('Distance between the floating taskbar and the screen edge'),
        _('Distance between the floating panel and the screen edge'),
    ]);
    const cornerRadiusRow = slider(`${prefix}-corner-radius`,
        _('Corner Radius'), 'simple-taskbar-corner-radius-symbolic', 0, 64, [
            _('Round the corners of the floating or fit-to-contents Dock'),
            _('Round the corners of the floating or fit-to-contents taskbar'),
            _('Round the corners of the floating or fit-to-contents panel'),
        ]);
    const sidePaddingRow = slider(`${prefix}-side-padding`, _('Side Padding'),
        'simple-taskbar-side-padding-symbolic', 0, 64, [
            _('Space inside both ends of the Dock'),
            _('Space inside both ends of the taskbar'),
            _('Space inside both ends of the panel'),
        ]);
    const fullWidthSidePaddingRow = slider(`${prefix}-full-width-side-padding`, _('Side Padding'),
        'simple-taskbar-side-padding-symbolic', 0, 64, [
            _('Space inside both ends of the full-width Dock'),
            _('Space inside both ends of the full-width taskbar'),
            _('Space inside both ends of the full-width panel'),
        ]);
    const highlightEdgeGapRow = slider(`${prefix}-highlight-edge-gap`, _('Highlight Edge Gap'),
        'view-fullscreen-symbolic', 0, 16, [
            _('Space between the highlight and the edges of the Dock'),
            _('Space between the highlight and the edges of the taskbar'),
            _('Space between the highlight and the edges of the panel'),
        ]);

    const maximized = addCardGroup(page, {title: _('When a Window Is Maximized')});
    const snapKey = `${prefix}-floating-snap-to-edge`;
    const snapRow = addIcon(createSwitchRow(settings, {
        key: snapKey,
        title: _('Snap to Screen Edge When Maximized'),
    }), 'window-maximize-symbolic');
    snapRow.tooltip_text = _('Close the floating gap for maximized windows and stretch full-length layouts to the screen edge');
    maximized.add(snapRow);
    const windowGapRow = addIcon(addSliderRow(maximized, settings, {
        key: `${prefix}-floating-window-gap`,
        title: _('Maximized Window Gap'),
        subtitle: '',
        lower: 0,
        upper: 32,
    }, connectSettings), 'window-restore-symbolic');
    bindBarTooltip(windowGapRow, settings, connectSettings, dock, [
        _('Distance between maximized windows and the floating Dock'),
        _('Distance between maximized windows and the floating taskbar'),
        _('Distance between maximized windows and the floating panel'),
    ]);

    const sync = () => {
        const dynamic = isDynamic();
        const floating = isFloating();
        const shaped = dynamic || floating;
        maxLengthRow.visible = dynamic;
        floatingGapRow.visible = floating;
        cornerRadiusRow.visible = shaped;
        sidePaddingRow.visible = shaped;
        fullWidthSidePaddingRow.visible = !shaped;
        highlightEdgeGapRow.visible = dynamic && highlightAvailable();
        maximized.group.visible = floating;
        const windowsAllowed = !settings.get_boolean(keys.autoHideKey) &&
            !settings.get_boolean(keys.dodgeKey);
        const reason = windowsAllowed ? '' : _('Needs Visibility set to Always Shown');
        setUnavailableReason(snapRow, reason);
        windowGapRow.visible = !settings.get_boolean(snapKey);
        setUnavailableReason(windowGapRow, reason);
    };
    for (const key of [...keys.watched, snapKey, keys.autoHideKey, keys.dodgeKey, 'default-gnome-panel'])
        connectSettings(settings, `changed::${key}`, sync);
    sync();
    return maximized.group;
}
