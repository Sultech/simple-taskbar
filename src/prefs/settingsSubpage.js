// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';

export class SettingsPage {
    constructor(title) {
        this.page = new Adw.PreferencesPage({title});
    }

    add(group) {
        this.page.add(group);
    }

    addGroup(params) {
        const group = new Adw.PreferencesGroup(params);
        this.add(group);
        return group;
    }
}

export class SettingsSubpage extends SettingsPage {
    constructor(window, section, {title, subtitle = '', iconName}) {
        super(title);
        this._groups = [];
        this.row = window._preferencesLayout.addSubpage(section, {
            title,
            tooltip: subtitle,
            iconName,
            page: this.page,
        });
        window._settingsSearch.addSubpage({
            page: this.page,
            row: this.row,
        });
    }

    add(group) {
        super.add(group);
        this._groups.push(group);
        group.connect('notify::visible', () => this._syncRowVisibility());
        this._syncRowVisibility();
    }

    _syncRowVisibility() {
        this.row.visible = this._groups.some(group => group.visible);
    }
}

export function addSettingsSubpages(window, section, rows) {
    const subpages = {};
    for (const {id, ...row} of rows)
        subpages[id] = new SettingsSubpage(window, section, row);
    return subpages;
}
