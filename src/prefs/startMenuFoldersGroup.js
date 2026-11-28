// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import {COMMON_FOLDERS} from '../shared/commonFolders.js';
import {commonFolderSwitchOptions} from './locationsGroup.js';
import {createCheckRow} from './preferencesWidgets.js';

export function createStartMenuFolderRows(settings) {
    return commonFolderSwitchOptions('start-menu').map(({subtitle, ...option}, index) => createCheckRow(settings, {
        ...option,
        tooltip: subtitle,
        iconName: `${COMMON_FOLDERS[index].iconName}-symbolic`,
        indented: true,
    }));
}
