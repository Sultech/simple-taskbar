// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Gdk from 'gi://Gdk';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';

import {NOTIFICATION_BADGE_POSITION, NOTIFICATION_BADGE_SETTINGS, PROGRESS_BAR_SETTINGS} from '../shared/iconOverlaySettings.js';
import {roundedRectangle, setColor} from './choiceCards.js';
import {snapToPixel} from './previewIcons.js';

const THEME_PROGRESS_COLOR = '#3584e4';
const BADGE_COLOR = [224 / 255, 27 / 255, 36 / 255];
const WHITE = [1, 1, 1];

function progressColor(settings, iconColor) {
    if (!settings.get_boolean(PROGRESS_BAR_SETTINGS.followIndicatorColors))
        return settings.get_string(PROGRESS_BAR_SETTINGS.color);
    if (settings.get_boolean('custom-indicator-colors-enabled'))
        return settings.get_string('focused-indicator-color');
    return settings.get_boolean('match-icon-color') && iconColor ? iconColor : THEME_PROGRESS_COLOR;
}

export function paintProgressBar(cr, settings, {x, y, size}, scale, iconColor) {
    const fillThickness = settings.get_boolean(PROGRESS_BAR_SETTINGS.automaticThickness)
        ? Math.max(2, Math.min(3, Math.round(size / scale * 0.05)))
        : settings.get_int(PROGRESS_BAR_SETTINGS.thickness);
    const sideGap = Math.round(size / scale * 0.2) * scale;
    const bottomGap = Math.max(1, Math.round(size / scale * 0.08)) * scale;
    const fillHeight = fillThickness * scale;
    const trackHeight = fillHeight + 2 * scale;
    const trackWidth = size - 2 * sideGap;
    const trackX = x + sideGap;
    const trackY = y + size - trackHeight - bottomGap;

    roundedRectangle(cr, trackX, trackY, trackWidth, trackHeight, trackHeight / 2);
    cr.setSourceRGBA(0, 0, 0, 0.7);
    cr.fill();

    const color = new Gdk.RGBA();
    if (!color.parse(progressColor(settings, iconColor)))
        color.parse(THEME_PROGRESS_COLOR);
    const fillWidth = (trackWidth - 2 * scale) * 0.65;
    roundedRectangle(cr, trackX + scale, trackY + scale, fillWidth, fillHeight, fillHeight / 2);
    cr.setSourceRGBA(color.red, color.green, color.blue, color.alpha);
    cr.fill();
}

export function paintNotificationBadge(cr, settings, {x, y, size}, scale) {
    const logicalSize = size / scale;
    const badgeScale = settings.get_int(NOTIFICATION_BADGE_SETTINGS.size) / 100;
    const fontLimit = logicalSize < 56 ? 11 : 12;
    const fontSize = Math.max(5, Math.round(badgeScale * Math.min(fontLimit, Math.floor(logicalSize * 0.25))));
    const diameter = (fontSize + 2) * scale;
    const position = settings.get_string(NOTIFICATION_BADGE_SETTINGS.position);
    const left = position === NOTIFICATION_BADGE_POSITION.TOP_LEFT || position === NOTIFICATION_BADGE_POSITION.BOTTOM_LEFT;
    const bottom = position === NOTIFICATION_BADGE_POSITION.BOTTOM_LEFT || position === NOTIFICATION_BADGE_POSITION.BOTTOM_RIGHT;
    const offset = (logicalSize < 48
        ? Math.min(2, Math.round((48 - logicalSize) / 4))
        : -Math.max(0, Math.min(8, Math.round((logicalSize - 63) / 8)))) * scale;
    const badgeX = left ? x - offset : x + size - diameter + offset;
    const badgeY = bottom ? y + size - diameter + offset : y - offset;

    roundedRectangle(cr, badgeX, badgeY + scale, diameter, diameter, diameter / 2);
    cr.setSourceRGBA(0, 0, 0, 0.35);
    cr.fill();
    roundedRectangle(cr, badgeX, badgeY, diameter, diameter, diameter / 2);
    setColor(cr, BADGE_COLOR);
    cr.fill();

    const layout = PangoCairo.create_layout(cr);
    const font = Pango.FontDescription.from_string('Sans Bold');
    font.set_absolute_size(fontSize * scale * Pango.SCALE);
    layout.set_font_description(font);
    layout.set_text('3', -1);
    const [width, height] = layout.get_pixel_size();
    setColor(cr, WHITE);
    cr.moveTo(...snapToPixel(cr, badgeX + (diameter - width) / 2, badgeY + (diameter - height) / 2));
    PangoCairo.show_layout(cr, layout);
}
