// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {bindPanelLabels} from './panelLabels.js';

import {PANEL_PROFILE_STATE_KEYS} from '../shared/panelModeProfiles.js';
import {pinnedItemIsValid} from '../shared/pinnedItemFormat.js';
import {SETTINGS_BATCH_SIZE} from './preferencesDialogs.js';

Gio._promisify(Gio.File.prototype, 'load_contents_async');
Gio._promisify(
    Gio.File.prototype,
    'replace_contents_bytes_async',
    'replace_contents_finish'
);

const PROFILE_FORMAT_VERSION = 1;
const PINNED_APPS_KEY = 'start-menu-pinned-apps';
const EXCLUDED_KEYS = new Set([
    'blur-my-shell-dock-mode',
    'panel-profile-transition',
    'start-menu-displaced-overlay-key',
    'spotlight-displaced-input-source-keys',
    'target-prefs-page',
]);

function isCancelled(error) {
    return error instanceof GLib.Error && (error.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED) ||
        error.matches(Gtk.DialogError, Gtk.DialogError.DISMISSED));
}

function showToast(window, title) {
    window._preferencesLayout.addToast(new Adw.Toast({title, timeout: 3}));
}

function createProfile(settings) {
    const values = {};
    for (const key of settings.settings_schema.list_keys()) {
        if (EXCLUDED_KEYS.has(key))
            continue;

        const value = settings.get_value(key);
        values[key] = {
            type: value.get_type_string(),
            value: value.print(true),
        };
    }

    return {
        format: PROFILE_FORMAT_VERSION,
        schema: settings.schema_id,
        settings: values,
    };
}

function parseProfile(contents, settings) {
    const profile = JSON.parse(new TextDecoder('utf-8').decode(contents));
    if (profile.format !== PROFILE_FORMAT_VERSION ||
        profile.schema !== settings.schema_id ||
        !profile.settings ||
        typeof profile.settings !== 'object' ||
        Array.isArray(profile.settings)) {
        throw new Error(_('The selected file is not a valid Simple Taskbar profile.'));
    }

    const values = [];
    for (const [key, serialized] of Object.entries(profile.settings)) {
        if (EXCLUDED_KEYS.has(key) ||
            !settings.settings_schema.has_key(key)) {
            continue;
        }
        if (!serialized ||
            typeof serialized.type !== 'string' ||
            typeof serialized.value !== 'string') {
            throw new Error(_('The selected profile is invalid.'));
        }

        const expectedType = settings.get_value(key).get_type_string();
        if (serialized.type !== expectedType)
            throw new Error(_('The selected profile is incompatible with this version.'));

        const value = GLib.Variant.parse(
            new GLib.VariantType(expectedType),
            serialized.value,
            null,
            null
        );
        if (!settings.settings_schema.get_key(key).range_check(value)) {
            values.push([key, null]);
            continue;
        }
        if (key === PINNED_APPS_KEY &&
            !value.deepUnpack().every(pinnedItemIsValid)) {
            throw new Error(_('The selected profile is invalid.'));
        }

        values.push([key, value]);
    }
    return values;
}

function applyProfile(settings, values) {
    const profileStateKeys = new Set(PANEL_PROFILE_STATE_KEYS);
    const ordered = [
        ...values.filter(([key]) => !profileStateKeys.has(key)),
        ...values.filter(([key]) => profileStateKeys.has(key)),
    ];
    const isUnchanged = (key, value) => value
        ? settings.get_value(key).equal(value)
        : settings.get_user_value(key) === null;
    settings.set_boolean('panel-profile-transition', true);
    settings.delay();
    let batchSize = 0;
    for (const [key, value] of ordered) {
        if (isUnchanged(key, value))
            continue;

        if (value)
            settings.set_value(key, value);
        else
            settings.reset(key);
        batchSize++;
        if (batchSize === SETTINGS_BATCH_SIZE) {
            settings.apply();
            batchSize = 0;
        }
    }
    settings.set_boolean('panel-profile-transition', false);
    settings.apply();
}

async function exportProfile(file, settings, cancellable) {
    const contents = JSON.stringify(createProfile(settings), null, 2) + '\n';
    const bytes = new GLib.Bytes(new TextEncoder().encode(contents));
    const [success] = await file.replace_contents_bytes_async(
        bytes,
        null,
        false,
        Gio.FileCreateFlags.REPLACE_DESTINATION,
        cancellable
    );
    if (!success)
        throw new Error(_('The profile could not be exported.'));
}

async function importProfile(file, settings, cancellable) {
    const [contents] = await file.load_contents_async(cancellable);
    const values = parseProfile(contents, settings);
    applyProfile(settings, values);
}

export function addProfileTransferGroup(
    page,
    window,
    settings,
    createSettings,
    connectSettings
) {
    const group = new Adw.PreferencesGroup({
        title: _('Profiles'),
        description: _('Save all settings to a file or load them from one'),
    });
    page.add(group);

    const row = new Adw.ActionRow({
        title: _('Export and Import Profiles'),
    });
    row.add_prefix(new Gtk.Image({icon_name: 'send-to-symbolic'}));
    bindPanelLabels(settings, connectSettings, [[row, 'subtitle', [
        _('Save Taskbar settings, Dock settings, and Start Menu pins to a file'),
        _('Save Panel settings, Dock settings, and Start Menu pins to a file'),
    ]]]);
    const exportButton = new Gtk.Button({
        label: _('Export…'),
        valign: Gtk.Align.CENTER,
    });
    const importButton = new Gtk.Button({
        label: _('Import…'),
        valign: Gtk.Align.CENTER,
    });
    row.add_suffix(exportButton);
    row.add_suffix(importButton);
    group.add(row);

    const cancellable = new Gio.Cancellable();
    window.connect('close-request', () => cancellable.cancel());

    const setButtonsSensitive = sensitive => {
        exportButton.sensitive = sensitive;
        importButton.sensitive = sensitive;
    };
    const showOperationError = error => {
        showToast(window, _('The profile operation failed: %s').replace(
            '%s',
            error.message
        ));
    };

    exportButton.connect('clicked', () => {
        const dialog = new Gtk.FileDialog({
            title: _('Export Profiles'),
        });
        dialog.save(window, cancellable, async (source, result) => {
            let file;
            try {
                file = source.save_finish(result);
            } catch (error) {
                if (!isCancelled(error))
                    showOperationError(error);
                return;
            }

            setButtonsSensitive(false);
            try {
                await exportProfile(file, settings, cancellable);
                showToast(window, _('Profile exported.'));
            } catch (error) {
                if (!isCancelled(error))
                    showOperationError(error);
            } finally {
                setButtonsSensitive(true);
            }
        });
    });

    importButton.connect('clicked', () => {
        const dialog = new Gtk.FileDialog({
            title: _('Import Profiles'),
        });
        dialog.open(window, cancellable, async (source, result) => {
            let file;
            try {
                file = source.open_finish(result);
            } catch (error) {
                if (!isCancelled(error))
                    showOperationError(error);
                return;
            }

            setButtonsSensitive(false);
            try {
                await importProfile(file, createSettings(), cancellable);
                showToast(window, _('Profile imported.'));
            } catch (error) {
                if (!isCancelled(error))
                    showOperationError(error);
            } finally {
                setButtonsSensitive(true);
            }
        });
    });
}
