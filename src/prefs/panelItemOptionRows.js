// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Gio from 'gi://Gio';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {START_BUTTON_LOCATION_KEY, clockStyleKey, dynamicTaskbarEnabled, startButtonAlignmentKey, startButtonInPanel} from '../shared/panelModeSettings.js';
import {defaultPanelWindowsEnabled} from '../shared/panelApplicationVisibility.js';
import {startButtonPlaced, startButtonPositionChoosable} from '../shared/startButtonLocation.js';
import {bindPanelLabels} from './panelLabels.js';
import {addCardSwitch, addCardSwitchExpander, addIcon, expanderRows} from './panelShapeRows.js';
import {addColorRow, addComboRow, addToggleChoiceRow, createStateChoiceRow, createSwitchRow} from './preferencesWidgets.js';
import {setUnavailableReason} from './availabilityNotices.js';
import {isDefaultPanelWithoutDock} from '../shared/panelModeProfiles.js';
import {addSliderRow} from './sliderRow.js';

export function addClockOptionRows(rows, settings, connectSettings) {
    const desktopSettings = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
    const gnomeTooltip = _('This GNOME setting also changes the clock on the lock screen');
    for (const [key, title, iconName] of [
        ['clock-show-date', _('Show Date'), 'x-office-calendar-symbolic'],
        ['clock-show-weekday', _('Show Weekday'), 'x-office-calendar-symbolic'],
        ['clock-show-seconds', _('Show Seconds'), 'preferences-system-time-symbolic'],
    ])
        addCardSwitch(rows, desktopSettings, {key, title, tooltip: gnomeTooltip, iconName});
    const formatRow = addToggleChoiceRow(rows, desktopSettings, {
        key: 'clock-format',
        title: _('Time Format'),
        choices: [
            {value: '24h', label: _('24-hour')},
            {value: '12h', label: _('12-hour')},
        ],
    }, connectSettings);
    formatRow.tooltip_text = gnomeTooltip;
    addIcon(formatRow, 'preferences-system-time-symbolic');
    const styleRow = createStateChoiceRow(settings, connectSettings, {
        title: _('Clock Style'),
        choices: [
            {value: 'gnome', label: _('GNOME')},
            {value: 'windows', label: _('Windows')},
        ],
        getValue: () => settings.get_string(clockStyleKey(settings)),
        setValue: value => settings.set_string(clockStyleKey(settings), value),
        changedKeys: ['clock-style', 'default-panel-clock-style', 'default-gnome-panel'],
    });
    rows.add(styleRow);
    addIcon(styleRow, 'font-x-generic-symbolic');
    bindPanelLabels(settings, connectSettings, [[styleRow, 'tooltip_text', [
        _('Windows uses a lighter font and stacks the time above the date or weekday when the taskbar has room'),
        _('Windows uses a lighter font and stacks the time above the date or weekday when the panel has room'),
    ]]]);
    const dateOrderRow = addComboRow(rows, settings, {
        key: 'clock-date-order',
        title: _('Date Order'),
        choices: [
            {value: 'day-month-year', label: _('DD/MM/YYYY')},
            {value: 'month-day-year', label: _('MM/DD/YYYY')},
            {value: 'year-month-day', label: _('YYYY/MM/DD')},
        ],
    }, connectSettings);
    dateOrderRow.tooltip_text = _('Order of the day, month and year in the Windows-style clock');
    addIcon(dateOrderRow, 'x-office-calendar-symbolic');
    const syncDateOrder = () => {
        dateOrderRow.visible = settings.get_string(clockStyleKey(settings)) === 'windows' &&
            desktopSettings.get_boolean('clock-show-date');
    };
    for (const key of ['clock-style', 'default-panel-clock-style', 'default-gnome-panel'])
        connectSettings(settings, `changed::${key}`, syncDateOrder);
    connectSettings(desktopSettings, 'changed::clock-show-date', syncDateOrder);
    syncDateOrder();
}

export function addFocusedAppOptionRows(rows, settings, connectSettings) {
    const labelRow = addComboRow(rows, settings, {
        key: 'focused-app-label',
        title: _('Label Text'),
        choices: [
            {value: 'app-name', label: _('Application Name')},
            {value: 'window-title', label: _('Window Title')},
            {value: 'app-name-and-title', label: _('Application Name and Window Title')},
        ],
    }, connectSettings);
    labelRow.tooltip_text = _('Choose what the focused application shows');
    addIcon(labelRow, 'font-x-generic-symbolic');
    const widthRow = addSliderRow(rows, settings, {
        key: 'focused-app-max-width',
        title: _('Maximum Width'),
        lower: 80,
        upper: 800,
        curve: 2,
        step: 10,
    }, connectSettings);
    widthRow.tooltip_text = _('Longer labels are shortened with an ellipsis');
    addIcon(widthRow, 'object-flip-horizontal-symbolic');
}

export function addShowDesktopOptionRows(rows, settings, connectSettings) {
    addCardSwitch(rows, settings, {
        key: 'show-desktop-cancel-on-restore',
        title: _('Cancel When a Window Is Restored'),
        tooltip: _('The next click hides visible windows instead of restoring the others'),
        iconName: 'view-restore-symbolic',
    });
    const widthRow = addSliderRow(rows, settings, {
        key: 'show-desktop-button-width',
        title: _('Button Width'),
        lower: 1,
        upper: 40,
    }, connectSettings);
    bindPanelLabels(settings, connectSettings, [[widthRow, 'tooltip_text', [
        _('Width in pixels; height is used when the taskbar or Dock is vertical'),
        _('Width in pixels; height is used when the panel or Dock is vertical'),
    ]]]);
    addIcon(widthRow, 'simple-taskbar-side-padding-symbolic');
    addCardSwitch(rows, settings, {
        key: 'show-desktop-button-invisible',
        title: _('Invisible Button'),
        tooltip: _('Leave the button undrawn while it stays clickable and still highlights on hover'),
        iconName: 'view-conceal-symbolic',
    });
    const customColorSwitch = addCardSwitchExpander(rows, settings, {
        key: 'show-desktop-button-custom-line-color-enabled',
        title: _('Custom Separator Color'),
        tooltip: _('Use a chosen color for the Show Desktop separator'),
        iconName: 'color-select-symbolic',
    }, connectSettings);
    const colorRow = addColorRow(expanderRows(customColorSwitch), settings, {
        key: 'show-desktop-button-custom-line-color',
        title: _('Separator Color'),
    }, connectSettings);
    addIcon(colorRow, 'color-select-symbolic');
    const sync = () => {
        const drawn = !settings.get_boolean('show-desktop-button-invisible');
        customColorSwitch.visible = drawn;
    };
    connectSettings(settings, 'changed::show-desktop-button-invisible', sync);
    sync();
}

export function startButtonPositionReason(settings) {
    if (startButtonPositionChoosable(settings))
        return '';
    if (dynamicTaskbarEnabled(settings))
        return _('Not used with the Fit to Contents shape');
    if (isDefaultPanelWithoutDock(settings) && !startButtonInPanel(settings))
        return _('Needs Location set to Panel');
    return _('Needs the Full Width shape');
}

export function startButtonFollowReason(settings) {
    const reason = startButtonPositionReason(settings);
    if (reason || !startButtonInPanel(settings) || defaultPanelWindowsEnabled(settings))
        return reason;
    return settings.get_boolean('default-panel-show-running-windows')
        ? _('Needs the top or bottom position')
        : _('Needs Show Running Windows');
}

export function startButtonPlacedReason(settings) {
    return startButtonPlaced(settings) ? '' : _('Needs Location set to Panel');
}

export function addStartButtonOptionRows(rows, settings, connectSettings) {
    const followSwitch = createStartButtonAlignmentRow(settings, connectSettings, {
        title: _('Follow Application Alignment'),
        tooltip_text: _('Move the Start button with the application icons; turn off to choose its position'),
    });
    rows.add(addIcon(followSwitch, 'simple-taskbar-icon-alignment-symbolic'));
    const startMenuSwitch = addCardSwitch(rows, settings, {
        key: 'windows-start-menu-enabled',
        title: _('Eleven Start Menu'),
        tooltip: _('Replace the GNOME app grid with an Eleven-style menu'),
        iconName: 'simple-taskbar-start-button-symbolic',
    });
    const sync = () => {
        const windowsXp = settings.get_boolean('windows-xp-theme-enabled');
        followSwitch.visible = !windowsXp;
        startMenuSwitch.visible = !windowsXp;
        const placedReason = startButtonPlacedReason(settings);
        setUnavailableReason(followSwitch, placedReason || startButtonFollowReason(settings));
        setUnavailableReason(startMenuSwitch, placedReason);
    };
    for (const key of [
        'default-gnome-panel',
        'dock-mode',
        'dock-panel-mode',
        'taskbar-dynamic',
        'windows-xp-theme-enabled',
        'default-panel-show-running-windows',
        'panel-position',
        START_BUTTON_LOCATION_KEY,
    ])
        connectSettings(settings, `changed::${key}`, sync);
    sync();
}

export function createStartButtonAlignmentRow(settings, connectSettings, {title, tooltip_text}) {
    const row = createSwitchRow(settings, {
        title,
        getKey: () => startButtonAlignmentKey(settings, 'start-button-follow-app-alignment'),
        keyChangedKeys: ['default-gnome-panel', START_BUTTON_LOCATION_KEY],
    }, connectSettings);
    row.tooltip_text = tooltip_text;
    return row;
}
