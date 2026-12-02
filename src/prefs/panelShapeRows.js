// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {BAR_PREVIEW_BACKDROP, previewBarThickness} from './barAppearancePreview.js';
import {bindPanelLabels, watchPanelLabels} from './panelLabels.js';
import {roundedRectangle, setColor} from './choiceCards.js';
import {addToggleButtons, alignSwitchColumn, createSwitchRow} from './preferencesWidgets.js';
import {trackPreviewPointer} from './featurePreview.js';
import {drawItemGroups} from './panelItemsPreview.js';
import {PREVIEW_APP_ICONS, createPreviewIconLookup, paintPreviewIcon} from './previewIcons.js';
import {addSliderRow} from './sliderRow.js';
import {panelApplicationsEnabled} from '../shared/panelApplicationVisibility.js';
import {positionIsVertical} from '../shared/panelPositionUtils.js';
import {iconEdgeReserve, taskbarIconButtonWidth} from '../shared/panelSizing.js';

const EDGES = Object.freeze(['top', 'bottom', 'left', 'right']);
const PREVIEW_HEIGHT = 200;
const PREVIEW_SCREEN_WIDTH = 1280;
const FIT_LENGTH = 0.44;
const PREVIEW_REVEAL_DISTANCE = 10;
const WINDOW = [0.21, 0.21, 0.21];
const OTHER_BAR = [0.3, 0.3, 0.3];
export const PREVIEW_ICON_COLORS = [[0.21, 0.52, 0.89], [0.9, 0.38, 0], [0.2, 0.82, 0.48], [0.6, 0.6, 0.59]];
const BAR_PREVIEW_APPS = [PREVIEW_APP_ICONS.files, PREVIEW_APP_ICONS.browser, PREVIEW_APP_ICONS.mail, PREVIEW_APP_ICONS.editor];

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

export function addCardGroup(page, params = {}) {
    const group = page.addGroup(params);
    const list = new Gtk.ListBox({
        selection_mode: Gtk.SelectionMode.NONE,
        css_classes: ['boxed-list-separate'],
    });
    group.add(list);
    return {group, ...alignSwitchColumn(row => list.append(row), row => list.remove(row))};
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

function realIconMetrics(settings, realThickness) {
    const iconSize = Math.min(settings.get_int('icon-size'), realThickness - iconEdgeReserve(settings));
    const buttonPadding = taskbarIconButtonWidth(iconSize) - iconSize;
    return {
        iconRatio: iconSize / realThickness,
        iconSpacing: (buttonPadding + Math.max(0, settings.get_int('icon-spacing'))) / realThickness,
    };
}

function barGeometry(settings, keys, shape, width, height, area = {x: 0, y: 0, width, height}) {
    const {position, horizontal, floating, dynamic, cornerRadius} = shape;
    const dock = keys.prefix === 'dock';
    const scale = width / PREVIEW_SCREEN_WIDTH;
    const realThickness = previewBarThickness(settings, dock);
    const thickness = Math.max(8, realThickness * scale);
    const {iconRatio, iconSpacing} = realIconMetrics(settings, realThickness);
    const gap = floating ? Math.max(4, settings.get_int(`${keys.prefix}-floating-gap`) * scale) : 0;
    const span = horizontal ? area.width : area.height;
    const fitLength = () => {
        const icon = thickness * iconRatio;
        const spacing = thickness * iconSpacing;
        const contents = BAR_PREVIEW_APPS.length * icon + (BAR_PREVIEW_APPS.length - 1) * spacing;
        const maximum = span * settings.get_int(`${keys.prefix}-max-length`) / 100;
        return Math.min(span - gap * 2, maximum, contents + spacing + 2 * settings.get_int(`${keys.prefix}-side-padding`) * scale);
    };
    const length = !dynamic ? span - gap * 2 : dock ? fitLength() : span * FIT_LENGTH;
    const offset = (span - length) / 2;
    const radius = Math.min(cornerRadius * scale, thickness / 2);
    const metrics = {iconRatio, iconSpacing};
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

function iconAlignment(settings, keys) {
    if (keys.isDynamic(settings))
        return 'center';
    const key = keys.prefix === 'taskbar' && settings.get_boolean('default-gnome-panel')
        ? 'default-panel-window-app-alignment'
        : 'app-alignment';
    return settings.get_string(key);
}

function drawSolidBar(cr, bar, color) {
    roundedRectangle(cr, bar.x, bar.y, bar.width, bar.height, bar.radius);
    setColor(cr, color);
    cr.fill();
}

function drawBarIcons(cr, bar, alignment, lookupIcon) {
    const length = bar.horizontal ? bar.width : bar.height;
    const rest = barItemMetrics(bar);
    const needed = BAR_PREVIEW_APPS.length * rest.icon + (BAR_PREVIEW_APPS.length + 3) * rest.appSpacing;
    const {thickness, icon, appSpacing: spacing} = barItemMetrics(shrinkItemsToLength(bar, needed, length));
    const total = BAR_PREVIEW_APPS.length * icon + (BAR_PREVIEW_APPS.length - 1) * spacing;
    let offset = alignment === 'center' ? (length - total) / 2 : spacing * 2;
    for (const app of BAR_PREVIEW_APPS) {
        const x = bar.horizontal ? bar.x + offset : bar.x + (thickness - icon) / 2;
        const y = bar.horizontal ? bar.y + (thickness - icon) / 2 : bar.y + offset;
        paintPreviewIcon(cr, lookupIcon(app, icon), {x, y, size: icon});
        offset += icon + spacing;
    }
}

function barItemGlyphs(cr, {icon, thickness, appSpacing}, color, lookupIcon = null, rotation = 0) {
    const fill = (x, y, width, height, radius = 0) => {
        roundedRectangle(cr, x, y, width, height, radius);
        setColor(cr, color);
        cr.fill();
    };
    const glyph = (width, paint) => ({width, paint});
    return {
        'start-button': glyph(icon * 0.8, x => {
            const tile = icon * 0.36;
            for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]])
                fill(x + dx * icon * 0.44, -icon * 0.4 + dy * icon * 0.44, tile, tile, tile * 0.25);
        }),
        'activities': glyph(icon * 1.3, x => {
            fill(x, -icon * 0.12, icon * 0.8, icon * 0.24, icon * 0.12);
            fill(x + icon * 1.0, -icon * 0.12, icon * 0.24, icon * 0.24, icon * 0.12);
        }),
        'applications': glyph(BAR_PREVIEW_APPS.length * icon + (BAR_PREVIEW_APPS.length - 1) * appSpacing, x => {
            BAR_PREVIEW_APPS.forEach((app, index) => {
                cr.save();
                cr.translate(x + index * (icon + appSpacing) + icon / 2, 0);
                cr.rotate(-rotation);
                paintPreviewIcon(cr, lookupIcon(app, icon), {x: -icon / 2, y: -icon / 2, size: icon});
                cr.restore();
            });
        }),
        'focused-app': glyph(icon * 3.2, x => {
            fill(x, -icon * 0.35, icon * 0.7, icon * 0.7, icon * 0.18);
            fill(x + icon * 0.95, -icon * 0.12, icon * 2.25, icon * 0.24, icon * 0.12);
        }),
        'folder-menu': glyph(icon * 0.8, x => {
            fill(x, -icon * 0.36, icon * 0.36, icon * 0.16, icon * 0.06);
            fill(x, -icon * 0.26, icon * 0.8, icon * 0.6, icon * 0.1);
        }),
        'tray-overflow': glyph(icon * 0.5, x => {
            cr.setLineWidth(Math.max(1, icon * 0.12));
            cr.moveTo(x, icon * 0.12);
            cr.lineTo(x + icon * 0.25, -icon * 0.12);
            cr.lineTo(x + icon * 0.5, icon * 0.12);
            setColor(cr, color);
            cr.stroke();
        }),
        'system-menu': glyph(icon * 1.6, x => {
            for (let index = 0; index < 3; index++) {
                cr.arc(x + icon * (0.15 + index * 0.65), 0, icon * 0.15, 0, Math.PI * 2);
                setColor(cr, color);
                cr.fill();
            }
        }),
        'clock': glyph(icon * 1.5, x => fill(x, -icon * 0.14, icon * 1.5, icon * 0.28, icon * 0.14)),
        'show-desktop': glyph(Math.max(1, icon * 0.1), x =>
            fill(x, -thickness * 0.3, Math.max(1, icon * 0.1), thickness * 0.6)),
    };
}

function barItemMetrics(bar) {
    const thickness = bar.horizontal ? bar.height : bar.width;
    const icon = thickness * bar.iconRatio;
    const appSpacing = thickness * bar.iconSpacing;
    return {thickness, icon, appSpacing, gap: appSpacing, edge: icon * 0.5};
}

function itemRowLength(cr, bar, items, dynamic) {
    const metrics = barItemMetrics(bar);
    const glyphs = barItemGlyphs(cr, metrics, null);
    const groups = dynamic
        ? [[...items.left, ...items.center, ...items.right]]
        : [items.left, items.center, items.right].filter(group => group.length > 0);
    const ids = groups.flat();
    const widths = ids.reduce((total, id) => total + glyphs[id].width, 0);
    return widths + Math.max(0, ids.length - 1) * metrics.gap + Math.max(0, groups.length - 1) * metrics.gap + metrics.edge * 2;
}

function shrinkItemsToLength(bar, needed, length) {
    const shrink = Math.min(1, length / needed);
    return {...bar, iconRatio: bar.iconRatio * shrink, iconSpacing: bar.iconSpacing * shrink};
}

function fitBarToItems(cr, bar, items, width, height, maxFraction) {
    const content = itemRowLength(cr, bar, items, true);
    const maxLength = (bar.horizontal ? width : height) * maxFraction;
    const length = Math.min(content, maxLength);
    const fitted = shrinkItemsToLength(bar, content, maxLength);
    return bar.horizontal
        ? {...fitted, x: (width - length) / 2, width: length}
        : {...fitted, y: (height - length) / 2, height: length};
}

function drawBarItems(cr, bar, items, dynamic, color, lookupIcon) {
    const length = bar.horizontal ? bar.width : bar.height;
    const metrics = barItemMetrics(shrinkItemsToLength(bar, itemRowLength(cr, bar, items, dynamic), length));
    const {thickness, gap, edge} = metrics;
    const glyphs = barItemGlyphs(cr, metrics, color, lookupIcon, bar.horizontal ? 0 : Math.PI / 2);
    cr.save();
    roundedRectangle(cr, bar.x, bar.y, bar.width, bar.height, bar.radius);
    cr.clip();
    if (bar.horizontal) {
        cr.translate(bar.x, bar.y + thickness / 2);
    } else {
        cr.translate(bar.x + thickness / 2, bar.y);
        cr.rotate(Math.PI / 2);
    }
    drawItemGroups(glyphs, items, {length, edge, gap, centered: dynamic}, (id, x) => glyphs[id].paint(x));
    cr.restore();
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
    const area = new Gtk.DrawingArea({
        content_height: PREVIEW_HEIGHT,
        hexpand: true,
        accessible_role: Gtk.AccessibleRole.IMG,
    });
    const setPreviewLabel = title => area.update_property([Gtk.AccessibleProperty.LABEL], [title]);
    if (dock)
        setPreviewLabel(_('Preview of the Dock'));
    else
        watchPanelLabels(settings, connectSettings, panel => setPreviewLabel(panel ? _('Preview of the panel') : _('Preview of the taskbar')));
    group.add(area);
    const redraw = () => area.queue_draw();
    const currentPointer = visibility ? trackPreviewPointer(area) : () => null;
    const lookupIcon = createPreviewIconLookup(area, connectSettings);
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
        roundedRectangle(cr, windowX, windowY, width * 0.5, height * 0.52, 8);
        setColor(cr, WINDOW);
        cr.fill();
        if (dock)
            drawSolidBar(cr, barGeometry(settings, panelKeys, barPreviewShape(settings, false), width, height), OTHER_BAR);
        else if (settings.get_boolean('dock-mode'))
            drawSolidBar(cr, barGeometry(settings, dockKeys, barPreviewShape(settings, true), width, height, dockWorkArea(settings, width, height)), OTHER_BAR);
        const pointerReveal = (autoHide || dodging) && (autoHide || settings.get_boolean(visibility.pointerRevealKey)) &&
            pointerAtPreviewEdge(currentPointer(), shape.position, width, height);
        if ((!autoHide && !dodging) || pointerReveal) {
            const items = dock ? null : previewTheme.items();
            let bar = barGeometry(settings, keys, shape, width, height, dock ? dockWorkArea(settings, width, height) : undefined);
            if (items && shape.dynamic)
                bar = fitBarToItems(cr, bar, items, width, height, settings.get_int(`${keys.prefix}-max-length`) / 100);
            previewTheme.paint(cr, bar);
            if (items)
                drawBarItems(cr, bar, items, shape.dynamic, previewTheme.isLight() ? [0.12, 0.13, 0.16] : [1, 1, 1], lookupIcon);
            else if (dock || panelApplicationsEnabled(settings))
                drawBarIcons(cr, bar, iconAlignment(settings, keys), lookupIcon);
        }
        cr.$dispose();
    });
    for (const key of new Set([
        ...keys.watched,
        ...panelKeys.watched,
        keys.positionKey,
        keys.heightKey,
        panelKeys.positionKey,
        panelKeys.heightKey,
        `${keys.prefix}-floating-gap`,
        `${keys.prefix}-corner-radius`,
        `${keys.prefix}-max-length`,
        'taskbar-floating-gap',
        'taskbar-corner-radius',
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
        ...dockKeys.watched,
        dockKeys.positionKey,
        dockKeys.heightKey,
        'dock-floating-gap',
        'dock-corner-radius',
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
    const layout = addCardGroup(page);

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

    const size = addCardGroup(page);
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
        dock ? _('Maximum Dock Length') : _('Maximum Taskbar Length'),
        position => positionIsVertical(position) ? 'object-flip-vertical-symbolic' : 'object-flip-horizontal-symbolic', 1, 90, [
            _('Limit the Dock to this percentage of the monitor length'),
            _('Limit the taskbar to this percentage of the monitor length'),
            _('Limit the panel to this percentage of the monitor length'),
        ], '%');
    if (!dock)
        bindPanelLabels(settings, connectSettings, [[maxLengthRow, 'title', [_('Maximum Taskbar Length'), _('Maximum Panel Length')]]]);
    const floatingGapRow = slider(`${prefix}-floating-gap`, _('Floating Gap'), position => FLOATING_GAP_ICONS[position], 1, 32, [
        _('Distance between the floating Dock and the screen edge'),
        _('Distance between the floating taskbar and the screen edge'),
        _('Distance between the floating panel and the screen edge'),
    ]);
    const cornerRadiusRow = slider(`${prefix}-corner-radius`,
        dock ? _('Dock Corner Radius') : _('Corner Radius'), 'simple-taskbar-corner-radius-symbolic', 0, 64, [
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
        snapRow.sensitive = windowsAllowed;
        snapRow.tooltip_text = windowsAllowed
            ? _('Close the floating gap for maximized windows; full-length bars also expand to the screen edge')
            : _('Unavailable while auto-hide or dodge windows is enabled');
        windowGapRow.visible = !settings.get_boolean(snapKey);
        windowGapRow.sensitive = windowsAllowed;
    };
    for (const key of [...keys.watched, snapKey, keys.autoHideKey, keys.dodgeKey, 'default-gnome-panel'])
        connectSettings(settings, `changed::${key}`, sync);
    sync();
    return maximized.group;
}
