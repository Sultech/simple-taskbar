// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {BAR_PREVIEW_BACKDROP} from './barAppearancePreview.js';
import {bindPanelLabels, watchPanelLabels} from './panelLabels.js';
import {roundedRectangle, setColor} from './choiceCards.js';
import {addToggleButtons, alignSwitchColumn, createSwitchRow} from './preferencesWidgets.js';
import {trackPreviewPointer} from './featurePreview.js';
import {addSliderRow} from './sliderRow.js';
import {panelApplicationsEnabled} from '../shared/panelApplicationVisibility.js';

const EDGES = Object.freeze(['top', 'bottom', 'left', 'right']);
const PREVIEW_HEIGHT = 200;
const PREVIEW_SCREEN_WIDTH = 1280;
const FIT_LENGTH = 0.44;
const PREVIEW_REVEAL_DISTANCE = 10;
const WINDOW = [0.21, 0.21, 0.21];
const OTHER_BAR = [0.3, 0.3, 0.3];
export const PREVIEW_ICON_COLORS = [[0.21, 0.52, 0.89], [0.9, 0.38, 0], [0.2, 0.82, 0.48], [0.6, 0.6, 0.59]];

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

function barGeometry(settings, keys, shape, width, height) {
    const {position, horizontal, floating, dynamic, cornerRadius} = shape;
    const scale = width / PREVIEW_SCREEN_WIDTH;
    const thickness = Math.max(8, settings.get_int(keys.heightKey) * scale);
    const gap = floating ? Math.max(4, settings.get_int(`${keys.prefix}-floating-gap`) * scale) : 0;
    const span = horizontal ? width : height;
    const length = dynamic ? span * FIT_LENGTH : span - gap * 2;
    const offset = (span - length) / 2;
    const radius = Math.min(cornerRadius * scale, thickness / 2);
    if (horizontal) {
        const y = position === 'top' ? gap : height - thickness - gap;
        return {x: offset, y, width: length, height: thickness, radius, horizontal, position, floating, dynamic};
    }
    const x = position === 'left' ? gap : width - thickness - gap;
    return {x, y: offset, width: thickness, height: length, radius, horizontal, position, floating, dynamic};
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

function drawBarIcons(cr, bar, alignment) {
    const thickness = bar.horizontal ? bar.height : bar.width;
    const icon = thickness * 0.58;
    const spacing = icon * 0.5;
    const total = PREVIEW_ICON_COLORS.length * icon + (PREVIEW_ICON_COLORS.length - 1) * spacing;
    const length = bar.horizontal ? bar.width : bar.height;
    let offset = alignment === 'center' ? (length - total) / 2 : spacing * 2;
    for (const iconColor of PREVIEW_ICON_COLORS) {
        const x = bar.horizontal ? bar.x + offset : bar.x + (thickness - icon) / 2;
        const y = bar.horizontal ? bar.y + (thickness - icon) / 2 : bar.y + offset;
        roundedRectangle(cr, x, y, icon, icon, icon * 0.25);
        setColor(cr, iconColor);
        cr.fill();
        offset += icon + spacing;
    }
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
            drawSolidBar(cr, barGeometry(settings, dockKeys, barPreviewShape(settings, true), width, height), OTHER_BAR);
        const pointerReveal = (autoHide || dodging) && (autoHide || settings.get_boolean(visibility.pointerRevealKey)) &&
            pointerAtPreviewEdge(currentPointer(), shape.position, width, height);
        if ((!autoHide && !dodging) || pointerReveal) {
            const bar = barGeometry(settings, keys, shape, width, height);
            previewTheme.paint(cr, bar);
            if (dock || panelApplicationsEnabled(settings))
                drawBarIcons(cr, bar, iconAlignment(settings, keys));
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
        'taskbar-floating-gap',
        'taskbar-corner-radius',
        'app-alignment',
        'default-panel-window-app-alignment',
        'default-gnome-panel',
        'default-panel-show-running-windows',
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
    const slider = (key, title, iconName, lower, upper, tooltips, unit = 'px') => bindBarTooltip(addIcon(addSliderRow(size, settings, {
        key,
        title,
        subtitle: '',
        unit,
        lower,
        upper,
    }, connectSettings), iconName), settings, connectSettings, dock, tooltips);

    const maxLengthRow = slider(`${prefix}-max-length`,
        dock ? _('Maximum Dock Length') : _('Maximum Taskbar Length'),
        'object-flip-horizontal-symbolic', 1, 90, [
            _('Limit the Dock to this percentage of the monitor length'),
            _('Limit the taskbar to this percentage of the monitor length'),
            _('Limit the panel to this percentage of the monitor length'),
        ], '%');
    if (!dock)
        bindPanelLabels(settings, connectSettings, [[maxLengthRow, 'title', [_('Maximum Taskbar Length'), _('Maximum Panel Length')]]]);
    const floatingGapRow = slider(`${prefix}-floating-gap`, _('Floating Gap'), 'go-top-symbolic', 1, 32, [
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
