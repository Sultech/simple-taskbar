// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Gio from 'gi://Gio';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {roundedRectangle, setColor} from './choiceCards.js';
import {addFeaturePreview} from './featurePreview.js';
import {PREVIEW_ICON_COLORS, addCardGroup, addIcon} from './panelShapeRows.js';
import {addSpinRow, addToggleChoiceRow} from './preferencesWidgets.js';
import {extensionEnabled} from '../shared/settingsUtils.js';

const V_SHELL_UUID = 'vertical-workspaces@G-dH.github.com';
const AUTOMATIC_GRID = {columns: 8, rows: 3};
const SEARCH_BAR = [0.24, 0.24, 0.26];
const PAGE_DOT = [0.45, 0.45, 0.47];

export function drawAppGrid(cr, {x, y, width, height}, {columns, rows}) {
    const scale = height / 200;
    const centerX = x + width / 2;
    const searchWidth = Math.min(width * 0.36, 220 * scale);
    roundedRectangle(cr, centerX - searchWidth / 2, y + 14 * scale, searchWidth, 18 * scale, 9 * scale);
    setColor(cr, SEARCH_BAR);
    cr.fill();
    const top = y + 44 * scale;
    const bottom = y + height - 26 * scale;
    const cell = Math.min(width * 0.84 / columns, (bottom - top) / rows);
    const icon = cell * 0.62;
    const left = centerX - cell * columns / 2;
    const gridTop = top + (bottom - top - cell * rows) / 2;
    for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
            const color = PREVIEW_ICON_COLORS[(row * columns + column + row) % PREVIEW_ICON_COLORS.length];
            roundedRectangle(cr, left + column * cell + (cell - icon) / 2, gridTop + row * cell + (cell - icon) / 2,
                icon, icon, icon * 0.24);
            setColor(cr, color);
            cr.fill();
        }
    }
    for (let dot = 0; dot < 3; dot++) {
        cr.arc(centerX + (dot - 1) * 14 * scale, y + height - 13 * scale, (dot === 0 ? 4 : 3) * scale, 0, 2 * Math.PI);
        setColor(cr, PAGE_DOT, dot === 0 ? 1 : 0.5);
        cr.fill();
    }
}

function addAppGridPreview(page, settings, connectSettings) {
    return addFeaturePreview(page, settings, connectSettings, {
        label: _('Preview of the app grid'),
        keys: ['app-grid-layout', 'app-grid-columns', 'app-grid-rows'],
        draw: (cr, _screen, width, height) => drawAppGrid(cr, {x: 0, y: 0, width, height}, appGridSize(settings)),
    });
}

export function appGridSize(settings) {
    return settings.get_string('app-grid-layout') === 'custom'
        ? {columns: settings.get_int('app-grid-columns'), rows: settings.get_int('app-grid-rows')}
        : AUTOMATIC_GRID;
}

export function addAppGridGroup(page, settings, connectSettings) {
    const preview = addAppGridPreview(page, settings, connectSettings);
    const card = addCardGroup(page);
    const layoutRow = addToggleChoiceRow(card, settings, {
        key: 'app-grid-layout',
        title: _('Layout'),
        choices: [
            {value: 'auto', label: _('Automatic')},
            {value: 'custom', label: _('Custom')},
        ],
    }, connectSettings);
    layoutRow.tooltip_text = _('Columns and rows of the GNOME app grid in every mode');
    addIcon(layoutRow, 'view-app-grid-symbolic');
    const columnsRow = addSpinRow(card, settings, {
        key: 'app-grid-columns',
        title: _('Columns'),
        lower: 2,
        upper: 12,
    }, connectSettings);
    columnsRow.tooltip_text = _('Applications across each page');
    addIcon(columnsRow, 'view-dual-symbolic');
    const rowsRow = addSpinRow(card, settings, {
        key: 'app-grid-rows',
        title: _('Rows'),
        lower: 2,
        upper: 10,
    }, connectSettings);
    rowsRow.tooltip_text = _('Applications down each page');
    addIcon(rowsRow, 'view-continuous-symbolic');
    const shellSettings = new Gio.Settings({schema_id: 'org.gnome.shell'});
    const syncRows = () => {
        const available = !extensionEnabled(shellSettings, V_SHELL_UUID);
        const custom = settings.get_string('app-grid-layout') === 'custom';
        card.group.description = available ? '' : _('V-Shell manages the app grid while it is enabled');
        preview.visible = available;
        layoutRow.visible = available;
        columnsRow.visible = available && custom;
        rowsRow.visible = available && custom;
    };
    connectSettings(settings, 'changed::app-grid-layout', syncRows);
    connectSettings(shellSettings, 'changed::enabled-extensions', syncRows);
    connectSettings(shellSettings, 'changed::disabled-extensions', syncRows);
    syncRows();
}
