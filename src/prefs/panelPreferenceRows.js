// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {
    addColorRow,
    addSwitchRow,
    addToggleChoiceRow,
    createSwitchRow,
} from './preferencesWidgets.js';
import {createDynamicTransparencyOptionsButton} from './dynamicTransparencyDialog.js';
import {usesLightAppearance} from './barAppearancePreview.js';
import {bindPanelLabels, panelLabel} from './panelLabels.js';
import {addCardGroup, addIcon} from './panelShapeRows.js';
import {addSliderRow} from './sliderRow.js';

export function addThemeRows(group, settings, connectSettings, {
    keyPrefix,
    followTooltip,
    themeTitle,
    onFollowChanged,
}) {
    const followSwitch = createSwitchRow(settings, {
        key: `${keyPrefix}panel-theme-follow-system`,
        title: _('Follow System Theme'),
    });
    followSwitch.tooltip_text = followTooltip;
    group.add(addIcon(followSwitch, 'preferences-desktop-appearance-symbolic'));
    const themeRow = addToggleChoiceRow(group, settings, {
        key: `${keyPrefix}panel-theme`,
        title: panelLabel(settings, themeTitle),
        subtitle: _('Choose the colour scheme when system matching is off'),
        choices: [
            {value: 'light', label: _('Light')},
            {value: 'dark', label: _('Dark')},
        ],
    }, connectSettings);
    bindPanelLabels(settings, connectSettings, [[themeRow, 'title', themeTitle]]);
    const style = Adw.StyleManager.get_default();
    const themeIcon = new Gtk.Image();
    themeRow.add_prefix(themeIcon);
    const syncThemeIcon = () => {
        themeIcon.icon_name = usesLightAppearance(settings, keyPrefix, style.dark)
            ? 'weather-clear-symbolic'
            : 'weather-clear-night-symbolic';
    };
    connectSettings(style, 'notify::dark', syncThemeIcon);
    for (const key of ['panel-theme-follow-system', 'panel-theme'])
        connectSettings(settings, 'changed::' + keyPrefix + key, syncThemeIcon);
    syncThemeIcon();
    followSwitch.connect('notify::active', widget => {
        if (widget.active)
            settings.set_boolean(`${keyPrefix}custom-panel-color-enabled`, false);
        onFollowChanged();
    });
    return {followSwitch, themeRow};
}

export function addTransparencyRows(group, settings, connectSettings, {
    keyPrefix,
    switchTooltip,
    optionsTitle,
    addAfterSwitch = () => {},
    onChanged,
}) {
    const levelSubtitle = _('0% is opaque and 100% is fully transparent');
    const switchRow = createSwitchRow(settings, {
        key: `${keyPrefix}transparency-enabled`,
        title: _('Enable Transparency'),
    });
    bindPanelLabels(settings, connectSettings, [[switchRow, 'tooltip_text', switchTooltip]]);
    group.add(addIcon(switchRow, 'simple-taskbar-transparency-symbolic'));
    addAfterSwitch();
    const levelRow = addSliderRow(group, settings, {
        key: `${keyPrefix}transparency-level`,
        unit: '%',
        title: _('Transparency'),
        subtitle: levelSubtitle,
        lower: 0,
        upper: 100,
    }, connectSettings);
    addIcon(levelRow, 'simple-taskbar-transparency-symbolic');
    const optionsButton = createDynamicTransparencyOptionsButton(settings, {
        title: optionsTitle,
        behaviorKey: `${keyPrefix}transparency-dynamic-behavior`,
        distanceKey: `${keyPrefix}transparency-dynamic-distance`,
        levelKey: `${keyPrefix}transparency-dynamic-level`,
        animationTimeKey: `${keyPrefix}transparency-dynamic-animation-time`,
    });
    const {row: dynamicRow, toggle: dynamicToggle} = addSwitchRow(group, settings, {
        key: `${keyPrefix}transparency-on-unmaximized`,
        title: _('Dynamic Transparency'),
        addSuffix: row => row.add_suffix(optionsButton),
    });
    dynamicRow.tooltip_text = _('Adjust transparency according to the selected window state');
    addIcon(dynamicRow, 'view-restore-symbolic');
    switchRow.connect('notify::active', onChanged);
    dynamicToggle.connect('notify::active', onChanged);
    return {
        sync(available, blocked, blockedText) {
            switchRow.sensitive = available && !blocked;
            switchRow.subtitle = blocked ? blockedText : '';
            levelRow.visible = switchRow.active && !blocked;
            levelRow.sensitive = available;
            dynamicRow.sensitive = available && !blocked;
            dynamicRow.subtitle = blocked ? blockedText : '';
            optionsButton.sensitive = available && !blocked && dynamicToggle.active;
        },
    };
}

export function addCustomColorRows(group, settings, connectSettings, {
    keyPrefix,
    switchTitle,
    colorTitle,
    gradientTitle,
    gradientTooltip,
    gradientColorTitle,
    gradientDirectionTitle,
    textColorTitle,
    textColorSubtitle,
    onChanged,
}) {
    const enabledKey = `${keyPrefix}custom-panel-color-enabled`;
    const gradientKey = `${keyPrefix}custom-panel-gradient-enabled`;
    const followKey = `${keyPrefix}panel-theme-follow-system`;
    const colorSwitch = createSwitchRow(settings, {
        key: enabledKey,
        title: panelLabel(settings, switchTitle),
    });
    colorSwitch.tooltip_text = _('Use a chosen color instead of the light or dark theme color');
    group.add(addIcon(colorSwitch, 'color-select-symbolic'));
    const colorRow = addColorRow(group, settings, {
        key: `${keyPrefix}custom-panel-color`,
        title: panelLabel(settings, colorTitle),
    }, connectSettings);
    addIcon(colorRow, 'color-select-symbolic');
    const gradientSwitch = createSwitchRow(settings, {
        key: gradientKey,
        title: panelLabel(settings, gradientTitle),
    });
    group.add(addIcon(gradientSwitch, 'applications-graphics-symbolic'));
    const gradientColorRow = addColorRow(group, settings, {
        key: `${keyPrefix}custom-panel-gradient-color`,
        title: panelLabel(settings, gradientColorTitle),
    }, connectSettings);
    addIcon(gradientColorRow, 'color-select-symbolic');
    const gradientDirectionRow = addToggleChoiceRow(group, settings, {
        key: `${keyPrefix}custom-panel-gradient-direction`,
        title: panelLabel(settings, gradientDirectionTitle),
        choices: [
            {value: 'vertical', label: _('Vertical')},
            {value: 'horizontal', label: _('Horizontal')},
        ],
    }, connectSettings);
    gradientDirectionRow.tooltip_text = _('Choose how the gradient flows');
    addIcon(gradientDirectionRow, 'object-flip-horizontal-symbolic');
    const textColorRow = addToggleChoiceRow(group, settings, {
        key: `${keyPrefix}panel-theme`,
        title: panelLabel(settings, textColorTitle),
        subtitle: panelLabel(settings, textColorSubtitle),
        choices: [
            {value: 'dark', label: _('White')},
            {value: 'light', label: _('Black')},
        ],
    }, connectSettings);
    addIcon(textColorRow, 'format-text-bold-symbolic');
    bindPanelLabels(settings, connectSettings, [
        [colorSwitch, 'title', switchTitle],
        [colorRow, 'title', colorTitle],
        [gradientSwitch, 'title', gradientTitle],
        [gradientSwitch, 'tooltip_text', gradientTooltip],
        [gradientColorRow, 'title', gradientColorTitle],
        [gradientDirectionRow, 'title', gradientDirectionTitle],
        [textColorRow, 'title', textColorTitle],
        [textColorRow, 'subtitle', textColorSubtitle],
    ]);
    colorSwitch.connect('notify::active', widget => {
        if (widget.active && settings.get_boolean(followKey))
            settings.set_boolean(followKey, false);
        onChanged();
    });
    gradientSwitch.connect('notify::active', onChanged);
    return {
        sync(available, blocked, blockedText) {
            if (blocked && settings.get_boolean(enabledKey))
                settings.set_boolean(enabledKey, false);
            const enabled = settings.get_boolean(enabledKey);
            const gradientEnabled = enabled && settings.get_boolean(gradientKey);
            const usable = available && !blocked;
            colorSwitch.sensitive = usable;
            colorSwitch.subtitle = blocked ? blockedText : '';
            gradientSwitch.visible = enabled;
            gradientSwitch.sensitive = usable && enabled;
            gradientColorRow.visible = gradientEnabled;
            gradientColorRow.sensitive = usable && gradientEnabled;
            gradientDirectionRow.visible = gradientEnabled;
            gradientDirectionRow.sensitive = usable && gradientEnabled;
            colorRow.visible = enabled;
            colorRow.sensitive = usable && enabled;
            textColorRow.visible = enabled;
            textColorRow.sensitive = usable && enabled;
        },
    };
}

export function addBordersGroup(page, settings, connectSettings, {keyPrefix, tooltip}) {
    const {group, add} = addCardGroup(page, {title: _('Borders')});
    const labels = [];
    for (const [key, title, iconName] of [
        ['panel-border-enabled', _('Show Border in Dark Mode'), 'weather-clear-night-symbolic'],
        ['panel-border-light-enabled', _('Show Border in Light Mode'), 'weather-clear-symbolic'],
    ]) {
        const row = createSwitchRow(settings, {key: keyPrefix + key, title});
        labels.push([row, 'tooltip_text', tooltip]);
        add(addIcon(row, iconName));
    }
    bindPanelLabels(settings, connectSettings, labels);
    return group;
}
