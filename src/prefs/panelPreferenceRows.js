// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {DODGE_WINDOW_MODE} from '../shared/autoHideSettings.js';
import {addChoiceCards, drawThemeChoice} from './choiceCards.js';
import {
    addComboRow,
    addToggleChoiceRow,
    createColorButton,
    createStateChoiceRow,
    createSwitchRow,
} from './preferencesWidgets.js';
import {bindPanelLabels} from './panelLabels.js';
import {addCardGroup, addIcon} from './panelShapeRows.js';
import {addSliderRow} from './sliderRow.js';
import {windowDodgeModeChoices} from './windowDodgeGroup.js';
import {setUnavailableReason} from './availabilityNotices.js';

const THEME_SYSTEM = 'system';

export function addThemeCards(page, settings, connectSettings, {keyPrefix, tooltip}) {
    const followKey = `${keyPrefix}panel-theme-follow-system`;
    const themeKey = `${keyPrefix}panel-theme`;
    const group = page.addGroup({title: _('Theme')});
    group.tooltip_text = tooltip;
    const currentTheme = () => settings.get_boolean(followKey) ? THEME_SYSTEM : settings.get_string(themeKey);
    const cards = addChoiceCards(group, {
        choices: [
            {value: THEME_SYSTEM, label: _('System'), draw: drawThemeChoice(THEME_SYSTEM)},
            {value: 'light', label: _('Light'), draw: drawThemeChoice('light')},
            {value: 'dark', label: _('Dark'), draw: drawThemeChoice('dark')},
        ],
        columns: 3,
        onSelected: theme => {
            if (theme === currentTheme())
                return;
            if (theme === THEME_SYSTEM) {
                settings.set_boolean(`${keyPrefix}custom-panel-color-enabled`, false);
                settings.set_boolean(followKey, true);
            } else {
                settings.set_string(themeKey, theme);
                settings.set_boolean(followKey, false);
            }
        },
        connectSettings,
    });
    const sync = () => cards.setActive(currentTheme());
    for (const key of [followKey, themeKey])
        connectSettings(settings, `changed::${key}`, sync);
    sync();
    return group;
}

export function addTransparencyRows(group, settings, connectSettings, {
    keyPrefix,
    switchTooltip,
    addAfterSwitch = () => {},
}) {
    const enabledKey = `${keyPrefix}transparency-enabled`;
    const dynamicKey = `${keyPrefix}transparency-on-unmaximized`;
    const behaviorKey = `${keyPrefix}transparency-dynamic-behavior`;
    const mode = () => {
        if (settings.get_boolean(dynamicKey))
            return 'dynamic';
        return settings.get_boolean(enabledKey) ? 'fixed' : 'off';
    };
    const modeRow = createStateChoiceRow(settings, connectSettings, {
        title: _('Mode'),
        choices: [
            {value: 'off', label: _('Off')},
            {value: 'fixed', label: _('Fixed')},
            {value: 'dynamic', label: _('Dynamic')},
        ],
        getValue: mode,
        setValue: value => {
            settings.set_boolean(enabledKey, value !== 'off');
            settings.set_boolean(dynamicKey, value === 'dynamic');
        },
        changedKeys: [enabledKey, dynamicKey],
    });
    bindPanelLabels(settings, connectSettings, [[modeRow, 'tooltip_text', switchTooltip]]);
    group.add(addIcon(modeRow, 'simple-taskbar-transparency-symbolic'));
    addAfterSwitch();
    const levelRow = addSliderRow(group, settings, {
        key: `${keyPrefix}transparency-level`,
        unit: '%',
        title: _('Level'),
        lower: 0,
        upper: 100,
    }, connectSettings);
    addIcon(levelRow, 'simple-taskbar-transparency-symbolic');
    const behaviorRow = addComboRow(group, settings, {
        key: behaviorKey,
        title: _('Windows That Restore It'),
        choices: windowDodgeModeChoices(),
    }, connectSettings);
    behaviorRow.tooltip_text = _('Windows that bring back the level above when they are near');
    addIcon(behaviorRow, 'focus-windows-symbolic');
    const distanceRow = addSliderRow(group, settings, {
        key: `${keyPrefix}transparency-dynamic-distance`,
        unit: 'px',
        title: _('Window Distance'),
        lower: 0,
        upper: 200,
    }, connectSettings);
    distanceRow.tooltip_text = _('How close a window must be to bring back the level above');
    addIcon(distanceRow, 'simple-taskbar-side-padding-symbolic');
    const idleLevelRow = addSliderRow(group, settings, {
        key: `${keyPrefix}transparency-dynamic-level`,
        unit: '%',
        title: _('Level Without Windows'),
        lower: 0,
        upper: 100,
    }, connectSettings);
    idleLevelRow.tooltip_text = _('Transparency while no matching window is near; 0% is opaque');
    addIcon(idleLevelRow, 'simple-taskbar-transparency-symbolic');
    const animationRow = addSliderRow(group, settings, {
        key: `${keyPrefix}transparency-dynamic-animation-time`,
        unit: 'ms',
        title: _('Animation Duration'),
        lower: 0,
        upper: 2000,
        curve: 2,
        step: 10,
    }, connectSettings);
    animationRow.tooltip_text = _('Time taken to change between the two levels');
    addIcon(animationRow, 'preferences-system-time-symbolic');
    const dynamicRows = [behaviorRow, idleLevelRow, animationRow];
    let state = {available: true, blocked: false, blockedText: ''};
    const sync = () => {
        const {available, blocked, blockedText} = state;
        const current = blocked ? 'off' : mode();
        setUnavailableReason(modeRow, blocked ? blockedText : '');
        modeRow.sensitive &&= available;
        levelRow.visible = current !== 'off';
        levelRow.sensitive = available;
        levelRow.title = current === 'dynamic' ? _('Level Near Windows') : _('Level');
        for (const row of dynamicRows) {
            row.visible = current === 'dynamic';
            row.sensitive = available;
        }
        distanceRow.visible = current === 'dynamic' &&
            settings.get_string(behaviorKey) !== DODGE_WINDOW_MODE.MAXIMIZED_WINDOWS;
        distanceRow.sensitive = available;
    };
    for (const key of [enabledKey, dynamicKey, behaviorKey])
        connectSettings(settings, `changed::${key}`, sync);
    return {
        sync(available, blocked, blockedText) {
            state = {available, blocked, blockedText};
            sync();
        },
    };
}

export function addBackgroundRows(group, settings, connectSettings, {keyPrefix, textColorTooltip}) {
    const enabledKey = `${keyPrefix}custom-panel-color-enabled`;
    const gradientKey = `${keyPrefix}custom-panel-gradient-enabled`;
    const followKey = `${keyPrefix}panel-theme-follow-system`;
    const themeKey = `${keyPrefix}panel-theme`;
    const colorKey = `${keyPrefix}custom-panel-color`;
    const gradientColorKey = `${keyPrefix}custom-panel-gradient-color`;
    const background = () => {
        if (!settings.get_boolean(enabledKey))
            return 'default';
        return settings.get_boolean(gradientKey) ? 'gradient' : 'color';
    };
    const backgroundRow = createStateChoiceRow(settings, connectSettings, {
        title: _('Fill'),
        tooltip: _('Use the theme color, one chosen color, or a blend of two colors'),
        choices: [
            {value: 'default', label: _('Theme')},
            {value: 'color', label: _('Color')},
            {value: 'gradient', label: _('Gradient')},
        ],
        getValue: background,
        setValue: value => {
            if (value !== 'default' && settings.get_boolean(followKey)) {
                settings.set_string(themeKey, 'dark');
                settings.set_boolean(followKey, false);
            }
            settings.set_boolean(gradientKey, value === 'gradient');
            settings.set_boolean(enabledKey, value !== 'default');
        },
        changedKeys: [enabledKey, gradientKey],
    });
    group.add(addIcon(backgroundRow, 'applications-graphics-symbolic'));

    const colorButton = createColorButton(settings, colorKey, _('Color'), connectSettings);
    const singleColorRow = addIcon(new Adw.ActionRow({title: _('Color'), activatable_widget: colorButton}), 'color-select-symbolic');
    singleColorRow.add_suffix(colorButton);
    group.add(singleColorRow);

    const fromButton = createColorButton(settings, colorKey, _('First Color'), connectSettings);
    const toButton = createColorButton(settings, gradientColorKey, _('Second Color'), connectSettings);
    const gradientColorsRow = addIcon(new Adw.ActionRow({title: _('Colors')}), 'color-select-symbolic');
    gradientColorsRow.tooltip_text = _('The gradient blends from the first color to the second');
    gradientColorsRow.add_suffix(fromButton);
    gradientColorsRow.add_suffix(new Gtk.Image({icon_name: 'go-next-symbolic'}));
    gradientColorsRow.add_suffix(toButton);
    group.add(gradientColorsRow);

    const directionRow = addToggleChoiceRow(group, settings, {
        key: `${keyPrefix}custom-panel-gradient-direction`,
        title: _('Direction'),
        choices: [
            {value: 'vertical', label: _('Vertical')},
            {value: 'horizontal', label: _('Horizontal')},
        ],
    }, connectSettings);
    directionRow.tooltip_text = _('Choose how the gradient flows');
    addIcon(directionRow, 'object-flip-horizontal-symbolic');
    const textColorRow = addToggleChoiceRow(group, settings, {
        key: themeKey,
        title: _('Text Color'),
        choices: [
            {value: 'dark', label: _('White')},
            {value: 'light', label: _('Black')},
        ],
    }, connectSettings);
    bindPanelLabels(settings, connectSettings, [[textColorRow, 'tooltip_text', textColorTooltip]]);
    addIcon(textColorRow, 'format-text-bold-symbolic');

    let state = {available: true, blocked: false, blockedText: ''};
    const sync = () => {
        const {available, blocked, blockedText} = state;
        const current = blocked ? 'default' : background();
        const usable = available && !blocked;
        setUnavailableReason(backgroundRow, blocked ? blockedText : '');
        backgroundRow.sensitive &&= available;
        singleColorRow.visible = current === 'color';
        gradientColorsRow.visible = current === 'gradient';
        directionRow.visible = current === 'gradient';
        textColorRow.visible = current !== 'default';
        for (const row of [singleColorRow, gradientColorsRow, directionRow, textColorRow])
            row.sensitive = usable;
    };
    for (const key of [enabledKey, gradientKey])
        connectSettings(settings, `changed::${key}`, sync);
    return {
        sync(available, blocked, blockedText) {
            state = {available, blocked, blockedText};
            sync();
        },
    };
}

export function addBordersGroup(page, settings, connectSettings, {keyPrefix, tooltip}) {
    const {group, add} = addCardGroup(page, {title: _('Border')});
    const followKey = `${keyPrefix}panel-theme-follow-system`;
    const themeKey = `${keyPrefix}panel-theme`;
    const labels = [];
    const rows = {};
    for (const [theme, key, iconName] of [
        ['dark', 'panel-border-enabled', 'weather-clear-night-symbolic'],
        ['light', 'panel-border-light-enabled', 'weather-clear-symbolic'],
    ]) {
        const row = createSwitchRow(settings, {key: keyPrefix + key, title: _('Show Border')});
        labels.push([row, 'tooltip_text', tooltip]);
        add(addIcon(row, iconName));
        rows[theme] = row;
    }
    bindPanelLabels(settings, connectSettings, labels);
    const sync = () => {
        const system = settings.get_boolean(followKey);
        const theme = settings.get_string(themeKey);
        rows.dark.visible = system || theme === 'dark';
        rows.light.visible = system || theme === 'light';
        rows.dark.title = system ? _('Show Border in Dark Mode') : _('Show Border');
        rows.light.title = system ? _('Show Border in Light Mode') : _('Show Border');
    };
    for (const key of [followKey, themeKey])
        connectSettings(settings, `changed::${key}`, sync);
    sync();
    return group;
}
