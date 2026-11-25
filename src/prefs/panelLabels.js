// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import {usesPanelName} from '../shared/panelModeSettings.js';

const MODE_KEYS = [
    'default-gnome-panel', 'dock-mode', 'macos-dock-theme-enabled',
    'windows-10-theme-enabled', 'windows-xp-theme-enabled',
];

export function panelLabel(settings, label) {
    return Array.isArray(label) ? label[Number(usesPanelName(settings))] : label;
}

export function watchPanelLabels(settings, connectSettings, sync) {
    const update = () => sync(usesPanelName(settings));
    for (const key of MODE_KEYS)
        connectSettings(settings, `changed::${key}`, update);
    update();
}

export function bindPanelLabels(settings, connectSettings, entries) {
    const update = panel => {
        for (const [widget, property, label] of entries)
            widget[property] = Array.isArray(label) ? label[Number(panel)] : label;
    };
    if (entries.some(([, , label]) => Array.isArray(label)))
        watchPanelLabels(settings, connectSettings, update);
    else
        update(false);
}
