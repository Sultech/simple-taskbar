// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech


import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {
    MAX_RUNNING_INDICATORS,
    RUNNING_INDICATOR_APPEARANCE_KEYS,
    drawRunningIndicatorMarks,
    runningIndicatorFillsLength,
    runningIndicatorPositionIsHorizontal,
} from '../shared/runningIndicatorSettings.js';
import {parseColor, roundedRectangle, setColor} from './choiceCards.js';
import {addFeaturePreview} from './featurePreview.js';
import {PREVIEW_APP_ICONS, paintPreviewIcon, sampleIconColor} from './previewIcons.js';
import {taskbarGlassCrossRect, taskbarIconButtonWidth} from '../shared/panelSizing.js';
import {previewBarThickness, previewIconSize, previewSizingSettings} from './barAppearancePreview.js';

const PREVIEW_APPS = [PREVIEW_APP_ICONS.editor, PREVIEW_APP_ICONS.files, PREVIEW_APP_ICONS.mail];
const WINDOW_COUNTS = [1, 3, 2];
const PREVIEW_ICON = 44;
const PREVIEW_GAP = 22;
const PREVIEW_MARGIN = 12;

function paintIndicator(cr, {style, horizontal, origin, length, size, count, color: [rgb, alpha], focused}) {
    const number = Math.min(count, MAX_RUNNING_INDICATORS);
    cr.save();
    cr.translate(origin.x, origin.y);
    if (style === 'rounded') {
        const pill = length * (number > 1 ? 0.9 : 0.4);
        const along = (length - pill) / 2;
        roundedRectangle(cr, horizontal ? along : 0, horizontal ? 0 : along,
            horizontal ? pill : size, horizontal ? size : pill, size / 2);
        setColor(cr, rgb, alpha);
        cr.fill();
    } else {
        drawRunningIndicatorMarks(cr, {style, horizontal, length, size, number, focused},
            scale => setColor(cr, rgb.map(channel => channel * scale), alpha));
    }
    cr.restore();
}

function indicatorColors(settings, images) {
    const defaultFocused = settings.get_default_value('focused-indicator-color').deepUnpack();
    const defaultUnfocused = settings.get_default_value('unfocused-indicator-color').deepUnpack();
    const custom = settings.get_boolean('custom-indicator-colors-enabled');
    const focused = custom ? settings.get_string('focused-indicator-color') : defaultFocused;
    const unfocused = custom ? settings.get_string('unfocused-indicator-color') : defaultUnfocused;
    const match = !custom && settings.get_boolean('match-icon-color');
    return images.map((image, index) => {
        const matched = match ? sampleIconColor(image) : null;
        return parseColor(matched || (index === 0 ? focused : unfocused));
    });
}

function highlightBox(settings, dock, iconSize, scale) {
    const sizing = previewSizingSettings(settings, dock);
    const [, extent] = taskbarGlassCrossRect(sizing, previewBarThickness(settings, dock, iconSize), iconSize);
    return {cross: extent * scale, along: taskbarIconButtonWidth(iconSize) * scale};
}

function indicatorPlacement(position, icon, box, length, size) {
    const horizontal = runningIndicatorPositionIsHorizontal(position);
    const centerX = icon.x + icon.size / 2;
    const centerY = icon.y + icon.size / 2;
    if (horizontal) {
        const y = position === 'top' ? centerY - box.cross / 2 : centerY + box.cross / 2 - size;
        return {horizontal, origin: {x: centerX - length / 2, y}};
    }
    const x = position === 'left' ? centerX - box.along / 2 : centerX + box.along / 2 - size;
    return {horizontal, origin: {x, y: centerY - length / 2}};
}

export function addRunningIndicatorPreview(page, settings, connectSettings, previewTheme, dock) {
    const preview = addFeaturePreview(page, settings, connectSettings, {
        label: _('Preview of running application indicators'),
        height: 130,
        keys: [...RUNNING_INDICATOR_APPEARANCE_KEYS, 'icon-size', 'panel-height', 'icon-edge-padding', 'taskbar-highlight-size-enabled',
            'taskbar-highlight-size', 'taskbar-highlight-size-follow-icon', 'taskbar-highlight-edge-gap',
            'panel-height-follow-icon-size', 'dock-panel-mode', 'dock-panel-height', 'dock-panel-height-follow-icon-size',
            'dock-highlight-edge-gap', 'taskbar-dynamic'],
        draw: (cr, _screen, width, height, _pointer, _icons, lookupIcon) => {
            const iconSize = previewIconSize(settings, dock);
            const thickness = previewBarThickness(settings, dock, iconSize);
            const scale = Math.min(PREVIEW_ICON / iconSize, (height - 2 * PREVIEW_MARGIN) / thickness);
            const iconExtent = iconSize * scale;
            const gap = PREVIEW_GAP * iconExtent / PREVIEW_ICON;
            const barLength = PREVIEW_APPS.length * iconExtent + (PREVIEW_APPS.length + 1) * gap;
            const barHeight = thickness * scale;
            const bar = {
                x: (width - barLength) / 2, y: (height - barHeight) / 2, width: barLength, height: barHeight, radius: 12,
                horizontal: true, position: 'bottom', floating: true, dynamic: false,
            };
            previewTheme.paint(cr, bar);
            const style = settings.get_string('running-indicator-style');
            const position = settings.get_string('running-indicator-position');
            const size = settings.get_int('running-indicator-size') * scale;
            const fill = runningIndicatorFillsLength(style) && settings.get_boolean('running-indicator-full-length');
            const icons = PREVIEW_APPS.map((app, index) => ({
                x: bar.x + gap + index * (iconExtent + gap),
                y: bar.y + (bar.height - iconExtent) / 2,
                size: iconExtent,
                image: lookupIcon(app, iconExtent),
            }));
            const colors = indicatorColors(settings, icons.map(icon => icon.image));
            const box = highlightBox(settings, dock, iconSize, scale);
            icons.forEach((icon, index) => {
                paintPreviewIcon(cr, icon.image, icon);
                const length = fill ? iconExtent + gap : iconExtent * 0.8;
                paintIndicator(cr, {
                    style,
                    ...indicatorPlacement(position, icon, box, length, size),
                    length,
                    size,
                    count: WINDOW_COUNTS[index],
                    color: colors[index],
                    focused: index === 0,
                });
            });
        },
    });
    previewTheme.watch(preview.redraw);
    return preview;
}
