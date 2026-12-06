// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import {openCustomShortcutDialog} from './preferencesDialogs.js';
import {addCardSwitch, addIcon} from './panelShapeRows.js';
import {setButtonIcon} from './preferencesWidgets.js';
import {setUnavailableReason} from './availabilityNotices.js';

function createShortcutRow(window, settings, connectSettings, {title, key, fallbackAccelerator = ''}) {
    const label = new Gtk.ShortcutLabel({
        disabled_text: _('Not set'),
        valign: Gtk.Align.CENTER,
    });
    const editButton = new Gtk.Button({
        tooltip_text: _('Set custom shortcut'),
        valign: Gtk.Align.CENTER,
    });
    setButtonIcon(editButton, 'document-edit-symbolic');
    const clearButton = new Gtk.Button({
        tooltip_text: _('Clear custom shortcut'),
        valign: Gtk.Align.CENTER,
    });
    setButtonIcon(clearButton, 'edit-clear-symbolic');
    const row = new Adw.ActionRow({title, activatable_widget: editButton});
    row.add_suffix(label);
    row.add_suffix(clearButton);
    row.add_suffix(editButton);

    const syncShortcut = () => {
        const [accelerator] = settings.get_strv(key);
        label.accelerator = accelerator ?? fallbackAccelerator;
        clearButton.visible = Boolean(accelerator);
    };
    editButton.connect('clicked', () => openCustomShortcutDialog(window, key));
    clearButton.connect('clicked', () => settings.set_strv(key, []));
    connectSettings(settings, `changed::${key}`, syncShortcut);
    syncShortcut();
    return row;
}

export function addStartMenuKeybindingRows({window, settings, connectSettings, card, anyMenuEnabled,
    needsElevenReason, onElevenChanged, spotlightSwitch}) {
    const superKeyRow = addCardSwitch(card, settings, {
        key: 'start-menu-super-key',
        title: _('Super Opens Start Menu'),
        tooltip: _('Use Super for the Start Menu and move the Overview to Super+Tab or your own shortcut'),
        iconName: 'input-keyboard-symbolic',
    });

    const overviewShortcutRow = createShortcutRow(window, settings, connectSettings, {
        title: _('Overview Shortcut'),
        key: 'overview-custom-hotkey',
        fallbackAccelerator: '<Super>Tab',
    });
    overviewShortcutRow.tooltip_text = _('Opens the Overview while Super opens the Start Menu; clear it to use Super+Tab');
    card.add(addIcon(overviewShortcutRow, 'view-app-grid-symbolic'));

    const superTabRow = addCardSwitch(card, settings, {
        key: 'start-menu-super-tab',
        title: _('Super+Tab Opens Start Menu'),
        tooltip: _('Use GNOME’s application-switch shortcut for the Start Menu'),
        iconName: 'input-keyboard-symbolic',
    });

    const customShortcutRow = createShortcutRow(window, settings, connectSettings, {
        title: _('Custom Start Menu Shortcut'),
        key: 'start-menu-custom-hotkey',
    });
    customShortcutRow.tooltip_text = _('Choose any unused keyboard shortcut; none is assigned by default');
    card.add(addIcon(customShortcutRow, 'preferences-desktop-keyboard-shortcuts-symbolic'));

    const spotlightShortcutRow = createShortcutRow(window, settings, connectSettings, {
        title: _('Spotlight Shortcut'),
        key: 'spotlight-hotkey',
    });
    spotlightShortcutRow.tooltip_text = _('If GNOME’s input source switching uses the same shortcut, Spotlight takes it over while it is on');
    card.add(addIcon(spotlightShortcutRow, 'system-search-symbolic'));

    const updateShortcutRows = () => {
        const anyMenu = anyMenuEnabled();
        const windowsXp = settings.get_boolean('windows-xp-theme-enabled');
        const needsEleven = needsElevenReason();
        superKeyRow.visible = !windowsXp;
        setUnavailableReason(superKeyRow, needsEleven);
        setUnavailableReason(superTabRow, needsEleven);
        overviewShortcutRow.visible = superKeyRow.active;
        setUnavailableReason(overviewShortcutRow, needsEleven);
        customShortcutRow.visible = !windowsXp;
        setUnavailableReason(customShortcutRow, needsEleven ||
            (anyMenu && (superKeyRow.active || superTabRow.active) ? _('Not used while Super or Super+Tab opens the Start Menu') : ''));
        setUnavailableReason(spotlightShortcutRow, spotlightSwitch.active || !anyMenu ? '' : _('Needs Spotlight'));
    };
    spotlightSwitch.connect('notify::active', updateShortcutRows);
    superKeyRow.connect('notify::active', () => {
        if (superKeyRow.active && superTabRow.active)
            settings.set_boolean('start-menu-super-tab', false);
        updateShortcutRows();
    });
    superTabRow.connect('notify::active', () => {
        if (superTabRow.active && superKeyRow.active)
            settings.set_boolean('start-menu-super-key', false);
        updateShortcutRows();
    });
    onElevenChanged(updateShortcutRows);
    connectSettings(settings, 'changed::windows-xp-theme-enabled', updateShortcutRows);
    updateShortcutRows();
}
