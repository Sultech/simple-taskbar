// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {roundedRectangle, setColor} from './choiceCards.js';
import {addFeaturePreview} from './featurePreview.js';
import {PREVIEW_APP_ICONS, createPreviewIconLookup, paintPreviewIcon, snapToPixel} from './previewIcons.js';

const BAR_HEIGHT = 40;
const ICON = 22;
const ITEM_GAP = 12;
const EDGE = 12;
const APPS = [PREVIEW_APP_ICONS.files, PREVIEW_APP_ICONS.browser, PREVIEW_APP_ICONS.mail];

function textLayout(cr, text) {
    const layout = PangoCairo.create_layout(cr);
    layout.set_font_description(Pango.FontDescription.from_string('Sans 9'));
    layout.set_text(text, -1);
    return layout;
}

function paintText(cr, layout, x, middle, color) {
    const [, height] = layout.get_pixel_size();
    setColor(cr, color);
    cr.moveTo(...snapToPixel(cr, x, middle - height / 2));
    PangoCairo.show_layout(cr, layout);
}

function itemPainters(cr, {color, lookupIcon, focusedLabel, clockLabel}) {
    const glyph = (width, paint) => ({width, paint});
    const fill = (x, y, width, height, radius = 0) => {
        roundedRectangle(cr, x, y, width, height, radius);
        setColor(cr, color);
        cr.fill();
    };
    const textItem = text => {
        const layout = textLayout(cr, text);
        return glyph(layout.get_pixel_size()[0], (x, middle) => paintText(cr, layout, x, middle, color));
    };
    const focusedLayout = textLayout(cr, focusedLabel);
    return {
        'start-button': glyph(18, (x, middle) => {
            for (const [dx, dy] of [[0, 0], [10, 0], [0, 10], [10, 10]])
                fill(x + dx, middle - 9 + dy, 8, 8, 2);
        }),
        'activities': glyph(30, (x, middle) => {
            fill(x, middle - 3, 14, 6, 3);
            fill(x + 19, middle - 3, 6, 6, 3);
        }),
        'applications': glyph(APPS.length * ICON + (APPS.length - 1) * 8, (x, middle) => {
            APPS.forEach((app, index) => {
                paintPreviewIcon(cr, lookupIcon(app, ICON), {x: x + index * (ICON + 8), y: middle - ICON / 2, size: ICON});
            });
        }),
        'focused-app': glyph(18 + 6 + focusedLayout.get_pixel_size()[0], (x, middle) => {
            paintPreviewIcon(cr, lookupIcon(PREVIEW_APP_ICONS.editor, 18), {x, y: middle - 9, size: 18});
            paintText(cr, focusedLayout, x + 24, middle, color);
        }),
        'folder-menu': glyph(18, (x, middle) => {
            fill(x, middle - 6, 8, 4, 1);
            fill(x, middle - 4, 18, 12, 2);
        }),
        'tray-overflow': glyph(12, (x, middle) => {
            cr.setLineWidth(2);
            cr.moveTo(x, middle + 3);
            cr.lineTo(x + 6, middle - 3);
            cr.lineTo(x + 12, middle + 3);
            setColor(cr, color);
            cr.stroke();
        }),
        'system-menu': glyph(54, (x, middle) => {
            cr.setLineWidth(2);
            setColor(cr, color);
            for (const radius of [4, 8]) {
                cr.arc(x + 8, middle + 5, radius, -Math.PI * 0.75, -Math.PI * 0.25);
                cr.stroke();
            }
            fill(x + 22, middle - 3, 4, 6);
            cr.moveTo(x + 26, middle - 3);
            cr.lineTo(x + 31, middle - 7);
            cr.lineTo(x + 31, middle + 7);
            cr.lineTo(x + 26, middle + 3);
            cr.fill();
            roundedRectangle(cr, x + 40, middle - 5, 13, 10, 2);
            cr.setLineWidth(1.5);
            cr.stroke();
            fill(x + 42, middle - 3, 7, 6);
        }),
        'clock': textItem(clockLabel),
        'show-desktop': glyph(4, (x, middle) => fill(x + 1, middle - BAR_HEIGHT / 2 + 8, 2, BAR_HEIGHT - 16)),
    };
}

export function drawItemGroups(glyphs, items, {start = 0, length, edge, gap, centered = false}, paint) {
    const groupWidth = ids => ids.reduce((total, id) => total + glyphs[id].width, 0) + Math.max(0, ids.length - 1) * gap;
    const drawGroup = (ids, x) => {
        for (const id of ids) {
            paint(id, x);
            x += glyphs[id].width + gap;
        }
    };
    if (centered) {
        const row = [...items.left, ...items.center, ...items.right];
        drawGroup(row, start + (length - groupWidth(row)) / 2);
        return;
    }
    drawGroup(items.left, start + edge);
    drawGroup(items.center, start + (length - groupWidth(items.center)) / 2);
    drawGroup(items.right, start + length - edge - groupWidth(items.right));
}

export function addPanelItemsPreview(page, settings, connectSettings, {previewTheme, getItems}) {
    let lookupIcon;
    const focusedLabel = _('Text Editor');
    const clockLabel = '10:30';
    const preview = addFeaturePreview(page, settings, connectSettings, {
        label: _('Preview of the items on the bar'),
        height: 80,
        keys: [],
        setup: area => {
            lookupIcon = createPreviewIconLookup(area, connectSettings);
        },
        draw: (cr, _screen, width, height) => {
            const bar = {
                x: 16, y: (height - BAR_HEIGHT) / 2, width: width - 32, height: BAR_HEIGHT, radius: 8,
                horizontal: true, position: 'top', floating: true, dynamic: false,
            };
            previewTheme.paint(cr, bar);
            const color = previewTheme.isLight() ? [0.12, 0.13, 0.16] : [1, 1, 1];
            const painters = itemPainters(cr, {color, lookupIcon, focusedLabel, clockLabel});
            const items = getItems();
            const middle = bar.y + BAR_HEIGHT / 2;
            drawItemGroups(painters, items, {start: bar.x, length: bar.width, edge: EDGE, gap: ITEM_GAP},
                (id, x) => painters[id].paint(x, middle));
        },
    });
    previewTheme.watch(preview.redraw);
    return preview;
}
