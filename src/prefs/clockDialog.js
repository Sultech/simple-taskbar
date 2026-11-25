// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Gio from 'gi://Gio';
import GObject from 'gi://GObject';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {
    addToggleChoiceRow,
    createPreferencesDialogButton,
    PreferencesOptionsDialog,
    createSwitchRow,
} from './preferencesWidgets.js';
import {bindPanelLabels} from './panelLabels.js';
import {clockStyleKey} from '../shared/panelModeSettings.js';

export function createClockOptionsButton(settings) {
    return createPreferencesDialogButton(
        settings,
        _('Clock Options'),
        ClockOptionsDialog
    );
}

export const ClockOptionsDialog = GObject.registerClass(
class ClockOptionsDialog extends PreferencesOptionsDialog {
    constructor({settings, parent}) {
        super({
            settings,
            parent,
            title: _('Clock'),
            width: 560,
            height: 620,
        });

        this._styleKey = clockStyleKey(settings);
        const desktopSettings = new Gio.Settings({
            schema_id: 'org.gnome.desktop.interface',
        });
        const {addGroup, connectSettings} = this._dialogContent;

        const gnomeGroup = addGroup({
            title: _('GNOME Clock'),
            description: _('These GNOME settings also change the clock on the lock screen'),
        });
        gnomeGroup.add(createSwitchRow(desktopSettings, {
            key: 'clock-show-date',
            title: _('Show Date'),
        }));
        gnomeGroup.add(createSwitchRow(desktopSettings, {
            key: 'clock-show-weekday',
            title: _('Show Weekday'),
        }));
        gnomeGroup.add(createSwitchRow(desktopSettings, {
            key: 'clock-show-seconds',
            title: _('Show Seconds'),
        }));
        addToggleChoiceRow(
            gnomeGroup,
            desktopSettings,
            {
                key: 'clock-format',
                title: _('Time Format'),
                choices: [
                    {value: '24h', label: _('24-hour')},
                    {value: '12h', label: _('12-hour')},
                ],
            },
            connectSettings
        );

        const styleGroup = addGroup({
            title: _('Clock Style'),
        });
        const styleRow = addToggleChoiceRow(
            styleGroup,
            settings,
            {
                key: this._styleKey,
                title: _('Style'),
                choices: [
                    {value: 'gnome', label: _('GNOME')},
                    {value: 'windows', label: _('Windows')},
                ],
            },
            connectSettings
        );
        bindPanelLabels(settings, connectSettings, [
            [styleGroup, 'description', [
                _('Choose how the taskbar shows the time and date'),
                _('Choose how the panel shows the time and date'),
            ]],
            [styleRow, 'subtitle', [
                _('Windows uses a lighter font and stacks the time above the date or weekday when the taskbar has room'),
                _('Windows uses a lighter font and stacks the time above the date or weekday when the panel has room'),
            ]],
        ]);
        const dateOrderRow = addToggleChoiceRow(
            styleGroup,
            settings,
            {
                key: 'clock-date-order',
                title: _('Date Order'),
                subtitle: _('Order of the day, month and year in the Windows-style clock'),
                choices: [
                    {value: 'day-month-year', label: _('DD/MM/YYYY')},
                    {value: 'month-day-year', label: _('MM/DD/YYYY')},
                    {value: 'year-month-day', label: _('YYYY/MM/DD')},
                ],
            },
            connectSettings
        );
        const syncDateOrder = () => {
            dateOrderRow.sensitive =
                settings.get_string(this._styleKey) === 'windows' &&
                desktopSettings.get_boolean('clock-show-date');
        };
        connectSettings(settings, `changed::${this._styleKey}`, syncDateOrder);
        connectSettings(desktopSettings, 'changed::clock-show-date', syncDateOrder);
        syncDateOrder();
    }

    _resetKeys() {
        return [this._styleKey, 'clock-date-order'];
    }
}
);
