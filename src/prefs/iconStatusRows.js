// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {
    NOTIFICATION_BADGE_POSITION,
    NOTIFICATION_BADGE_SETTINGS,
    PROGRESS_BAR_SETTINGS,
} from '../shared/iconOverlaySettings.js';
import {addIcon} from './panelShapeRows.js';
import {
    addColorRow,
    addComboRow,
    createStateChoiceRow,
    createSwitchExpanderRow,
} from './preferencesWidgets.js';
import {addSliderRow} from './sliderRow.js';

function addBooleanChoice(rows, settings, connectSettings, {key, title, tooltip, iconName, labels: [onLabel, offLabel]}) {
    const row = createStateChoiceRow(settings, connectSettings, {
        title,
        tooltip,
        choices: [{value: true, label: onLabel}, {value: false, label: offLabel}],
        getValue: () => settings.get_boolean(key),
        setValue: value => settings.set_boolean(key, value),
        changedKeys: [key],
    });
    rows.add(addIcon(row, iconName));
}

export function createProgressBarRow(settings, connectSettings) {
    const expander = createSwitchExpanderRow(settings, {
        title: _('Show Progress Bars'),
        getKey: () => 'show-progress-bars',
    }, connectSettings);
    expander.tooltip_text = _('Display file transfer and install progress on application icons');
    const rows = {add: row => expander.add_row(row)};
    addBooleanChoice(rows, settings, connectSettings, {
        key: PROGRESS_BAR_SETTINGS.followIndicatorColors,
        title: _('Color'),
        tooltip: _('Use the running indicator colors or a color of your own'),
        iconName: 'color-select-symbolic',
        labels: [_('Indicator'), _('Custom')],
    });
    const colorRow = addColorRow(rows, settings, {key: PROGRESS_BAR_SETTINGS.color, title: _('Custom Color')}, connectSettings);
    addIcon(colorRow, 'color-select-symbolic');
    addBooleanChoice(rows, settings, connectSettings, {
        key: PROGRESS_BAR_SETTINGS.automaticThickness,
        title: _('Thickness'),
        tooltip: _('Scale the thickness with the icon size or choose it yourself'),
        iconName: 'object-flip-vertical-symbolic',
        labels: [_('Automatic'), _('Custom')],
    });
    const thicknessRow = addSliderRow(rows, settings, {
        key: PROGRESS_BAR_SETTINGS.thickness,
        title: _('Custom Thickness'),
        lower: 1,
        upper: 8,
    }, connectSettings);
    thicknessRow.tooltip_text = _('Fill thickness of the progress bar in pixels');
    addIcon(thicknessRow, 'object-flip-vertical-symbolic');
    const sync = () => {
        colorRow.visible = !settings.get_boolean(PROGRESS_BAR_SETTINGS.followIndicatorColors);
        thicknessRow.visible = !settings.get_boolean(PROGRESS_BAR_SETTINGS.automaticThickness);
    };
    for (const key of [PROGRESS_BAR_SETTINGS.followIndicatorColors, PROGRESS_BAR_SETTINGS.automaticThickness])
        connectSettings(settings, `changed::${key}`, sync);
    sync();
    expander.expanded = false;
    return addIcon(expander, 'content-loading-symbolic');
}

export function createNotificationBadgeRow(settings, connectSettings) {
    const expander = createSwitchExpanderRow(settings, {
        title: _('Show Notification Badges'),
        getKey: () => 'show-notification-badges',
    }, connectSettings);
    expander.tooltip_text = _('Display unread counts on application icons');
    const rows = {add: row => expander.add_row(row)};
    const sizeRow = addSliderRow(rows, settings, {
        key: NOTIFICATION_BADGE_SETTINGS.size,
        unit: '%',
        title: _('Badge Size'),
        lower: 50,
        upper: 200,
        step: 5,
    }, connectSettings);
    sizeRow.tooltip_text = _('Percentage of the automatic badge size');
    addIcon(sizeRow, 'zoom-in-symbolic');
    const positionRow = addComboRow(rows, settings, {
        key: NOTIFICATION_BADGE_SETTINGS.position,
        title: _('Badge Position'),
        choices: [
            {value: NOTIFICATION_BADGE_POSITION.TOP_RIGHT, label: _('Top Right')},
            {value: NOTIFICATION_BADGE_POSITION.TOP_LEFT, label: _('Top Left')},
            {value: NOTIFICATION_BADGE_POSITION.BOTTOM_RIGHT, label: _('Bottom Right')},
            {value: NOTIFICATION_BADGE_POSITION.BOTTOM_LEFT, label: _('Bottom Left')},
        ],
    }, connectSettings);
    addIcon(positionRow, 'find-location-symbolic');
    expander.expanded = false;
    return addIcon(expander, 'preferences-system-notifications-symbolic');
}
