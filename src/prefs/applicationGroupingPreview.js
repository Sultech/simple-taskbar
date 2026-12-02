// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {roundedRectangle, setColor} from './choiceCards.js';
import {addFeaturePreview, drawPreviewText} from './featurePreview.js';
import {PREVIEW_APP_ICONS, createPreviewIconLookup, paintPreviewIcon, snapToPixel} from './previewIcons.js';

const OTHER_APPS = [PREVIEW_APP_ICONS.files, PREVIEW_APP_ICONS.mail, PREVIEW_APP_ICONS.settings];
const CROWDED_APPS = [...OTHER_APPS, PREVIEW_APP_ICONS.calculator, PREVIEW_APP_ICONS.browser, PREVIEW_APP_ICONS.software];

const LABEL_WEIGHTS = {
    inherit: Pango.Weight.NORMAL,
    normal: Pango.Weight.NORMAL,
    lighter: Pango.Weight.LIGHT,
    bold: Pango.Weight.BOLD,
    bolder: Pango.Weight.ULTRABOLD,
};

function fillRounded(cr, x, y, width, height, radius, color, alpha = 1) {
    roundedRectangle(cr, x, y, width, height, radius);
    setColor(cr, color, alpha);
    cr.fill();
}

function createLabel(cr, text, style, availableWidth) {
    const layout = PangoCairo.create_layout(cr);
    layout.set_font_description(style.font);
    layout.set_text(text, -1);
    const [naturalWidth, height] = layout.get_pixel_size();
    const maxWidth = Math.min(style.maxWidth, availableWidth);
    const width = style.fixedWidth ? maxWidth : Math.min(naturalWidth, maxWidth);
    layout.set_width(Math.floor(width * Pango.SCALE));
    layout.set_ellipsize(Pango.EllipsizeMode.END);
    return {layout, width, height};
}

function readLabelStyle(settings) {
    const xp = settings.get_boolean('windows-xp-theme-enabled');
    const font = Pango.FontDescription.from_string('Sans');
    const size = xp ? 12 : settings.get_int('group-apps-label-font-size');
    const weight = xp ? Pango.Weight.NORMAL : LABEL_WEIGHTS[settings.get_string('group-apps-label-font-weight')];
    font.set_absolute_size(size * Pango.SCALE);
    font.set_weight(weight);
    return {
        font,
        maxWidth: xp ? Infinity : settings.get_int('group-apps-label-max-width'),
        fixedWidth: !xp && settings.get_boolean('group-apps-use-fixed-width'),
    };
}

function drawIcon(cr, image, x, y, size, stacked, light) {
    if (stacked) {
        const inset = Math.max(1, Math.round(size * 0.1));
        const plateSize = size - 2 * inset;
        const step = Math.max(1, Math.round(size * 0.08));
        const fill = light ? [0.75, 0.77, 0.81] : [0.29, 0.31, 0.36];
        const edge = light ? [0.4, 0.42, 0.47] : [0.65, 0.67, 0.72];
        for (const offset of [2 * step, step]) {
            roundedRectangle(cr, x + inset + offset + 0.5, y + inset - offset + 0.5, plateSize - 1, plateSize - 1, size * 0.18);
            setColor(cr, fill);
            cr.fillPreserve();
            setColor(cr, edge);
            cr.setLineWidth(1);
            cr.stroke();
        }
    }
    paintPreviewIcon(cr, image, {x, y, size});
}

function drawWindowItems(cr, bar, {titles, combined, crowded, light, labelStyle, lookupIcon}) {
    const entries = titles.map(title => ({title, app: PREVIEW_APP_ICONS.editor, stacked: combined}));
    if (combined) {
        const extraApps = crowded && !labelStyle ? CROWDED_APPS : OTHER_APPS;
        entries.push(...extraApps.map(app => ({title: '', app, stacked: !crowded})));
    }

    const spacing = 6;
    const labelGap = 6;
    const contentWidth = bar.width - 16;
    const gapWidth = (entries.length - 1) * spacing;
    const targetSize = crowded && labelStyle ? 26 : 30;
    const iconSize = Math.min(targetSize, Math.floor((contentWidth - gapWidth) / entries.length));
    if (iconSize < 4)
        return;
    const availableLabelWidth = (contentWidth - entries.length * iconSize - gapWidth) / titles.length - labelGap;
    const items = entries.map(({title, app, stacked}) => {
        const label = labelStyle && title && availableLabelWidth >= 8 ? createLabel(cr, title, labelStyle, availableLabelWidth) : null;
        const width = iconSize + (label ? labelGap + label.width : 0);
        return {app, label, width, stacked};
    });

    const detail = light ? [0.12, 0.13, 0.16] : [1, 1, 1];
    const rowWidth = items.reduce((width, item) => width + item.width, gapWidth);
    const middle = bar.y + bar.height / 2;
    let itemX = bar.x + (bar.width - rowWidth) / 2;
    for (const {app, label, width, stacked} of items) {
        if (label)
            fillRounded(cr, itemX - 2, bar.y + 4, width + 4, bar.height - 8, 5, detail, 0.08);
        const iconX = Math.round(itemX);
        const iconY = Math.round(middle - iconSize / 2);
        drawIcon(cr, lookupIcon(app, iconSize), iconX, iconY, iconSize, stacked, light);
        if (label) {
            setColor(cr, detail);
            cr.moveTo(...snapToPixel(cr, itemX + iconSize + labelGap, middle - label.height / 2));
            PangoCairo.show_layout(cr, label.layout);
        }
        itemX += width + spacing;
    }
}

export function addGroupingPreview(page, settings, connectSettings, {getMode, canShowLabels, previewTheme, positionKey}) {
    const dock = positionKey === 'dock-position';
    const roomy = _('Roomy Bar');
    const crowded = _('Crowded Bar');
    const appTitle = _('Editor');
    const windowTitles = [_('Notes'), _('Draft'), _('Outline')];
    let lookupIcon;
    const preview = addFeaturePreview(page, settings, connectSettings, {
        label: _('Preview of how windows from the same app appear on the bar'),
        keys: [
            positionKey,
            'hide-app-labels',
            'group-apps-label-font-size',
            'group-apps-label-font-weight',
            'group-apps-label-max-width',
            'group-apps-use-fixed-width',
        ],
        height: 100,
        setup: area => {
            lookupIcon = createPreviewIconLookup(area, connectSettings);
        },
        draw: (cr, _screen, width, height) => {
            const mode = getMode();
            const comparison = mode === 'when-full';
            const showLabels = canShowLabels() && (settings.isDefaultPanelWindows || !settings.get_boolean('hide-app-labels'));
            const labelStyle = showLabels ? readLabelStyle(settings) : null;
            const gap = comparison ? 14 : 0;
            const maxWidth = comparison ? 484 : showLabels ? 440 : 280;
            const totalWidth = Math.min(maxWidth, width - 32 - gap);
            if (totalWidth <= 0)
                return;
            const roomyWidth = comparison ? totalWidth * (showLabels ? 0.61 : 0.5) : totalWidth;
            const crowdedWidth = totalWidth - roomyWidth;
            const left = (width - totalWidth - gap) / 2;
            const barHeight = 44;
            const y = (height - barHeight) / 2 - (comparison ? 8 : 0);
            const bars = comparison
                ? [[left, roomyWidth, false, false, roomy], [left + roomyWidth + gap, crowdedWidth, true, true, crowded]]
                : [[left, roomyWidth, mode === 'always', false, '']];
            const light = previewTheme.isLight();
            for (const [x, barWidth, combined, isCrowded, caption] of bars) {
                const bar = {
                    x, y, width: barWidth, height: barHeight, radius: dock ? 14 : 8,
                    horizontal: true, position: 'bottom', floating: dock, dynamic: false,
                };
                previewTheme.paint(cr, bar);
                const titles = combined ? [appTitle] : windowTitles;
                drawWindowItems(cr, bar, {titles, combined, crowded: isCrowded, light, labelStyle, lookupIcon});
                if (caption)
                    drawPreviewText(cr, caption, x + 4, y + barHeight + 15, {size: 9});
            }
        },
    });
    previewTheme.watch(preview.redraw);
    return preview;
}
