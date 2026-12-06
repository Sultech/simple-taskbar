// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {positionIsVertical} from '../shared/panelPositionUtils.js';
import {addApplicationLabelRows} from './applicationLabelRows.js';
import {addGroupingPreview} from './applicationGroupingPreview.js';
import {addCardGroup, addCardSwitch, addIcon, expanderRows} from './panelShapeRows.js';
import {addComboRow} from './preferencesWidgets.js';

const COMBINE_KEY = 'combine-app-buttons-mode';
const XP_KEY = 'windows-xp-theme-enabled';

function addPinnedApps(page, settings, connectSettings, dock) {
    const card = addCardGroup(page, {title: _('Pinned Apps')});
    const separator = addCardSwitch(card, settings, {
        key: 'show-pinned-app-separator',
        title: _('Show Pinned App Separator'),
        tooltip: _('Show a line between pinned and running applications'),
        iconName: 'simple-taskbar-separator-symbolic',
    });
    const options = new Adw.ExpanderRow({
        title: _('Pinned App Options'),
        tooltip_text: _('Choose how pinned and running applications appear'),
    });
    card.add(addIcon(options, 'view-pin-symbolic'));
    const rows = expanderRows(options);
    const hidePinnedTooltip = dock
        ? _('Show pinned Dock applications only while they are running')
        : _('Show pinned applications only while they are running');
    addCardSwitch(rows, settings, {
        key: 'hide-pinned-taskbar-apps',
        title: _('Hide Pinned Applications'),
        tooltip: hidePinnedTooltip,
        iconName: 'view-conceal-symbolic',
    });
    addCardSwitch(rows, settings, {
        key: 'hide-pinned-secondary-monitors',
        title: _('Hide Pinned Applications on Secondary Monitors'),
        tooltip: _('Show pinned applications only on the primary monitor'),
        iconName: 'preferences-desktop-display-symbolic',
    });
    const hideUnpinned = addCardSwitch(rows, settings, {
        key: 'hide-unpinned-taskbar-apps',
        title: _('Hide Unpinned Applications'),
        tooltip: _('Show only pinned applications and their running windows'),
        iconName: 'view-grid-symbolic',
    });
    const launchersKey = 'use-pinned-apps-as-launchers';
    const launchers = addCardSwitch(rows, settings, {
        key: launchersKey,
        title: _('Use Pinned Apps as Application Launchers'),
        tooltip: _('Keep pinned applications as launchers and show running applications separately'),
        iconName: 'system-run-symbolic',
    });
    const keepTogether = addCardSwitch(rows, settings, {
        key: 'keep-pinned-app-windows-together',
        title: _('Keep Pinned Application Windows Together'),
        tooltip: _('Show every window of a pinned application beside it when windows are separate'),
        iconName: 'window-restore-symbolic',
    });
    addCardSwitch(rows, settings, {
        key: 'super-number-keybindings-enabled',
        title: _('Super+Number Shortcuts'),
        tooltip: _('Open pinned applications with Super+1 through Super+9'),
        iconName: 'preferences-desktop-keyboard-shortcuts-symbolic',
    });
    const sync = () => {
        const supported = !settings.get_boolean(XP_KEY);
        separator.visible = supported;
        hideUnpinned.visible = supported;
        launchers.visible = supported;
        keepTogether.visible = supported && !settings.get_boolean(launchersKey) &&
            settings.get_string(COMBINE_KEY) !== 'always';
    };
    for (const key of [XP_KEY, launchersKey, COMBINE_KEY])
        connectSettings(settings, `changed::${key}`, sync);
    sync();
    return card.group;
}

export function addApplicationGroupingRows({page, groups, settings, connectSettings, positionKey, previewTheme}) {
    const dock = positionKey === 'dock-position';
    const defaultPanel = Boolean(settings.isDefaultPanelWindows);
    const allowsAlways = () => !defaultPanel && !settings.get_boolean(XP_KEY);
    const getMode = () => {
        const mode = settings.get_string(COMBINE_KEY);
        return mode === 'always' && !allowsAlways() ? 'when-full' : mode;
    };
    const canShowLabels = () => getMode() !== 'always' && !positionIsVertical(settings.get_string(positionKey));
    const preview = addGroupingPreview(page, settings, connectSettings, {
        getMode, canShowLabels, previewTheme, positionKey,
    });
    const grouping = addCardGroup(page, {title: _('Window Grouping')});
    const separateChoices = [
        {value: 'when-full', label: _('Only When Full')},
        {value: 'never', label: _('Never')},
    ];
    const allChoices = [{value: 'always', label: _('Always')}, ...separateChoices];
    const row = addComboRow(grouping, settings, {
        key: COMBINE_KEY,
        title: _('Combine Windows'),
        choicesProvider: () => allowsAlways() ? allChoices : separateChoices,
        choicesChangedKey: XP_KEY,
        getValue: getMode,
    }, connectSettings);
    row.tooltip_text = _('Choose when windows share one application icon');
    addIcon(row, 'view-restore-symbolic');
    groups.push(preview, grouping.group);

    const labels = addCardGroup(page, {title: _('Window Labels')});
    const labelOptions = new Adw.ExpanderRow({
        title: _('Label Options'),
        tooltip_text: _('Customize the titles shown beside individual windows'),
    });
    labels.add(addIcon(labelOptions, 'font-x-generic-symbolic'));
    const rows = {add: labelRow => labelOptions.add_row(labelRow)};
    addApplicationLabelRows(settings, connectSettings, {fontRows: rows, widthRows: rows, forceLabels: defaultPanel});

    const syncLabels = () => {
        labels.group.visible = grouping.group.visible && !settings.get_boolean(XP_KEY) && canShowLabels();
    };
    const sync = () => {
        preview.redraw();
        syncLabels();
    };
    grouping.group.connect('notify::visible', syncLabels);
    connectSettings(settings, `changed::${positionKey}`, syncLabels);
    for (const key of [XP_KEY, COMBINE_KEY])
        connectSettings(settings, `changed::${key}`, sync);
    sync();

    if (!defaultPanel)
        groups.push(addPinnedApps(page, settings, connectSettings, dock));
}
