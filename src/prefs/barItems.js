// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {fillRoundedRectangle, roundedRectangle, setColor} from './choiceCards.js';
import {drawPreviewFolder} from './featurePreview.js';
import {PREVIEW_APP_ICONS, paintPreviewIcon, snapToPixel} from './previewIcons.js';

export const BAR_PREVIEW_APPS = [PREVIEW_APP_ICONS.files, PREVIEW_APP_ICONS.browser, PREVIEW_APP_ICONS.mail, PREVIEW_APP_ICONS.editor];

const SYMBOLIC_RATIO = 0.5;
const DETAIL_MIN_SIZE = 12;
const TEXT_RATIO = 0.6;
const TEXT_MIN_SIZE = 10;
const SYSTEM_MENU_DESIGN_SIZE = 20;
const SEPARATOR_ATTRIBUTES = 'size="small" line_height="0.5"';

function textSize(symbol) {
    return Math.round(symbol * TEXT_RATIO);
}

function textLayout(cr, size, fontName, markup) {
    const layout = PangoCairo.create_layout(cr);
    const font = Pango.FontDescription.from_string(fontName);
    font.set_absolute_size(textSize(size) * Pango.SCALE);
    font.set_weight(Pango.Weight.BOLD);
    layout.set_font_description(font);
    layout.set_alignment(Pango.Alignment.CENTER);
    layout.set_markup(`<span font_features="tnum">${markup}</span>`, -1);
    return layout;
}

function plainTextLayout(cr, size, fontName, text) {
    return textLayout(cr, size, fontName, GLib.markup_escape_text(text, -1));
}

function verticalClockLayout(cr, symbol, fontName, {parts, meridiem}) {
    const separator = rise => `<span ${SEPARATOR_ATTRIBUTES} rise="${rise}">‥</span>`;
    const lines = rise => [
        ...parts.flatMap((part, index) => index === 0 ? [part] : [separator(rise), part]),
        ...meridiem ? [GLib.markup_escape_text(meridiem, -1)] : [],
    ].join('\n');
    const layout = textLayout(cr, symbol, fontName, `${parts[0]}\n${separator(0)}\n${parts[1]}`);
    const ink = [];
    const iter = layout.get_iter();
    do
        ink.push(iter.get_line_extents()[0]);
    while (iter.next_line());
    const gapAbove = ink[1].y - (ink[0].y + ink[0].height);
    const gapBelow = ink[2].y - (ink[1].y + ink[1].height);
    layout.set_markup(`<span font_features="tnum">${lines(gapAbove - gapBelow)}</span>`, -1);
    return layout;
}

function paintCenteredText(cr, layout, color) {
    const [width, height] = layout.get_pixel_size();
    setColor(cr, color);
    cr.moveTo(...snapToPixel(cr, -width / 2, -height / 2));
    PangoCairo.show_layout(cr, layout);
}

function paintNetwork(cr, x, y, color) {
    cr.setLineWidth(2);
    setColor(cr, color);
    for (const radius of [4, 8]) {
        cr.newSubPath();
        cr.arc(x, y + 5, radius, -Math.PI * 0.75, -Math.PI * 0.25);
        cr.stroke();
    }
}

function paintVolume(cr, x, y, color) {
    setColor(cr, color);
    cr.rectangle(x, y - 3, 4, 6);
    cr.fill();
    cr.moveTo(x + 4, y - 3);
    cr.lineTo(x + 9, y - 7);
    cr.lineTo(x + 9, y + 7);
    cr.lineTo(x + 4, y + 3);
    cr.fill();
}

function paintBattery(cr, x, y, color) {
    setColor(cr, color);
    roundedRectangle(cr, x, y - 5, 13, 10, 2);
    cr.setLineWidth(1.5);
    cr.stroke();
    cr.rectangle(x + 2, y - 3, 7, 6);
    cr.fill();
}

function barItemGlyphs(cr, {icon: appIcon, symbol, thickness, appSpacing}, {color = null, lookupIcons = null, text, rotation = 0}) {
    const vertical = rotation !== 0;
    const detailed = symbol >= DETAIL_MIN_SIZE;
    const readable = textSize(symbol) >= TEXT_MIN_SIZE;
    const fill = (x, y, width, height, radius = 0) => fillRoundedRectangle(cr, x, y, width, height, radius, color);
    const glyph = (width, paint) => ({width, paint});
    const upright = (along, draw) => glyph(along, x => {
        cr.save();
        cr.translate(x + along / 2, 0);
        cr.rotate(-rotation);
        draw();
        cr.restore();
    });
    const icon = (image, size, offset = 0) => paintPreviewIcon(cr, image, {x: -size / 2, y: offset - size / 2, size});
    const appsLength = BAR_PREVIEW_APPS.length * appIcon + (BAR_PREVIEW_APPS.length - 1) * appSpacing;
    const focusedIcon = symbol * 0.9;
    const systemScale = symbol / SYSTEM_MENU_DESIGN_SIZE;

    const clockLayout = () => {
        const chosen = text.clockLayout(vertical);
        if (!chosen)
            return plainTextLayout(cr, symbol, text.font, text.clock);
        return chosen.parts
            ? verticalClockLayout(cr, symbol, text.font, chosen)
            : plainTextLayout(cr, symbol, text.font, chosen.lines.join('\n'));
    };

    const clock = () => {
        if (!readable)
            return glyph(symbol * 2.1, x => fill(x, -symbol * 0.2, symbol * 2.1, symbol * 0.4, symbol * 0.2));
        const layout = clockLayout();
        const [width, height] = layout.get_pixel_size();
        return upright(vertical ? height : width, () => paintCenteredText(cr, layout, color));
    };

    const focusedApp = () => {
        if (vertical)
            return upright(focusedIcon, () => icon(lookupIcons.app(PREVIEW_APP_ICONS.editor, focusedIcon), focusedIcon));
        const gap = symbol * 0.3;
        const layout = readable ? plainTextLayout(cr, symbol, text.font, _('Text Editor')) : null;
        const labelLength = layout ? layout.get_pixel_size()[0] : symbol * 2.25;
        return glyph(focusedIcon + gap + labelLength, x => {
            paintPreviewIcon(cr, lookupIcons.app(PREVIEW_APP_ICONS.editor, focusedIcon),
                {x, y: -focusedIcon / 2, size: focusedIcon});
            if (!layout) {
                fill(x + focusedIcon + gap, -symbol * 0.12, labelLength, symbol * 0.24, symbol * 0.12);
                return;
            }
            cr.save();
            cr.translate(x + focusedIcon + gap + labelLength / 2, 0);
            paintCenteredText(cr, layout, color);
            cr.restore();
        });
    };

    const systemMenu = () => {
        if (!detailed) {
            return glyph(symbol * 1.6, x => {
                setColor(cr, color);
                for (let index = 0; index < 3; index++) {
                    cr.newSubPath();
                    cr.arc(x + symbol * (0.15 + index * 0.65), 0, symbol * 0.15, 0, Math.PI * 2);
                }
                cr.fill();
            });
        }
        return upright(SYSTEM_MENU_DESIGN_SIZE * 2.7 * systemScale, () => {
            cr.scale(systemScale, systemScale);
            if (vertical) {
                paintNetwork(cr, 0, -21, color);
                paintVolume(cr, -4, 0, color);
                paintBattery(cr, -6.5, 21, color);
            } else {
                paintNetwork(cr, -19, 0, color);
                paintVolume(cr, -5, 0, color);
                paintBattery(cr, 13, 0, color);
            }
        });
    };

    return {
        'start-button': upright(appIcon, () => icon(lookupIcons.start(appIcon, color), appIcon)),
        'activities': glyph(symbol * 1.3, x => {
            fill(x, -symbol * 0.12, symbol * 0.8, symbol * 0.24, symbol * 0.12);
            fill(x + symbol, -symbol * 0.12, symbol * 0.24, symbol * 0.24, symbol * 0.12);
        }),
        'applications': glyph(appsLength, x => {
            BAR_PREVIEW_APPS.forEach((app, index) => {
                cr.save();
                cr.translate(x + index * (appIcon + appSpacing) + appIcon / 2, 0);
                cr.rotate(-rotation);
                icon(lookupIcons.app(app, appIcon), appIcon);
                cr.restore();
            });
        }),
        'focused-app': focusedApp(),
        'folder-menu': upright(symbol * (vertical ? 0.75 : 0.9), () =>
            drawPreviewFolder(cr, -symbol * 0.45, -symbol * 0.4, symbol * 0.9, color)),
        'tray-overflow': glyph(symbol * 0.5, x => {
            cr.setLineWidth(Math.max(1, symbol * 0.12));
            cr.moveTo(x, symbol * 0.12);
            cr.lineTo(x + symbol * 0.25, -symbol * 0.12);
            cr.lineTo(x + symbol * 0.5, symbol * 0.12);
            setColor(cr, color);
            cr.stroke();
        }),
        'system-menu': systemMenu(),
        'clock': clock(),
        'show-desktop': glyph(Math.max(1, symbol * 0.1), x =>
            fill(x, -thickness * 0.3, Math.max(1, symbol * 0.1), thickness * 0.6)),
    };
}

function barItemMetrics(bar) {
    const thickness = bar.horizontal ? bar.height : bar.width;
    const icon = thickness * bar.iconRatio;
    const symbol = thickness * SYMBOLIC_RATIO * bar.itemScale;
    const appSpacing = thickness * bar.iconSpacing;
    const gap = symbol * 0.7;
    const gapBetween = (previous, next) =>
        previous === 'start-button' && next === 'applications' ||
        previous === 'applications' && next === 'start-button' ? appSpacing : gap;
    return {thickness, icon, symbol, appSpacing, gap, gapBetween, edge: symbol * 0.5};
}

function itemRowLength(cr, bar, items, dynamic, text) {
    const metrics = barItemMetrics(bar);
    const glyphs = barItemGlyphs(cr, metrics, {text, rotation: bar.horizontal ? 0 : Math.PI / 2});
    const groups = dynamic
        ? [[...items.left, ...items.center, ...items.right]]
        : [items.left, items.center, items.right].filter(group => group.length > 0);
    const ids = groups.flat();
    const widths = ids.reduce((total, id) => total + glyphs[id].width, 0);
    const gaps = ids.slice(1).reduce((total, id, index) => total + metrics.gapBetween(ids[index], id), 0);
    return widths + gaps + Math.max(0, groups.length - 1) * metrics.gap + metrics.edge * 2;
}

function shrinkItemsToLength(bar, needed, length) {
    const shrink = Math.min(1, length / needed);
    return {...bar, iconRatio: bar.iconRatio * shrink, iconSpacing: bar.iconSpacing * shrink, itemScale: bar.itemScale * shrink};
}

export function fitBarToItems(cr, bar, items, width, height, maxFraction, text) {
    const content = itemRowLength(cr, bar, items, true, text);
    const maxLength = (bar.horizontal ? width : height) * maxFraction;
    const length = Math.min(content, maxLength);
    const fitted = shrinkItemsToLength(bar, content, maxLength);
    return bar.horizontal
        ? {...fitted, x: (width - length) / 2, width: length}
        : {...fitted, y: (height - length) / 2, height: length};
}

function drawItemGroups(glyphs, items, {length, edge, gap, gapBetween, centered}, paint) {
    const groupWidth = ids => ids.reduce((total, id, index) =>
        total + glyphs[id].width + (index > 0 ? gapBetween(ids[index - 1], id) : 0), 0);
    const drawGroup = (ids, x) => {
        ids.forEach((id, index) => {
            if (index > 0)
                x += gapBetween(ids[index - 1], id);
            paint(id, x);
            x += glyphs[id].width;
        });
    };
    if (centered) {
        const row = [...items.left, ...items.center, ...items.right];
        drawGroup(row, (length - groupWidth(row)) / 2);
        return;
    }
    const leftEnd = edge + groupWidth(items.left) + (items.left.length > 0 ? gap : 0);
    const rightStart = length - edge - groupWidth(items.right);
    const centerWidth = groupWidth(items.center);
    const centerLimit = rightStart - (items.right.length > 0 ? gap : 0) - centerWidth;
    drawGroup(items.left, edge);
    drawGroup(items.center, Math.min(Math.max((length - centerWidth) / 2, leftEnd), centerLimit));
    drawGroup(items.right, rightStart);
}

export function drawBarItems(cr, bar, items, dynamic, {color, lookupIcons, text}) {
    const length = bar.horizontal ? bar.width : bar.height;
    const rotation = bar.horizontal ? 0 : Math.PI / 2;
    const metrics = barItemMetrics(shrinkItemsToLength(bar, itemRowLength(cr, bar, items, dynamic, text), length));
    const {thickness, gap, gapBetween, edge} = metrics;
    const glyphs = barItemGlyphs(cr, metrics, {color, lookupIcons, text, rotation});
    cr.save();
    roundedRectangle(cr, bar.x, bar.y, bar.width, bar.height, bar.radius);
    cr.clip();
    if (bar.horizontal) {
        cr.translate(bar.x, bar.y + thickness / 2);
    } else {
        cr.translate(bar.x + thickness / 2, bar.y);
        cr.rotate(rotation);
    }
    drawItemGroups(glyphs, items, {length, edge, gap, gapBetween, centered: dynamic}, (id, x) => glyphs[id].paint(x));
    cr.restore();
}
