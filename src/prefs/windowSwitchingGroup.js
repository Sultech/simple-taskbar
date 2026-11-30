// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {roundedRectangle, setColor} from './choiceCards.js';
import {
    PREVIEW_OVERLAY,
    PREVIEW_SELECTED,
    addFeaturePreview,
    drawPreviewPointer,
    drawPreviewScreen,
} from './featurePreview.js';
import {PREVIEW_ICON_COLORS, addCardGroup, addCardSwitch, addIcon} from './panelShapeRows.js';
import {addSliderRow} from './sliderRow.js';

const CARD = [0.36, 0.36, 0.38];
const PREVIEW_WINDOWS = [
    {aspect: 1.6, monitor: 0, workspace: 0},
    {aspect: 1.3, monitor: 1, workspace: 0},
    {aspect: 0.8, monitor: 0, workspace: 0},
    {aspect: 1.5, monitor: 1, workspace: 1},
    {aspect: 1.2, monitor: 0, workspace: 1},
    {aspect: 1.7, monitor: 1, workspace: 0},
];

function layoutCards(cardHeight, maxWidth, gap) {
    const rows = [[]];
    let rowWidth = 0;
    for (const window of PREVIEW_WINDOWS) {
        const width = cardHeight * window.aspect;
        if (rows.at(-1).length && rowWidth + gap + width > maxWidth) {
            rows.push([]);
            rowWidth = 0;
        }
        rowWidth += (rows.at(-1).length ? gap : 0) + width;
        rows.at(-1).push({window, width});
    }
    const widths = rows.map(row => row.reduce((total, item) => total + item.width, 0) + gap * (row.length - 1));
    return {rows, widths, height: rows.length * cardHeight + (rows.length - 1) * gap};
}

function drawGridSwitcher(cr, screen, settings) {
    const gap = 6;
    const padding = 10;
    const maxInnerWidth = screen.width * 0.9 - padding * 2;
    const maxInnerHeight = screen.height * 0.82 - padding * 2;
    const size = settings.get_int('grid-alt-tab-max-card-size');
    let cardHeight = 14 + (size - 120) / 380 * 30;
    let layout = layoutCards(cardHeight, maxInnerWidth, gap);
    while (layout.height > maxInnerHeight) {
        cardHeight *= 0.92;
        layout = layoutCards(cardHeight, maxInnerWidth, gap);
    }
    const width = Math.max(...layout.widths) + padding * 2;
    const height = layout.height + padding * 2;
    const left = screen.x + (screen.width - width) / 2;
    const top = screen.y + (screen.height - height) / 2;
    roundedRectangle(cr, left, top, width, height, 10);
    setColor(cr, PREVIEW_OVERLAY, 0.85);
    cr.fill();
    const isolateWorkspaces = settings.get_boolean('grid-alt-tab-isolate-workspaces');
    const isolateMonitors = settings.get_boolean('grid-alt-tab-isolate-monitors');
    let index = 0;
    let selected = false;
    layout.rows.forEach((row, rowIndex) => {
        let x = left + (width - layout.widths[rowIndex]) / 2;
        const y = top + padding + rowIndex * (cardHeight + gap);
        for (const {window, width: cardWidth} of row) {
            const included = (!isolateWorkspaces || window.workspace === 0) &&
                (!isolateMonitors || window.monitor === 0);
            const alpha = included ? 1 : 0.2;
            roundedRectangle(cr, x, y, cardWidth, cardHeight, 4);
            setColor(cr, CARD, alpha);
            cr.fill();
            const icon = Math.min(cardHeight * 0.32, 12);
            roundedRectangle(cr, x + (cardWidth - icon) / 2, y + cardHeight - icon - 3, icon, icon, icon * 0.25);
            setColor(cr, PREVIEW_ICON_COLORS[index % PREVIEW_ICON_COLORS.length], alpha);
            cr.fill();
            if (included && !selected) {
                roundedRectangle(cr, x - 2, y - 2, cardWidth + 4, cardHeight + 4, 6);
                setColor(cr, PREVIEW_SELECTED);
                cr.setLineWidth(2);
                cr.stroke();
                selected = true;
            }
            x += cardWidth + gap;
            index++;
        }
    });
}

function drawAppSwitcher(cr, screen) {
    const icon = Math.min(screen.width / 9, 28);
    const gap = icon * 0.35;
    const width = PREVIEW_ICON_COLORS.length * icon + (PREVIEW_ICON_COLORS.length - 1) * gap + 20;
    const height = icon + 20;
    const left = screen.x + (screen.width - width) / 2;
    const top = screen.y + (screen.height - height) / 2;
    roundedRectangle(cr, left, top, width, height, 10);
    setColor(cr, PREVIEW_OVERLAY, 0.85);
    cr.fill();
    PREVIEW_ICON_COLORS.forEach((color, index) => {
        const x = left + 10 + index * (icon + gap);
        roundedRectangle(cr, x, top + 10, icon, icon, icon * 0.24);
        setColor(cr, color);
        cr.fill();
        if (index === 0) {
            roundedRectangle(cr, x - 3, top + 7, icon + 6, icon + 6, 6);
            setColor(cr, PREVIEW_SELECTED);
            cr.setLineWidth(2);
            cr.stroke();
        }
    });
}

function addWindowSwitchingPreview(page, settings, connectSettings) {
    addFeaturePreview(page, settings, connectSettings, {
        label: _('Preview of the window switcher'),
        keys: ['grid-alt-tab-enabled', 'grid-alt-tab-max-card-size', 'grid-alt-tab-isolate-workspaces', 'grid-alt-tab-isolate-monitors'],
        draw: (cr, screen) => {
            drawPreviewScreen(cr, screen);
            if (settings.get_boolean('grid-alt-tab-enabled'))
                drawGridSwitcher(cr, screen, settings);
            else
                drawAppSwitcher(cr, screen);
            drawPreviewPointer(cr, screen.x + screen.width * 0.92, screen.y + screen.height * 0.84);
        },
    });
}

export function addWindowSwitchingGroup(page, settings, connectSettings) {
    addWindowSwitchingPreview(page, settings, connectSettings);
    const card = addCardGroup(page, {title: _('Alt-Tab Switcher')});
    const enabledSwitch = addCardSwitch(card, settings, {
        key: 'grid-alt-tab-enabled',
        title: _('Grid Alt-Tab'),
        tooltip: _('Replace GNOME’s application switcher with a grid of live window previews'),
        iconName: 'focus-windows-symbolic',
    });
    const cardSizeRow = addSliderRow(card, settings, {
        key: 'grid-alt-tab-max-card-size',
        title: _('Maximum Preview Size'),
        lower: 120,
        upper: 500,
        step: 10,
    }, connectSettings);
    cardSizeRow.tooltip_text = _('Largest preview height in pixels; widths follow each window’s shape');
    addIcon(cardSizeRow, 'zoom-in-symbolic');
    const dependentRows = [
        cardSizeRow,
        addCardSwitch(card, settings, {
            key: 'grid-alt-tab-isolate-workspaces',
            title: _('Isolate Workspaces'),
            tooltip: _('Show windows from the current workspace instead of all workspaces'),
            iconName: 'preferences-desktop-multitasking-symbolic',
        }),
        addCardSwitch(card, settings, {
            key: 'grid-alt-tab-isolate-monitors',
            title: _('Isolate Monitors'),
            tooltip: _('Show only windows from the monitor displaying the switcher'),
            iconName: 'video-display-symbolic',
        }),
        addCardSwitch(card, settings, {
            key: 'grid-alt-tab-show-on-primary-monitor',
            title: _('Show on Primary Monitor'),
            tooltip: _('Always display the switcher on the primary monitor'),
            iconName: 'preferences-desktop-display-symbolic',
        }),
    ];
    const syncRows = () => {
        for (const row of dependentRows)
            row.visible = enabledSwitch.active;
    };
    enabledSwitch.connect('notify::active', syncRows);
    syncRows();
}
