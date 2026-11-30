// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export function setButtonIcon(button, iconName) {
    button.set_child(new Gtk.Image({
        icon_name: iconName,
    }));
}

export function createSwitchRow(settings, {
    key,
    title,
    subtitle = '',
    getKey = () => key,
    keyChangedKey = null,
    keyChangedKeys = keyChangedKey ? [keyChangedKey] : [],
}, connectSettings = null) {
    const row = new Adw.SwitchRow({title, subtitle});
    const bindKey = () => {
        Gio.Settings.unbind(row, 'active');
        settings.bind(getKey(), row, 'active', Gio.SettingsBindFlags.DEFAULT);
    };
    for (const changedKey of keyChangedKeys)
        connectSettings(settings, `changed::${changedKey}`, bindKey);
    bindKey();
    return row;
}

export function createCheckRow(settings, {key, title, tooltip, iconName, inverted = false, indented = false}) {
    const check = new Gtk.CheckButton({valign: Gtk.Align.CENTER, margin_start: indented ? 24 : 0});
    const row = new Adw.ActionRow({title, tooltip_text: tooltip, activatable_widget: check});
    row.add_prefix(new Gtk.Image({icon_name: iconName}));
    row.add_prefix(check);
    const flags = inverted
        ? Gio.SettingsBindFlags.DEFAULT | Gio.SettingsBindFlags.INVERT_BOOLEAN
        : Gio.SettingsBindFlags.DEFAULT;
    settings.bind(key, check, 'active', flags);
    return row;
}

export function createBooleanChoiceRow(settings, {key, title, tooltip, labels: [offLabel, onLabel]}) {
    const offButton = new Gtk.ToggleButton({label: offLabel});
    const onButton = new Gtk.ToggleButton({label: onLabel, group: offButton});
    const box = new Gtk.Box({valign: Gtk.Align.CENTER, homogeneous: true, css_classes: ['linked']});
    box.append(offButton);
    box.append(onButton);
    settings.bind(key, onButton, 'active', Gio.SettingsBindFlags.DEFAULT);
    settings.bind(key, offButton, 'active', Gio.SettingsBindFlags.DEFAULT | Gio.SettingsBindFlags.INVERT_BOOLEAN);
    const row = new Adw.ActionRow({title, tooltip_text: tooltip});
    row.add_suffix(box);
    return row;
}

export function createSwitchExpanderRow(settings, {
    title,
    subtitle = '',
    getKey,
    keyChangedKey = null,
    inverted = false,
}, connectSettings) {
    const row = new Adw.ExpanderRow({title, subtitle, show_enable_switch: true});
    const flags = inverted
        ? Gio.SettingsBindFlags.DEFAULT | Gio.SettingsBindFlags.INVERT_BOOLEAN
        : Gio.SettingsBindFlags.DEFAULT;
    const bindKey = () => {
        Gio.Settings.unbind(row, 'enable-expansion');
        settings.bind(getKey(), row, 'enable-expansion', flags);
    };
    if (keyChangedKey)
        connectSettings(settings, `changed::${keyChangedKey}`, bindKey);
    bindKey();
    return row;
}

export function addSpinRow(group, settings, {
    key,
    getKey = () => key,
    changedKeys = [key],
    title,
    subtitle = '',
    lower,
    upper,
    step = 1,
}, connectSettings) {
    const row = Adw.SpinRow.new_with_range(lower, upper, step);
    row.title = title;
    row.subtitle = subtitle;
    row.set_value(settings.get_int(getKey()));
    row.connect('notify::value', widget => {
        const value = Math.round(widget.get_value());
        if (value !== settings.get_int(getKey()))
            settings.set_int(getKey(), value);
    });
    const syncValue = () => {
        const value = settings.get_int(getKey());
        if (row.get_value() !== value)
            row.set_value(value);
    };
    for (const changedKey of changedKeys)
        connectSettings(settings, `changed::${changedKey}`, syncValue);
    group.add(row);
    return row;
}

export function addAutoSpinRow(group, settings, {
    getKey,
    changedKeys,
    title,
    autoLabel,
    upper,
    customValue,
    sizeGroup,
}, connectSettings) {
    const row = new Adw.ActionRow({title});
    const spin = Gtk.SpinButton.new_with_range(0, upper, 1);
    spin.valign = Gtk.Align.CENTER;
    const box = new Gtk.Box({valign: Gtk.Align.CENTER, homogeneous: true, css_classes: ['linked']});
    sizeGroup.add_widget(box);
    const autoButton = new Gtk.ToggleButton({label: autoLabel});
    const customButton = new Gtk.ToggleButton({label: _('Custom'), group: autoButton});
    box.append(autoButton);
    box.append(customButton);
    row.add_suffix(spin);
    row.add_suffix(box);
    let syncing = false;
    let lastCustom = customValue;
    const sync = () => {
        const value = settings.get_int(getKey());
        const custom = value >= 0;
        syncing = true;
        (custom ? customButton : autoButton).active = true;
        spin.visible = custom;
        if (custom) {
            lastCustom = value;
            spin.set_value(value);
        }
        syncing = false;
    };
    autoButton.connect('toggled', () => {
        if (!syncing && autoButton.active)
            settings.set_int(getKey(), -1);
    });
    customButton.connect('toggled', () => {
        if (!syncing && customButton.active)
            settings.set_int(getKey(), lastCustom);
    });
    spin.connect('value-changed', () => {
        const value = spin.get_value_as_int();
        if (!syncing && value !== settings.get_int(getKey()))
            settings.set_int(getKey(), value);
    });
    for (const key of changedKeys)
        connectSettings(settings, `changed::${key}`, sync);
    sync();
    group.add(row);
    return row;
}

function createChoiceModel(choices) {
    const model = new Gtk.StringList();
    for (const choice of choices)
        model.append(choice.label);
    return model;
}

const EXPANDER_ARROW_SPACE = 19;

export function alignSwitchColumn(append, remove) {
    const rows = [];
    const spacers = new Map();
    const sync = () => {
        const aligned = rows.some(row => row instanceof Adw.ExpanderRow && row.show_enable_switch && row.visible);
        for (const spacer of spacers.values())
            spacer.visible = aligned;
    };
    return {
        add: row => {
            append(row);
            rows.push(row);
            if (row instanceof Adw.SwitchRow) {
                const spacer = new Gtk.Box({width_request: EXPANDER_ARROW_SPACE});
                row.add_suffix(spacer);
                spacers.set(row, spacer);
            } else if (row instanceof Adw.ExpanderRow) {
                row.connect('notify::visible', sync);
            }
            sync();
        },
        remove: row => {
            remove(row);
            rows.splice(rows.indexOf(row), 1);
            spacers.delete(row);
            sync();
        },
    };
}

export function createPanelOrderRow(settings, {
    key,
    positionState = null,
    title,
    tooltip = '',
    choices,
    fixedPosition = null,
    visibleKey = null,
    visibleState = null,
    addOptions = null,
}, connectSettings) {
    const position = fixedPosition ? null : positionState ?? {
        get: () => settings.get_string(key),
        set: value => settings.set_string(key, value),
        changedKeys: [key],
    };
    const visibility = visibleState ?? (visibleKey
        ? {
            get: () => settings.get_boolean(visibleKey),
            set: value => settings.set_boolean(visibleKey, value),
            changedKeys: [visibleKey],
        }
        : null);
    const dropDown = new Gtk.DropDown({tooltip_text: _('Item Position'), valign: Gtk.Align.CENTER, width_request: 104});
    let positionChoices = choices;
    let hideable = Boolean(visibility);
    let locked = Boolean(fixedPosition);
    let displayPosition = null;
    let model = [];
    let syncing = false;
    const currentPosition = () => displayPosition ?? fixedPosition ?? position.get();
    const visibleButton = visibility ? new Gtk.ToggleButton({label: _('Visible'), valign: Gtk.Align.CENTER}) : null;
    const selectCurrent = () => {
        const index = model.findIndex(choice => choice.value === currentPosition());
        syncing = true;
        dropDown.selected = Math.max(index, 0);
        syncing = false;
    };
    const rebuild = () => {
        const current = positionChoices.filter(choice => choice.value === currentPosition());
        const positions = locked ? current.concat(positionChoices).slice(0, 1) : positionChoices;
        const changed = positions.length !== model.length ||
            positions.some((choice, index) => choice.value !== model[index].value || choice.label !== model[index].label);
        model = positions;
        syncing = true;
        if (changed)
            dropDown.set_model(createChoiceModel(model));
        if (visibleButton)
            visibleButton.active = visibility.get();
        syncing = false;
        selectCurrent();
        dropDown.sensitive = model.length > 1 && (!visibility || visibility.get());
        if (visibleButton)
            visibleButton.sensitive = hideable;
    };
    if (visibleButton) {
        visibleButton.connect('notify::active', () => {
            if (!syncing && visibleButton.active !== visibility.get())
                visibility.set(visibleButton.active);
        });
    }
    dropDown.connect('notify::selected', () => {
        const choice = model[dropDown.selected];
        if (syncing || !choice)
            return;
        if (position && !locked && choice.value !== position.get())
            position.set(choice.value);
    });
    for (const changedKey of [...position ? position.changedKeys : [], ...visibility ? visibility.changedKeys : []])
        connectSettings(settings, `changed::${changedKey}`, rebuild);

    const upButton = new Gtk.Button({tooltip_text: _('Move Up'), valign: Gtk.Align.CENTER});
    const downButton = new Gtk.Button({tooltip_text: _('Move Down'), valign: Gtk.Align.CENTER});
    setButtonIcon(upButton, 'go-up-symbolic');
    setButtonIcon(downButton, 'go-down-symbolic');
    upButton.add_css_class('flat');
    downButton.add_css_class('flat');
    const moveBox = new Gtk.Box({orientation: Gtk.Orientation.HORIZONTAL, spacing: 2, valign: Gtk.Align.CENTER});
    moveBox.append(upButton);
    moveBox.append(downButton);

    const row = addOptions ? new Adw.ExpanderRow({title}) : new Adw.ActionRow({title, activatable_widget: dropDown});
    row.tooltip_text = tooltip;
    row.add_prefix(moveBox);
    const suffixes = [visibleButton, dropDown].filter(widget => widget);
    for (const widget of addOptions ? suffixes.reverse() : suffixes)
        row.add_suffix(widget);
    if (!addOptions)
        row.add_suffix(new Gtk.Box({width_request: EXPANDER_ARROW_SPACE}));
    if (addOptions)
        addOptions(alignSwitchColumn(optionRow => row.add_row(optionRow), optionRow => row.remove(optionRow)));
    rebuild();

    return {
        row,
        upButton,
        downButton,
        setChoices: availableChoices => {
            positionChoices = availableChoices;
            rebuild();
        },
        syncPosition: value => {
            displayPosition = value;
            rebuild();
        },
        setHideable: available => {
            hideable = available && Boolean(visibility);
            rebuild();
        },
        setPositionLocked: positionLocked => {
            locked = positionLocked || Boolean(fixedPosition);
            rebuild();
        },
        setOptionsAvailable: available => {
            row.enable_expansion = available;
        },
        group: null,
    };
}

export function addComboRow(group, settings, {
    key,
    title,
    subtitle = '',
    choices,
    initialValue = null,
    getValue = () => settings.get_string(key),
    choicesProvider = () => choices,
    choicesChangedKey = null,
    choicesChangedKeys = choicesChangedKey ? [choicesChangedKey] : [],
    changedKeys = [],
    setValue = value => settings.set_string(key, value),
    configureDropDown = () => {},
    addSuffix = () => {},
}, connectSettings) {
    let currentChoices = choicesProvider();
    let syncingChoices = false;

    const dropDown = new Gtk.DropDown({
        model: createChoiceModel(currentChoices),
        valign: Gtk.Align.CENTER,
    });
    const row = new Adw.ActionRow({title, subtitle});
    addSuffix(row);
    row.add_suffix(dropDown);
    row.activatable_widget = dropDown;
    configureDropDown(dropDown);
    const currentValue = initialValue ?? getValue();
    const selected = currentChoices.findIndex(
        choice => choice.value === currentValue
    );
    dropDown.selected = Math.max(selected, 0);
    dropDown.connect('notify::selected', widget => {
        if (syncingChoices)
            return;

        const choice = currentChoices[widget.selected];
        if (choice)
            setValue(choice.value);
    });
    const syncValue = () => {
        const value = getValue();
        const index = currentChoices.findIndex(
            choice => choice.value === value
        );
        if (index >= 0 && dropDown.selected !== index) {
            syncingChoices = true;
            dropDown.selected = index;
            syncingChoices = false;
        }
    };
    for (const changedKey of [key, ...changedKeys])
        connectSettings(settings, `changed::${changedKey}`, syncValue);
    for (const changedKey of choicesChangedKeys) {
        connectSettings(settings, `changed::${changedKey}`, () => {
            currentChoices = choicesProvider();
            syncingChoices = true;
            dropDown.set_model(createChoiceModel(currentChoices));
            const value = getValue();
            const index = currentChoices.findIndex(
                choice => choice.value === value
            );
            dropDown.selected = Math.max(index, 0);
            syncingChoices = false;
        });
    }
    group.add(row);
    return row;
}

export function createColorButton(settings, key, title, connectSettings) {
    const dialog = new Gtk.ColorDialog({title});
    const button = new Gtk.ColorDialogButton({
        dialog,
        valign: Gtk.Align.CENTER,
    });
    let syncing = false;
    const syncColor = () => {
        const color = new Gdk.RGBA();
        color.parse(settings.get_string(key));
        syncing = true;
        button.rgba = color;
        syncing = false;
    };
    button.connect('notify::rgba', () => {
        if (!syncing)
            settings.set_string(key, button.rgba.to_string());
    });
    connectSettings(settings, `changed::${key}`, syncColor);
    syncColor();
    return button;
}

export function addColorRow(group, settings, {
    key,
    title,
}, connectSettings) {
    const button = createColorButton(settings, key, title, connectSettings);
    const row = new Adw.ActionRow({title});
    row.bind_property('title', button.dialog, 'title', GObject.BindingFlags.SYNC_CREATE);
    row.add_suffix(button);
    row.activatable_widget = button;
    group.add(row);
    return row;
}

export function addToggleButtons(row, choices, onSelected, {homogeneous = false} = {}) {
    const box = new Gtk.Box({valign: Gtk.Align.CENTER, homogeneous, css_classes: ['linked']});
    const buttons = new Map();
    let firstButton = null;
    let syncing = false;
    for (const {value, label} of choices) {
        const button = new Gtk.ToggleButton({label, group: firstButton});
        firstButton ??= button;
        button.connect('toggled', () => {
            if (!syncing && button.active)
                onSelected(value);
        });
        buttons.set(value, button);
        box.append(button);
    }
    row.add_suffix(box);
    return value => {
        syncing = true;
        buttons.get(value).active = true;
        syncing = false;
    };
}

export function createStateChoiceRow(settings, connectSettings, {title, tooltip = '', choices, getValue, setValue, changedKeys}) {
    const row = new Adw.ActionRow({title, tooltip_text: tooltip});
    const setActive = addToggleButtons(row, choices, setValue, {homogeneous: true});
    const sync = () => setActive(getValue());
    for (const key of changedKeys)
        connectSettings(settings, `changed::${key}`, sync);
    sync();
    return row;
}

export function addToggleChoiceRow(group, settings, {
    key,
    title,
    subtitle = '',
    choices,
    setValue = value => settings.set_string(key, value),
    addSuffix = () => {},
}, connectSettings) {
    const row = new Adw.ActionRow({title, subtitle});
    addSuffix(row);
    const setActive = addToggleButtons(row, choices, setValue);
    const sync = () => setActive(settings.get_string(key));
    connectSettings(settings, `changed::${key}`, sync);
    sync();
    group.add(row);
    return row;
}
