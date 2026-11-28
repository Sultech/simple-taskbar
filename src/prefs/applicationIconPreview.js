// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Gtk from 'gi://Gtk';
import Gdk from 'gi://Gdk';
import Cairo from 'cairo';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {CLASSIC_HIGHLIGHT_SETTINGS, HIGHLIGHT_LENGTH_SETTING_KEYS, HIGHLIGHT_SIZE_SETTING_KEYS, TASKBAR_HIGHLIGHT_SETTING_KEYS, TASKBAR_HIGHLIGHT_STYLE}
    from '../shared/classicHighlightSettings.js';
import {NOTIFICATION_BADGE_SETTING_KEYS, PROGRESS_BAR_SETTING_KEYS} from '../shared/iconOverlaySettings.js';
import {panelApplicationAlignment} from '../shared/panelModeSettings.js';
import {positionIsVertical} from '../shared/panelPositionUtils.js';
import {
    defaultPanelWindowMaxIconSize,
    MAX_ICON_EDGE_PADDING,
    MAX_ICON_SIZE,
    taskbarIconButtonWidth,
    iconEdgeReserve,
    taskbarGlassCrossRect,
    taskbarHighlightLength,
    taskbarVerticalItemExtent,
} from '../shared/panelSizing.js';
import {RUNNING_INDICATOR_RESERVE_SETTING_KEYS, runningIndicatorLeftReserve, runningIndicatorRightReserve,
    runningIndicatorHorizontalOffset, runningIndicatorVerticalOffset} from '../shared/runningIndicatorSettings.js';
import {roundedRectangle, setColor} from './choiceCards.js';
import {paintNotificationBadge, paintProgressBar} from './applicationIconOverlayPreview.js';
import {BAR_PREVIEW_BACKDROP, previewBarThickness, previewSizingSettings, previewStripCornerRadius} from './barAppearancePreview.js';
import {trackPreviewPointer} from './featurePreview.js';
import {barPreviewShape} from './panelShapeRows.js';
import {PREVIEW_APP_ICONS, createPreviewIconLookup, paintPreviewIcon, sampleIconColor} from './previewIcons.js';

const SAMPLE_ICONS = [PREVIEW_APP_ICONS.editor, PREVIEW_APP_ICONS.files, PREVIEW_APP_ICONS.mail];
const PROGRESS_ICON = 1;
const BADGE_ICON = 2;
const STRIP_INSET = 12;
const VERTICAL_PREVIEW_HEIGHT = 180;
const PREVIEW_SCALE_LIMIT = (VERTICAL_PREVIEW_HEIGHT - 2 * STRIP_INSET) / (MAX_ICON_SIZE + 2 * MAX_ICON_EDGE_PADDING);
const PREVIEW_BUTTON_PADDING = 4;

function previewIconMetrics(settings, dock) {
    const sizing = previewSizingSettings(settings, dock);
    const iconLimit = settings.isDefaultPanelWindows ? defaultPanelWindowMaxIconSize(settings) : MAX_ICON_SIZE;
    const thickness = previewBarThickness(settings, dock);
    const icon = Math.min(settings.get_int('icon-size'), iconLimit, thickness - iconEdgeReserve(sizing));
    const position = settings.get_string('running-indicator-position');
    const along = positionIsVertical(sizing.get_string('panel-position'))
        ? taskbarVerticalItemExtent(sizing, icon, position)
        : taskbarIconButtonWidth(icon) + runningIndicatorLeftReserve(sizing, position) + runningIndicatorRightReserve(sizing, position);
    const [crossOffset, crossExtent] = taskbarGlassCrossRect(sizing, thickness, icon);
    return {icon, thickness, along: Math.max(along, taskbarHighlightLength(sizing, icon)), crossOffset, crossExtent,
        iconOffset: positionIsVertical(sizing.get_string('panel-position'))
            ? runningIndicatorVerticalOffset(sizing, position) : runningIndicatorHorizontalOffset(sizing, position)};
}

function previewGeometry(settings, positionKey, width, height) {
    const dock = positionKey === 'dock-position';
    const shape = barPreviewShape(settings, dock);
    const vertical = !shape.horizontal;
    const span = vertical ? height : width;
    const available = span - 2 * STRIP_INSET;
    const crossSpan = vertical ? width : height;
    const metrics = previewIconMetrics(settings, dock);
    const spacing = Math.max(0, settings.get_int('icon-spacing'));
    const runLength = SAMPLE_ICONS.length * metrics.along + (SAMPLE_ICONS.length - 1) * spacing;
    const scale = Math.min(PREVIEW_SCALE_LIMIT, (available - 2 * STRIP_INSET) / runLength,
        (crossSpan - 2 * STRIP_INSET) / metrics.thickness);
    const icon = metrics.icon * scale;
    const thickness = metrics.thickness * scale;
    const length = shape.dynamic ? Math.min(available, runLength * scale + 2 * STRIP_INSET) : available;
    const centered = shape.dynamic || panelApplicationAlignment(settings) === 'center';
    const start = centered ? (length - runLength * scale) / 2 : STRIP_INSET;
    const x = vertical ? (width - thickness) / 2 : (width - length) / 2;
    const y = vertical ? (height - length) / 2 : (height - thickness) / 2;
    const cross = (thickness - icon) / 2;
    const icons = SAMPLE_ICONS.map((_sample, index) => {
        const along = start + index * (metrics.along + spacing) * scale;
        const iconAlong = along + (metrics.along - metrics.icon) * scale / 2 + metrics.iconOffset * scale;
        const highlight = vertical
            ? {x: x + metrics.crossOffset * scale, y: y + along, width: metrics.crossExtent * scale, height: metrics.along * scale}
            : {x: x + along, y: y + metrics.crossOffset * scale, width: metrics.along * scale, height: metrics.crossExtent * scale};
        return {x: x + (vertical ? cross : iconAlong), y: y + (vertical ? iconAlong : cross), size: icon, highlight};
    });
    return {
        ...shape, x, y, width: vertical ? thickness : length, height: vertical ? length : thickness, scale,
        radius: Math.min(previewStripCornerRadius(shape, dock, scale), thickness / 2, length / 2),
        icons,
    };
}

function paintHighlight(cr, box, settings, {classic, light, radius, vertical, focused, hovered, pressed, iconColor}) {
    roundedRectangle(cr, box.x, box.y, box.width, box.height, Math.min(radius, box.width / 2, box.height / 2));
    if (classic) {
        const key = focused ? CLASSIC_HIGHLIGHT_SETTINGS.focusColor
            : pressed ? CLASSIC_HIGHLIGHT_SETTINGS.pressedColor : CLASSIC_HIGHLIGHT_SETTINGS.hoverColor;
        const defaultColor = focused ? (light ? '#4a505c' : '#eeeeee')
            : light ? `rgba(0,0,0,${pressed ? 0.17 : 0.09})` : `rgba(238,238,236,${pressed ? 0.18 : 0.1})`;
        const value = focused && settings.get_boolean(CLASSIC_HIGHLIGHT_SETTINGS.focusDominant) && iconColor
            ? iconColor : settings.get_user_value(key) ? settings.get_string(key) : defaultColor;
        const color = new Gdk.RGBA();
        color.parse(value);
        const opacity = focused ? settings.get_int(CLASSIC_HIGHLIGHT_SETTINGS.focusOpacity) / 100 : 1;
        setColor(cr, [color.red, color.green, color.blue], color.alpha * opacity);
        cr.fill();
        return;
    }
    const [top, bottom, border] = focused
        ? hovered ? [0.34, 0.18, 0.28] : [0.28, 0.12, 0.22]
        : [0.16, 0.09, 0.12];
    const gradient = vertical
        ? new Cairo.LinearGradient(box.x, 0, box.x + box.width, 0)
        : new Cairo.LinearGradient(0, box.y, 0, box.y + box.height);
    gradient.addColorStopRGBA(0, 1, 1, 1, top);
    gradient.addColorStopRGBA(1, 1, 1, 1, bottom);
    cr.setSource(gradient);
    cr.fillPreserve();
    setColor(cr, [1, 1, 1], border);
    cr.setLineWidth(1);
    cr.stroke();
}

function hoveredIcon(icons, pointer, padding) {
    if (!pointer)
        return -1;

    return icons.findIndex(({x, y, size}) =>
        pointer.x >= x - padding && pointer.x <= x + size + padding &&
        pointer.y >= y - padding && pointer.y <= y + size + padding);
}

export function addApplicationIconPreview(page, settings, connectSettings, positionKey, previewTheme) {
    const group = page.addGroup({});
    const area = new Gtk.DrawingArea({
        hexpand: true,
        accessible_role: Gtk.AccessibleRole.IMG,
    });
    area.update_property([Gtk.AccessibleProperty.LABEL], [_('Preview of application icons')]);
    group.add(area);
    const lookupIcon = createPreviewIconLookup(area, connectSettings);
    const iconColors = new WeakMap();
    const iconColor = image => {
        if (!iconColors.has(image))
            iconColors.set(image, sampleIconColor(image));
        return iconColors.get(image);
    };
    const redraw = () => area.queue_draw();
    const currentPointer = trackPreviewPointer(area);
    let pressed = false;
    const click = new Gtk.GestureClick();
    click.connect('pressed', () => {
        pressed = true;
        redraw();
    });
    const release = () => {
        pressed = false;
        redraw();
    };
    click.connect('released', release);
    click.connect('cancel', release);
    area.add_controller(click);

    area.set_draw_func((_area, cr, width, height) => {
        const pointer = currentPointer();
        const preview = previewGeometry(settings, positionKey, width, height);
        if (preview.scale <= 0) {
            cr.$dispose();
            return;
        }
        const light = previewTheme.isLight();
        const classic = settings.get_string('taskbar-highlight-style') === TASKBAR_HIGHLIGHT_STYLE.CLASSIC;
        const images = preview.icons.map((icon, index) => lookupIcon(SAMPLE_ICONS[index], icon.size));
        cr.save();
        roundedRectangle(cr, preview.x, preview.y, preview.width, preview.height, preview.radius);
        setColor(cr, BAR_PREVIEW_BACKDROP);
        cr.fillPreserve();
        cr.clip();
        previewTheme.paint(cr, preview);
        const highlightStyle = {
            classic,
            light,
            radius: settings.get_int(CLASSIC_HIGHLIGHT_SETTINGS.borderRadius) * preview.scale,
            vertical: !preview.horizontal,
        };
        const hovered = hoveredIcon(preview.icons, pointer, PREVIEW_BUTTON_PADDING * preview.scale);
        for (const [index, icon] of preview.icons.entries()) {
            const focused = index === PROGRESS_ICON && settings.get_boolean(CLASSIC_HIGHLIGHT_SETTINGS.focusEnabled);
            const hover = index === hovered && settings.get_boolean(CLASSIC_HIGHLIGHT_SETTINGS.hoverEnabled);
            if (classic) {
                if (focused)
                    paintHighlight(cr, icon.highlight, settings, {...highlightStyle, focused: true, iconColor: iconColor(images[index])});
                if (hover)
                    paintHighlight(cr, icon.highlight, settings, {...highlightStyle, focused: false, pressed});
            } else if (focused || hover) {
                paintHighlight(cr, icon.highlight, settings, {...highlightStyle, focused, hovered: hover});
            }
        }
        cr.restore();
        for (const [index, icon] of preview.icons.entries())
            paintPreviewIcon(cr, images[index], icon);
        if (settings.get_boolean('show-progress-bars')) {
            paintProgressBar(cr, settings, preview.icons[PROGRESS_ICON], preview.scale, iconColor(images[PROGRESS_ICON]));
        }
        if (settings.get_boolean('show-notification-badges'))
            paintNotificationBadge(cr, settings, preview.icons[BADGE_ICON], preview.scale);
        cr.$dispose();
    });
    const syncPreview = () => {
        const vertical = positionIsVertical(settings.get_string(positionKey));
        const {thickness} = previewIconMetrics(settings, positionKey === 'dock-position');
        area.content_height = vertical
            ? VERTICAL_PREVIEW_HEIGHT
            : Math.max(64, Math.ceil(thickness * PREVIEW_SCALE_LIMIT) + 2 * STRIP_INSET);
        redraw();
    };
    for (const key of [
        positionKey, 'app-alignment', 'icon-size', 'icon-spacing', 'icon-edge-padding', 'panel-height',
        'dock-panel-mode', 'taskbar-dynamic', 'default-gnome-panel', 'dock-mode', 'windows-xp-theme-enabled',
        ...TASKBAR_HIGHLIGHT_SETTING_KEYS, ...HIGHLIGHT_SIZE_SETTING_KEYS,
        ...(settings.isDefaultPanelWindows ? [] : HIGHLIGHT_LENGTH_SETTING_KEYS),
        'running-indicator-position', ...RUNNING_INDICATOR_RESERVE_SETTING_KEYS,
        'panel-height-follow-icon-size', 'dock-panel-height', 'dock-panel-height-follow-icon-size',
        'taskbar-highlight-edge-gap', 'dock-highlight-edge-gap', 'combine-app-buttons-mode', 'hide-app-labels',
        'default-panel-show-running-windows',
        ...(positionKey === 'dock-position'
            ? ['dock-floating', 'dock-panel-mode-floating', 'dock-corner-radius']
            : ['taskbar-floating', 'taskbar-dynamic-floating', 'taskbar-corner-radius']),
    ])
        connectSettings(settings, `changed::${key}`, syncPreview);
    for (const key of [
        'show-progress-bars', ...PROGRESS_BAR_SETTING_KEYS,
        'show-notification-badges', ...NOTIFICATION_BADGE_SETTING_KEYS,
        'custom-indicator-colors-enabled', 'match-icon-color', 'focused-indicator-color',
    ])
        connectSettings(settings, `changed::${key}`, redraw);
    previewTheme.watch(redraw);
    syncPreview();
    return group;
}
