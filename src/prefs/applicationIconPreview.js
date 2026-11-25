// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Gtk from 'gi://Gtk';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {CLASSIC_HIGHLIGHT_SETTINGS, TASKBAR_HIGHLIGHT_STYLE} from '../shared/classicHighlightSettings.js';
import {panelApplicationAlignment} from '../shared/panelModeSettings.js';
import {positionIsVertical} from '../shared/panelPositionUtils.js';
import {
    defaultPanelWindowMaxEdgePadding,
    defaultPanelWindowMaxIconSize,
    MAX_ICON_EDGE_PADDING,
    MAX_ICON_SIZE,
} from '../shared/panelSizing.js';
import {roundedRectangle, setColor} from './choiceCards.js';
import {BAR_PREVIEW_BACKDROP} from './barAppearancePreview.js';
import {barPreviewShape} from './panelShapeRows.js';

const ICON_COLORS = [[0.16, 0.47, 0.84], [0.86, 0.37, 0.13], [0.22, 0.64, 0.45]];
const WHITE = [1, 1, 1];
const DARK = [0.1, 0.11, 0.14];
const STRIP_INSET = 12;
const VERTICAL_PREVIEW_HEIGHT = 180;
const HORIZONTAL_SCALE_LIMIT = (VERTICAL_PREVIEW_HEIGHT - 2 * STRIP_INSET) / (MAX_ICON_SIZE + 2 * MAX_ICON_EDGE_PADDING);
const PREVIEW_ICON_GAP = 4;

function previewIconMetrics(settings) {
    const iconLimit = settings.isDefaultPanelWindows ? defaultPanelWindowMaxIconSize(settings) : MAX_ICON_SIZE;
    const paddingLimit = settings.isDefaultPanelWindows ? defaultPanelWindowMaxEdgePadding(settings) : MAX_ICON_EDGE_PADDING;
    const icon = Math.min(settings.get_int('icon-size'), iconLimit);
    const padding = Math.min(settings.get_int('icon-edge-padding'), paddingLimit);
    return {icon, thickness: icon + 2 * padding};
}

function previewGeometry(settings, positionKey, width, height) {
    const shape = barPreviewShape(settings, positionKey === 'dock-position');
    const vertical = !shape.horizontal;
    const span = vertical ? height : width;
    const available = Math.max(0, span - 2 * STRIP_INSET);
    const crossSpan = vertical ? width : height;
    const metrics = previewIconMetrics(settings);
    const scale = Math.min(vertical ? 1.25 : HORIZONTAL_SCALE_LIMIT,
        available / (ICON_COLORS.length * (MAX_ICON_SIZE + 16) + 30),
        Math.max(0, crossSpan - 2 * STRIP_INSET) / metrics.thickness);
    const icon = metrics.icon * scale;
    const spacing = (settings.get_int('icon-spacing') + PREVIEW_ICON_GAP) * scale;
    const thickness = metrics.thickness * scale + STRIP_INSET;
    const length = ICON_COLORS.length * icon + (ICON_COLORS.length - 1) * spacing;
    const centered = positionKey === 'dock-position' && !settings.get_boolean('dock-panel-mode') ||
        panelApplicationAlignment(settings) === 'center';
    const start = centered ? (available - length) / 2 : 8;
    const x = vertical ? (width - thickness) / 2 : STRIP_INSET;
    const y = vertical ? STRIP_INSET : (height - thickness) / 2;
    const cross = (thickness - icon) / 2;
    const icons = ICON_COLORS.map((color, index) => {
        const along = start + index * (icon + spacing);
        return {x: x + (vertical ? cross : along), y: y + (vertical ? along : cross), size: icon, color};
    });
    return {
        ...shape, x, y, width: vertical ? thickness : available, height: vertical ? available : thickness,
        radius: Math.min(shape.cornerRadius * scale, thickness / 2),
        icons,
    };
}

function paintHighlight(cr, {x, y, size}, classic, light) {
    const inset = Math.max(1, Math.min(4, size / 10));
    const radius = classic ? 3 : size * 0.22 + inset;
    roundedRectangle(cr, x - inset, y - inset, size + 2 * inset, size + 2 * inset, radius);
    setColor(cr, light ? DARK : WHITE, classic ? 0.24 : 0.13);
    if (classic) {
        cr.fill();
    } else {
        cr.fillPreserve();
        setColor(cr, light ? DARK : WHITE, 0.3);
        cr.setLineWidth(1);
        cr.stroke();
    }
}

function paintIcon(cr, {x, y, size, color}, index) {
    roundedRectangle(cr, x, y, size, size, size * 0.22);
    setColor(cr, color);
    cr.fill();
    setColor(cr, WHITE, 0.92);
    if (index === 0) {
        roundedRectangle(cr, x + size * 0.23, y + size * 0.34, size * 0.54, size * 0.37, size * 0.08);
        cr.rectangle(x + size * 0.28, y + size * 0.27, size * 0.21, size * 0.11);
    } else if (index === 1) {
        cr.moveTo(x + size * 0.38, y + size * 0.25);
        cr.lineTo(x + size * 0.73, y + size * 0.5);
        cr.lineTo(x + size * 0.38, y + size * 0.75);
        cr.closePath();
    } else {
        cr.arc(x + size / 2, y + size / 2, size * 0.22, 0, 2 * Math.PI);
    }
    cr.fill();
}

export function addApplicationIconPreview(page, settings, connectSettings, positionKey, previewTheme) {
    const group = page.addGroup({});
    const area = new Gtk.DrawingArea({
        hexpand: true,
        accessible_role: Gtk.AccessibleRole.IMG,
    });
    area.update_property([Gtk.AccessibleProperty.LABEL], [_('Preview of application icons')]);
    let pointer = null;
    const motion = new Gtk.EventControllerMotion();
    const redraw = () => area.queue_draw();
    motion.connect('motion', (_controller, x, y) => {
        pointer = {x, y};
        redraw();
    });
    motion.connect('leave', () => {
        pointer = null;
        redraw();
    });
    area.add_controller(motion);

    area.set_draw_func((_area, cr, width, height) => {
        const preview = previewGeometry(settings, positionKey, width, height);
        const light = previewTheme.isLight();
        const classic = settings.get_string('taskbar-highlight-style') === TASKBAR_HIGHLIGHT_STYLE.CLASSIC;
        roundedRectangle(cr, preview.x, preview.y, preview.width, preview.height, preview.radius);
        setColor(cr, BAR_PREVIEW_BACKDROP);
        cr.fillPreserve();
        cr.clip();
        previewTheme.paint(cr, preview);
        const highlight = pointer
            ? preview.icons.findIndex(({x, y, size}) =>
                pointer.x >= x && pointer.x <= x + size && pointer.y >= y && pointer.y <= y + size)
            : 1;
        const highlightEnabled = !classic || settings.get_boolean(
            pointer ? CLASSIC_HIGHLIGHT_SETTINGS.hoverEnabled : CLASSIC_HIGHLIGHT_SETTINGS.focusEnabled
        );
        if (highlight >= 0 && highlightEnabled)
            paintHighlight(cr, preview.icons[highlight], classic, light);
        for (const [index, icon] of preview.icons.entries())
            paintIcon(cr, icon, index);
        cr.$dispose();
    });
    group.add(area);
    const syncPreview = () => {
        const vertical = positionIsVertical(settings.get_string(positionKey));
        const {thickness} = previewIconMetrics(settings);
        area.content_height = vertical
            ? VERTICAL_PREVIEW_HEIGHT
            : Math.max(64, Math.ceil(thickness * HORIZONTAL_SCALE_LIMIT) + 2 * STRIP_INSET);
        redraw();
    };
    for (const key of [
        positionKey, 'app-alignment', 'icon-size', 'icon-spacing', 'icon-edge-padding', 'panel-height',
        'dock-panel-mode', 'taskbar-dynamic', 'default-gnome-panel', 'dock-mode', 'windows-xp-theme-enabled',
        'taskbar-highlight-style', CLASSIC_HIGHLIGHT_SETTINGS.hoverEnabled, CLASSIC_HIGHLIGHT_SETTINGS.focusEnabled,
        ...(positionKey === 'dock-position'
            ? ['dock-floating', 'dock-panel-mode-floating', 'dock-corner-radius']
            : ['taskbar-floating', 'taskbar-dynamic-floating', 'taskbar-corner-radius']),
    ])
        connectSettings(settings, `changed::${key}`, syncPreview);
    previewTheme.watch(redraw);
    syncPreview();
    return group;
}
