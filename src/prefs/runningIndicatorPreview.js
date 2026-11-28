// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Gdk from 'gi://Gdk';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {
    MAX_RUNNING_INDICATORS,
    runningIndicatorFillsLength,
    runningIndicatorPositionIsHorizontal,
} from '../shared/runningIndicatorSettings.js';
import {roundedRectangle, setColor} from './choiceCards.js';
import {addFeaturePreview} from './featurePreview.js';
import {PREVIEW_APP_ICONS, createPreviewIconLookup, paintPreviewIcon, sampleIconColor} from './previewIcons.js';

const PREVIEW_APPS = [PREVIEW_APP_ICONS.editor, PREVIEW_APP_ICONS.files, PREVIEW_APP_ICONS.mail];
const WINDOW_COUNTS = [1, 3, 2];
const PREVIEW_ICON = 44;
const PREVIEW_GAP = 22;
const PREVIEW_SCALE = 2;

function fillMark(cr, horizontal, origin, along, length, size, color, radius = 0) {
    const [x, y] = horizontal ? [origin.x + along, origin.y] : [origin.x, origin.y + along];
    roundedRectangle(cr, x, y, horizontal ? length : size, horizontal ? size : length, radius);
    setColor(cr, ...color);
    cr.fill();
}

function paintIndicator(cr, {style, horizontal, origin, length, size, count, color, focused}) {
    const number = Math.min(count, MAX_RUNNING_INDICATORS);
    const shade = factor => [color[0].map(channel => channel * factor), color[1]];
    const mark = (along, markLength, markColor = color, radius = 0) =>
        fillMark(cr, horizontal, origin, along, markLength, size, markColor, radius);
    const spacing = Math.max(Math.ceil(size / 2), Math.ceil(length / 18));
    if (style === 'rounded') {
        const pill = length * (number > 1 ? 0.9 : 0.4);
        mark((length - pill) / 2, pill, color, size / 2);
    } else if (style === 'solid' || (style === 'metro' && number <= 1)) {
        mark(0, length);
    } else if (style === 'metro') {
        const dark = (focused ? 2 : 10) * length / 48;
        const black = length / 48;
        mark(0, length - dark - black);
        mark(length - dark - black, black, shade(0.3));
        mark(length - dark, dark, shade(0.7));
    } else if (style === 'ciliora') {
        const tick = number > 1 ? Math.max(1, Math.min(size, length / (4 * (number - 1)))) : size;
        const main = length - tick * 2 * (number - 1);
        mark(0, main);
        for (let index = 1; index < number; index++)
            mark(main + index * 2 * tick - tick, tick);
    } else if (style === 'dots') {
        const total = number * size + (number - 1) * spacing;
        for (let index = 0; index < number; index++)
            mark((length - total) / 2 + index * (size + spacing), size, color, size / 2);
    } else {
        const segmented = style === 'segmented';
        const preferred = style === 'dashes' ? Math.max(size * 2, length / 4 - spacing) : size;
        const markLength = segmented
            ? (length - (number - 1) * spacing) / number
            : Math.min(preferred, (length - (number - 1) * spacing) / number);
        const offset = segmented ? 0 : (length - number * markLength - (number - 1) * spacing) / 2;
        for (let index = 0; index < number; index++)
            mark(offset + index * (markLength + spacing), markLength);
    }
}

function parseColor(value) {
    const color = new Gdk.RGBA();
    color.parse(value);
    return [[color.red, color.green, color.blue], color.alpha];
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

function indicatorPlacement(position, icon, bar, length, size) {
    const horizontal = runningIndicatorPositionIsHorizontal(position);
    if (horizontal) {
        const y = position === 'top' ? bar.y + 5 : bar.y + bar.height - 5 - size;
        return {horizontal, origin: {x: icon.x + (icon.size - length) / 2, y}};
    }
    const x = position === 'left' ? icon.x - 6 - size : icon.x + icon.size + 6;
    return {horizontal, origin: {x, y: icon.y + (icon.size - length) / 2}};
}

export function addRunningIndicatorPreview(page, settings, connectSettings, previewTheme) {
    let lookupIcon;
    const preview = addFeaturePreview(page, settings, connectSettings, {
        label: _('Preview of running application indicators'),
        height: 130,
        keys: [
            'running-indicator-position',
            'running-indicator-style',
            'running-indicator-size',
            'running-indicator-full-length',
            'custom-indicator-colors-enabled',
            'match-icon-color',
            'focused-indicator-color',
            'unfocused-indicator-color',
        ],
        setup: area => {
            lookupIcon = createPreviewIconLookup(area, connectSettings);
        },
        draw: (cr, _screen, width, height) => {
            const barLength = PREVIEW_APPS.length * PREVIEW_ICON + (PREVIEW_APPS.length + 1) * PREVIEW_GAP;
            const bar = {
                x: (width - barLength) / 2, y: (height - 80) / 2, width: barLength, height: 80, radius: 12,
                horizontal: true, position: 'bottom', floating: true, dynamic: false,
            };
            previewTheme.paint(cr, bar);
            const style = settings.get_string('running-indicator-style');
            const position = settings.get_string('running-indicator-position');
            const size = settings.get_int('running-indicator-size') * PREVIEW_SCALE;
            const fill = runningIndicatorFillsLength(style) && settings.get_boolean('running-indicator-full-length');
            const icons = PREVIEW_APPS.map((app, index) => ({
                x: bar.x + PREVIEW_GAP + index * (PREVIEW_ICON + PREVIEW_GAP),
                y: bar.y + (bar.height - PREVIEW_ICON) / 2,
                size: PREVIEW_ICON,
                image: lookupIcon(app, PREVIEW_ICON),
            }));
            const colors = indicatorColors(settings, icons.map(icon => icon.image));
            icons.forEach((icon, index) => {
                paintPreviewIcon(cr, icon.image, icon);
                const length = fill ? PREVIEW_ICON + PREVIEW_GAP : PREVIEW_ICON * 0.8;
                paintIndicator(cr, {
                    style,
                    ...indicatorPlacement(position, icon, bar, length, size),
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
