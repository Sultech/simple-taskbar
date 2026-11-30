// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {addIcon} from './panelShapeRows.js';
import {addComboRow, createSwitchRow} from './preferencesWidgets.js';
import {addSliderRow} from './sliderRow.js';

export function addApplicationLabelRows(settings, connectSettings, {fontRows, widthRows, forceLabels}) {
    const addDetails = (row, description, iconName) => {
        row.tooltip_text = description;
        return addIcon(row, iconName);
    };
    if (!forceLabels) {
        const hideLabels = createSwitchRow(settings, {key: 'hide-app-labels', title: _('Hide App Labels')});
        hideLabels.tooltip_text = _('Hide window titles beside application icons');
        fontRows.add(addIcon(hideLabels, 'view-conceal-symbolic'));
    }

    const fontSize = addSliderRow(fontRows, settings, {
        key: 'group-apps-label-font-size',
        title: _('Label Font Size'),
        subtitle: '',
        lower: 6,
        upper: 24,
    }, connectSettings);
    addDetails(fontSize, _('Application title font size in pixels'), 'font-x-generic-symbolic');

    const fontWeight = addComboRow(fontRows, settings, {
        key: 'group-apps-label-font-weight',
        title: _('Label Font Weight'),
        choices: [
            {value: 'inherit', label: _('Inherit from Theme')},
            {value: 'normal', label: _('Normal')},
            {value: 'lighter', label: _('Lighter')},
            {value: 'bold', label: _('Bold')},
            {value: 'bolder', label: _('Bolder')},
        ],
    }, connectSettings);
    addDetails(fontWeight, _('Choose the application title font weight'), 'format-text-bold-symbolic');

    const maxWidth = addSliderRow(widthRows, settings, {
        key: 'group-apps-label-max-width',
        title: _('Maximum Label Width'),
        subtitle: '',
        lower: 30,
        upper: 1000,
        curve: 2,
        step: 10,
    }, connectSettings);
    addDetails(maxWidth, _('Maximum application title width in pixels'), 'object-flip-horizontal-symbolic');

    const fixedWidth = createSwitchRow(settings, {key: 'group-apps-use-fixed-width', title: _('Use Fixed Label Width')});
    widthRows.add(addDetails(fixedWidth, _('Use the maximum label width for every application'), 'simple-taskbar-fixed-width-symbolic'));

    if (!forceLabels) {
        const sync = () => {
            const visible = !settings.get_boolean('hide-app-labels');
            for (const row of [fontSize, fontWeight, maxWidth, fixedWidth])
                row.visible = visible;
        };
        connectSettings(settings, 'changed::hide-app-labels', sync);
        sync();
    }
}
