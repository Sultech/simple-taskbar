// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {AUTO_HIDE_REVEAL_MODE, DODGE_WINDOW_MODE, pressureRevealAtBottom} from '../shared/autoHideSettings.js';
import {addComboRow, addToggleChoiceRow} from './preferencesWidgets.js';
import {bindPanelLabels} from './panelLabels.js';
import {addBarPreview, addCardGroup, addCardSwitch, addIcon} from './panelShapeRows.js';
import {addSliderRow} from './sliderRow.js';
import {setUnavailableReason} from './availabilityNotices.js';

export function windowDodgeModeChoices() {
    return [
        {
            value: DODGE_WINDOW_MODE.ALL_WINDOWS,
            label: _('All windows'),
        },
        {
            value: DODGE_WINDOW_MODE.FOCUSED_APPLICATION,
            label: _('Only focused application’s windows'),
        },
        {
            value: DODGE_WINDOW_MODE.FOCUSED_WINDOW,
            label: _('Only focused window'),
        },
        {
            value: DODGE_WINDOW_MODE.MAXIMIZED_WINDOWS,
            label: _('Only maximized windows'),
        },
    ];
}

export function addWindowDodgeGroup(
    page,
    settings,
    {
        enabledKey,
        modeKey,
        pointerRevealKey,
        autohideKey,
        stopWindowsKey,
        stopWindowsTitle,
        stopWindowsTooltip,
        autoHideKeys: keys,
        positionKey,
        visibilityDescription,
        visibilityTooltip,
        modeSubtitle,
        pointerRevealSubtitle,
        timingDescriptions,
        edgeReveal,
        dock,
        previewTheme,
        isAvailable = () => true,
        availabilityKeys = [],
        connectSettings,
    }
) {
    const disableCompetingMode = (selectedKey, competingKey) => {
        if (settings.get_boolean(selectedKey) && settings.get_boolean(competingKey))
            settings.set_boolean(competingKey, false);
    };
    connectSettings(settings, `changed::${enabledKey}`, () => disableCompetingMode(enabledKey, autohideKey));
    connectSettings(settings, `changed::${autohideKey}`, () => disableCompetingMode(autohideKey, enabledKey));
    disableCompetingMode(enabledKey, autohideKey);

    addBarPreview(page, settings, connectSettings, {
        dock,
        previewTheme,
        visibility: {autoHideKey: autohideKey, dodgeKey: enabledKey, pointerRevealKey},
    });
    const visibilityCard = addCardGroup(page, {title: _('Hiding')});
    const visibilityRow = addComboRow(visibilityCard, settings, {
        key: autohideKey,
        title: _('Visibility'),
        choices: [
            {value: 'always', label: _('Always Shown')},
            {value: 'autohide', label: _('Auto-hide')},
            {value: 'dodge', label: _('Dodge Windows')},
        ],
        getValue: () => {
            if (settings.get_boolean(autohideKey))
                return 'autohide';
            return settings.get_boolean(enabledKey) ? 'dodge' : 'always';
        },
        setValue: value => {
            settings.set_boolean(autohideKey, value === 'autohide');
            settings.set_boolean(enabledKey, value === 'dodge');
        },
        changedKeys: [enabledKey],
    }, connectSettings);
    addIcon(visibilityRow, 'view-reveal-symbolic');
    const modeRow = addComboRow(visibilityCard, settings, {
        key: modeKey,
        title: _('Windows to Dodge'),
        choices: windowDodgeModeChoices(),
    }, connectSettings);
    addIcon(modeRow, 'focus-windows-symbolic');
    const stopWindowsRow = addCardSwitch(visibilityCard, settings, {
        key: stopWindowsKey,
        title: '',
        tooltip: '',
        iconName: 'window-restore-symbolic',
    });

    const reveal = addCardGroup(page, {title: _('Reveal and Hide')});
    const pointerRevealRow = addCardSwitch(reveal, settings, {
        key: pointerRevealKey,
        title: _('Reveal on Pointer'),
        tooltip: '',
        iconName: 'input-mouse-symbolic',
    });
    const revealModeRow = addToggleChoiceRow(reveal, settings, {
        key: keys.revealMode,
        title: _('Reveal'),
        choices: [
            {value: AUTO_HIDE_REVEAL_MODE.INSTANT, label: _('Instant')},
            {value: AUTO_HIDE_REVEAL_MODE.DELAY, label: _('After a Delay')},
            {value: AUTO_HIDE_REVEAL_MODE.PRESSURE, label: _('Push Edge')},
        ],
    }, connectSettings);
    addIcon(revealModeRow, 'go-up-symbolic');
    const delayRow = addSliderRow(reveal, settings, {
        key: keys.revealDelay,
        unit: 'ms',
        title: _('Reveal Delay'),
        lower: 50,
        upper: 2000,
        curve: 2,
        step: 50,
    }, connectSettings);
    delayRow.tooltip_text = _('How long the pointer rests on the edge, in milliseconds');
    addIcon(delayRow, 'preferences-system-time-symbolic');
    const pressureRow = addSliderRow(reveal, settings, {
        key: keys.pressureThreshold,
        unit: 'px',
        title: _('Activation Pressure'),
        lower: 0,
        upper: 500,
        step: 10,
    }, connectSettings);
    pressureRow.tooltip_text = _('How far to push past the edge before revealing. Turns off the bottom hot edge when placed at the bottom.');
    addIcon(pressureRow, 'go-down-symbolic');
    const fullscreenRow = addCardSwitch(reveal, settings, {
        key: keys.revealFullscreen,
        title: _('Reveal Over Fullscreen Apps'),
        tooltip: '',
        iconName: 'view-fullscreen-symbolic',
    });
    const edgeRevealRow = addCardSwitch(reveal, settings, {
        key: edgeReveal.key,
        title: '',
        tooltip: '',
        iconName: 'simple-taskbar-side-padding-symbolic',
    });
    const overviewRow = addCardSwitch(reveal, settings, {
        key: keys.revealOverview,
        title: _('Reveal in Overview'),
        tooltip: '',
        iconName: 'view-app-grid-symbolic',
    });
    const hideDelayRow = addSliderRow(reveal, settings, {
        key: keys.hideDelay,
        unit: 'ms',
        title: _('Hide Delay'),
        lower: 0,
        upper: 2000,
        curve: 2,
        step: 50,
    }, connectSettings);
    addIcon(hideDelayRow, 'preferences-system-time-symbolic');

    bindPanelLabels(settings, connectSettings, [
        [visibilityCard.group, 'tooltip_text', visibilityDescription],
        [visibilityRow, 'tooltip_text', visibilityTooltip],
        [modeRow, 'tooltip_text', modeSubtitle],
        [stopWindowsRow, 'title', stopWindowsTitle],
        [stopWindowsRow, 'tooltip_text', stopWindowsTooltip],
        [reveal.group, 'tooltip_text', timingDescriptions.reveal],
        [pointerRevealRow, 'tooltip_text', pointerRevealSubtitle],
        [revealModeRow, 'tooltip_text', timingDescriptions.revealMode],
        [edgeRevealRow, 'title', edgeReveal.title],
        [edgeRevealRow, 'tooltip_text', edgeReveal.subtitle],
        [hideDelayRow, 'tooltip_text', timingDescriptions.hideDelay],
        [overviewRow, 'tooltip_text', [
            _('Show the auto-hidden taskbar or Dock while the Overview is open'),
            _('Show the auto-hidden panel or Dock while the Overview is open'),
        ]],
        [fullscreenRow, 'tooltip_text', [
            _('Allow the pointer to reveal the taskbar or Dock over fullscreen applications'),
            _('Allow the pointer to reveal the panel or Dock over fullscreen applications'),
        ]],
    ]);

    const disableHotEdgeWithPressure = () => {
        if (pressureRevealAtBottom(settings, keys.revealMode, positionKey))
            settings.set_boolean('hot-edge-overview-enabled', false);
    };
    connectSettings(settings, `changed::${keys.revealMode}`, disableHotEdgeWithPressure);
    disableHotEdgeWithPressure();

    const sync = () => {
        const autohide = settings.get_boolean(autohideKey);
        const dodge = settings.get_boolean(enabledKey);
        const revealable = (autohide || dodge) && settings.get_boolean(pointerRevealKey);
        const mode = settings.get_string(keys.revealMode);
        visibilityCard.group.sensitive = isAvailable();
        reveal.group.sensitive = isAvailable();
        modeRow.visible = dodge;
        stopWindowsRow.visible = !autohide && !dodge;
        reveal.group.visible = autohide || dodge;
        for (const row of [revealModeRow, fullscreenRow])
            row.visible = revealable;
        delayRow.visible = revealable && mode === AUTO_HIDE_REVEAL_MODE.DELAY;
        pressureRow.visible = revealable && mode === AUTO_HIDE_REVEAL_MODE.PRESSURE;
        edgeRevealRow.visible = revealable;
        setUnavailableReason(edgeRevealRow, edgeReveal.isAvailable() ? '' : _('Needs the Fit to Contents shape or Floating'));
        overviewRow.visible = autohide;
    };
    for (const key of [autohideKey, enabledKey, pointerRevealKey, keys.revealMode, ...edgeReveal.changedKeys, ...availabilityKeys])
        connectSettings(settings, `changed::${key}`, sync);
    sync();
}
