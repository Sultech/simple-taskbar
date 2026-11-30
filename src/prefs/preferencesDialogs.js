// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {bindPanelLabels, panelLabel} from './panelLabels.js';
import {normalizeAccelerator} from '../shared/keybindingUtils.js';
import {
    isDefaultPanelWithoutDock,
    PANEL_PROFILE_STATE_KEYS,
} from '../shared/panelModeProfiles.js';

export const SETTINGS_BATCH_SIZE = 255;

function confirmReset(window, settings, createSettings) {
    const dialog = new Adw.AlertDialog({
        heading: _('Reset all settings?'),
        body: panelLabel(settings, [
            _('This will restore taskbar and Start Menu settings. Pinned taskbar apps and Start Menu items, including folders and their order, will be kept.'),
            _('This will restore panel and Start Menu settings. Pinned apps and Start Menu items, including folders and their order, will be kept.'),
        ]),
    });
    dialog.add_response('cancel', _('Cancel'));
    dialog.add_response('reset', _('Reset'));
    dialog.set_response_appearance(
        'reset',
        Adw.ResponseAppearance.DESTRUCTIVE
    );
    dialog.set_default_response('cancel');
    dialog.set_close_response('cancel');
    dialog.choose(window, null, (source, result) => {
        if (source.choose_finish(result) !== 'reset')
            return;

        const resetSettings = createSettings();
        const keptKeys = new Set([
            'start-menu-displaced-overlay-key',
            'spotlight-displaced-input-source-keys',
            'start-menu-pinned-apps',
            'panel-profile-transition',
        ]);
        const profileStateKeys = new Set(PANEL_PROFILE_STATE_KEYS);
        const storesUserValue = key =>
            resetSettings.get_user_value(key) !== null;
        resetSettings.set_boolean('panel-profile-transition', true);
        resetSettings.delay();
        let batchSize = 0;
        const resetKey = key => {
            resetSettings.reset(key);
            batchSize++;
            if (batchSize === SETTINGS_BATCH_SIZE) {
                resetSettings.apply();
                batchSize = 0;
            }
        };
        for (const key of resetSettings.settings_schema.list_keys()) {
            if (keptKeys.has(key) || profileStateKeys.has(key) ||
                !storesUserValue(key))
                continue;

            resetKey(key);
        }
        for (const key of PANEL_PROFILE_STATE_KEYS) {
            if (storesUserValue(key))
                resetKey(key);
        }
        resetSettings.reset('panel-profile-transition');
        resetSettings.apply();
    });
}

export function addResetGroup(page, window, settings, createSettings, connectSettings) {
    const resetGroup = new Adw.PreferencesGroup({
        title: _('Reset'),
        description: _('Restore the default settings'),
    });
    page.add(resetGroup);

    const resetRow = new Adw.ActionRow({
        title: _('Reset All Settings'),
    });
    resetRow.add_prefix(new Gtk.Image({icon_name: 'document-revert-symbolic'}));
    bindPanelLabels(settings, connectSettings, [[resetRow, 'subtitle', [
        _('Restore defaults without changing pinned taskbar apps or Start Menu items'),
        _('Restore defaults without changing pinned apps or Start Menu items'),
    ]]]);
    const resetButton = new Gtk.Button({
        label: _('Reset…'),
        valign: Gtk.Align.CENTER,
    });
    resetButton.add_css_class('destructive-action');
    resetButton.connect('clicked', () => {
        confirmReset(window, settings, createSettings);
    });
    resetRow.add_suffix(resetButton);
    resetRow.activatable_widget = resetButton;
    resetGroup.add(resetRow);
}

export function openCustomShortcutDialog(window, key) {
    const dialog = new Adw.Window({
        title: _('Set Custom Shortcut'),
        transient_for: window,
        modal: true,
        resizable: false,
        default_width: 420,
        default_height: 230,
    });
    const content = new Gtk.Box({
        orientation: Gtk.Orientation.VERTICAL,
    });
    content.append(new Adw.HeaderBar());
    const statusPage = new Adw.StatusPage({
        icon_name: 'preferences-desktop-keyboard-shortcuts-symbolic',
        title: _('Press a keyboard shortcut'),
        description: _('Press Backspace to clear it, or Escape to cancel.'),
        vexpand: true,
    });
    content.append(statusPage);
    dialog.content = content;

    const keyController = new Gtk.EventControllerKey();
    dialog.add_controller(keyController);
    keyController.connect(
        'key-pressed',
        (controller, keyval, _keycode, state) => {
            let modifiers = state & Gtk.accelerator_get_default_mod_mask();
            modifiers &= ~Gdk.ModifierType.LOCK_MASK;

            if (keyval === Gdk.KEY_Escape) {
                dialog.close();
                return Gdk.EVENT_STOP;
            }
            if (keyval === Gdk.KEY_BackSpace && modifiers === 0) {
                window._settings.set_strv(key, []);
                dialog.close();
                return Gdk.EVENT_STOP;
            }

            const event = controller.get_current_event();
            if (event.is_modifier())
                return Gdk.EVENT_STOP;

            let normalizedKeyval = Gdk.keyval_to_lower(keyval);
            if (normalizedKeyval === Gdk.KEY_ISO_Left_Tab)
                normalizedKeyval = Gdk.KEY_Tab;
            if (normalizedKeyval !== keyval)
                modifiers |= Gdk.ModifierType.SHIFT_MASK;

            const valid = Gtk.accelerator_valid(
                normalizedKeyval,
                modifiers
            ) || (normalizedKeyval === Gdk.KEY_Tab && modifiers !== 0);
            if (!valid) {
                statusPage.description = _(
                    'That shortcut needs a modifier key. Try another shortcut.'
                );
                return Gdk.EVENT_STOP;
            }

            const accelerator = Gtk.accelerator_name(
                normalizedKeyval,
                modifiers
            );
            if (findManagedShortcutConflict(
                window._settings,
                accelerator
            )) {
                statusPage.description = _(
                    'That shortcut is already in use. Press a different shortcut.'
                );
                return Gdk.EVENT_STOP;
            }

            window._settings.set_strv(key, [accelerator]);
            dialog.close();
            return Gdk.EVENT_STOP;
        }
    );
    dialog.present();
}

export function selectFolderMenuLocation(window) {
    const dialog = new Gtk.FileDialog({
        title: _('Choose a Folder'),
    });
    const currentLocation = window._settings.get_string('folder-menu-uri');
    if (currentLocation) {
        dialog.initial_folder = currentLocation.includes('://')
            ? Gio.File.new_for_uri(currentLocation)
            : Gio.File.new_for_path(currentLocation);
    }
    dialog.select_folder(window, null, (source, result) => {
        let folder;
        try {
            folder = source.select_folder_finish(result);
        } catch (_error) {
            return;
        }
        window._settings.set_string('folder-menu-uri', folder.get_uri());
    });
}

function findManagedShortcutConflict(settings, accelerator) {
    const managed = [];
    if (settings.get_boolean('grid-alt-tab-enabled')) {
        managed.push(
            ...settings.get_strv('grid-alt-tab-hotkey'),
            ...settings.get_strv('grid-alt-tab-backward-hotkey')
        );
    }
    if (settings.get_boolean('super-e-file-manager-enabled')) {
        managed.push(
            ...settings.get_strv('super-e-file-manager-hotkey')
        );
    }
    const startMenuAvailable =
        settings.get_boolean('windows-start-menu-enabled') &&
        !isDefaultPanelWithoutDock(settings);
    if (startMenuAvailable &&
        (settings.get_boolean('start-menu-super-key') ||
            settings.get_boolean('start-menu-super-tab'))) {
        managed.push(
            ...settings.get_strv('start-menu-super-tab-hotkey')
        );
    }

    const normalized = normalizeAccelerator(accelerator);
    return managed.some(candidate =>
        normalizeAccelerator(candidate) === normalized);
}
