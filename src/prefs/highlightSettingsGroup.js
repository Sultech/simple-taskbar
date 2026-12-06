// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {
    CLASSIC_HIGHLIGHT_SETTINGS,
    HIGHLIGHT_LENGTH_SETTINGS,
    HIGHLIGHT_SIZE_SETTINGS,
    TASKBAR_HIGHLIGHT_STYLE,
} from '../shared/classicHighlightSettings.js';
import {
    highlightFitToIconHasEffect,
    highlightLengthLowerBound,
    highlightLengthUpperBound,
    highlightSizeLowerBound,
    highlightSizeUpperBound,
    matchHighlightSizeParity,
    taskbarAppLabelsVisible,
} from '../shared/panelSizing.js';
import {addCardGroup, addCardSwitch, addCardSwitchExpander, addIcon, expanderRows} from './panelShapeRows.js';
import {setUnavailableReason} from './availabilityNotices.js';
import {dynamicTaskbarEnabled} from '../shared/panelModeSettings.js';
import {addColorRow, createStateChoiceRow, createSwitchRow} from './preferencesWidgets.js';
import {addSliderRow} from './sliderRow.js';
import {RUNNING_INDICATOR_RESERVE_SETTING_KEYS} from '../shared/runningIndicatorSettings.js';
import {previewSizingSettings} from './barAppearancePreview.js';

const PANEL_SHAPE_KEYS = [
    'default-gnome-panel',
    'dock-mode',
    'dock-panel-mode',
    'dock-panel-height-follow-icon-size',
    'panel-height-follow-icon-size',
    'taskbar-dynamic',
    'hide-app-labels',
    'panel-position',
    'dock-position',
];

function fitToIconReason(settings) {
    if (settings.get_boolean(HIGHLIGHT_SIZE_SETTINGS.enabled))
        return _('Not used while Custom Highlight Thickness is on');
    if (highlightFitToIconHasEffect(settings))
        return '';
    const dock = settings.isDock || settings.get_boolean('dock-mode');
    const fullWidth = dock ? settings.get_boolean('dock-panel-mode') : !dynamicTaskbarEnabled(settings);
    return fullWidth
        ? _('Not used while Match Thickness to Icon Size is on')
        : _('Needs the Full Width shape');
}

function addExtentRow(card, settings, connectSettings, {keys, title, tooltip, sliderTitle, iconName, bounds, boundsKeys = []}) {
    const expander = addCardSwitchExpander(card, settings, {key: keys.enabled, title, tooltip, iconName}, connectSettings);
    const [initialLower, initialUpper] = bounds(settings.get_int('icon-size'));
    addSliderRow(null, settings, {
        key: keys.size,
        title: sliderTitle,
        lower: initialLower,
        upper: initialUpper,
        step: 2,
        addRow: sliderRow => expander.add_row(addIcon(sliderRow, iconName)),
        getBounds: () => bounds(settings.get_int('icon-size')),
        boundsChangedKeys: ['icon-size', ...boundsKeys],
    }, connectSettings);
    const alignStoredSize = () => {
        if (settings.get_boolean('windows-10-theme-enabled'))
            return;
        const iconSize = settings.get_int('icon-size');
        const stored = settings.get_int(keys.size);
        const aligned = Math.max(bounds(iconSize)[0], matchHighlightSizeParity(stored, iconSize));
        if (aligned !== stored)
            settings.set_int(keys.size, aligned);
    };
    expander.connect('map', alignStoredSize);
    return expander;
}

export function addHighlightGroups({page, groups, settings, connectSettings, dock}) {
    const sizing = previewSizingSettings(settings, dock);
    const highlight = addCardGroup(page, {title: _('Highlight')});
    groups.push(highlight.group);
    const styleRow = createStateChoiceRow(settings, connectSettings, {
        title: _('Hover and Focus Effect'),
        tooltip: _('Choose the highlight texture shown in the preview'),
        choices: [
            {value: TASKBAR_HIGHLIGHT_STYLE.GLASS, label: _('Glass')},
            {value: TASKBAR_HIGHLIGHT_STYLE.CLASSIC, label: _('Classic')},
        ],
        getValue: () => settings.get_string('taskbar-highlight-style'),
        setValue: style => settings.set_string('taskbar-highlight-style', style),
        changedKeys: ['taskbar-highlight-style'],
    });
    highlight.add(addIcon(styleRow, 'simple-taskbar-highlight-symbolic'));
    const radiusRow = addSliderRow(highlight, settings, {
        key: CLASSIC_HIGHLIGHT_SETTINGS.borderRadius,
        title: _('Corner Radius'),
        lower: 0,
        upper: 10,
    }, connectSettings);
    radiusRow.tooltip_text = _('Border radius in pixels');
    addIcon(radiusRow, 'simple-taskbar-corner-radius-symbolic');
    const fitToIconSwitch = addCardSwitch(highlight, settings, {
        key: HIGHLIGHT_SIZE_SETTINGS.followIcon,
        title: _('Fit Highlight to Icon'),
        tooltip: _('Keep the highlight around the icon and running indicator instead of following the panel thickness'),
        iconName: 'zoom-fit-best-symbolic',
    });
    const options = new Adw.ExpanderRow({title: _('Highlight Options')});
    highlight.add(addIcon(options, 'view-more-symbolic'));
    const optionRows = expanderRows(options);
    const thicknessRow = addExtentRow(optionRows, settings, connectSettings, {
        keys: HIGHLIGHT_SIZE_SETTINGS,
        title: _('Custom Highlight Thickness'),
        tooltip: _('Keep the highlight a fixed size instead of following the panel thickness'),
        sliderTitle: _('Thickness'),
        iconName: 'object-flip-vertical-symbolic',
        bounds: iconSize => [highlightSizeLowerBound(iconSize), highlightSizeUpperBound(iconSize)],
    });
    const lengthRow = settings.isDefaultPanelWindows ? null : addExtentRow(optionRows, settings, connectSettings, {
        keys: HIGHLIGHT_LENGTH_SETTINGS,
        title: _('Custom Highlight Length'),
        tooltip: _('Grow the highlight along the panel beyond the application icon'),
        sliderTitle: _('Length'),
        iconName: 'object-flip-horizontal-symbolic',
        bounds: iconSize => [highlightLengthLowerBound(sizing, iconSize), highlightLengthUpperBound(iconSize)],
        boundsKeys: ['panel-position', 'dock-position', 'dock-mode', 'default-gnome-panel', 'default-panel-show-running-windows',
            'windows-xp-theme-enabled', 'running-indicator-position', ...RUNNING_INDICATOR_RESERVE_SETTING_KEYS],
    });

    const hoverSwitch = addCardSwitch(optionRows, settings, {
        key: CLASSIC_HIGHLIGHT_SETTINGS.hoverEnabled,
        title: _('Highlight Hovered Apps'),
        tooltip: _('Highlight application icons under the pointer'),
        iconName: 'input-mouse-symbolic',
    });
    const hoverExpander = addCardSwitchExpander(optionRows, settings, {
        key: CLASSIC_HIGHLIGHT_SETTINGS.hoverEnabled,
        title: _('Highlight Hovered Apps'),
        tooltip: _('Highlight application icons under the pointer'),
        iconName: 'input-mouse-symbolic',
    }, connectSettings);
    const hoverRows = expanderRows(hoverExpander);
    for (const [key, title] of [
        [CLASSIC_HIGHLIGHT_SETTINGS.hoverColor, _('Hover Color')],
        [CLASSIC_HIGHLIGHT_SETTINGS.pressedColor, _('Pressed Color')],
    ])
        addIcon(addColorRow(hoverRows, settings, {key, title}, connectSettings), 'color-select-symbolic');

    const focusSwitch = addCardSwitch(optionRows, settings, {
        key: CLASSIC_HIGHLIGHT_SETTINGS.focusEnabled,
        title: _('Highlight the Focused App'),
        tooltip: _('Keep a highlight behind the application that owns the active window'),
        iconName: 'focus-windows-symbolic',
    });
    const focusExpander = addCardSwitchExpander(optionRows, settings, {
        key: CLASSIC_HIGHLIGHT_SETTINGS.focusEnabled,
        title: _('Highlight the Focused App'),
        tooltip: _('Keep a highlight behind the application that owns the active window'),
        iconName: 'focus-windows-symbolic',
    }, connectSettings);
    const focusRows = expanderRows(focusExpander);
    const dominantSwitch = createSwitchRow(settings, {
        key: CLASSIC_HIGHLIGHT_SETTINGS.focusDominant,
        title: _('Use Icon Dominant Color'),
    });
    focusRows.add(addIcon(dominantSwitch, 'color-select-symbolic'));
    const focusColorRow = addColorRow(focusRows, settings, {
        key: CLASSIC_HIGHLIGHT_SETTINGS.focusColor,
        title: _('Focus Color'),
    }, connectSettings);
    addIcon(focusColorRow, 'color-select-symbolic');
    const opacityRow = addSliderRow(focusRows, settings, {
        key: CLASSIC_HIGHLIGHT_SETTINGS.focusOpacity,
        unit: '%',
        title: _('Opacity'),
        lower: 5,
        upper: 100,
        step: 5,
    }, connectSettings);
    addIcon(opacityRow, 'simple-taskbar-transparency-symbolic');

    const sync = () => {
        const style = settings.get_string('taskbar-highlight-style');
        const classic = style === TASKBAR_HIGHLIGHT_STYLE.CLASSIC;
        const windows10 = settings.get_boolean('windows-10-theme-enabled');
        const windowsXp = settings.get_boolean('windows-xp-theme-enabled');
        highlight.group.title = windowsXp ? '' : _('Highlight');
        styleRow.visible = !windowsXp && !windows10;
        options.visible = !windowsXp;
        hoverSwitch.visible = !classic;
        hoverExpander.visible = classic;
        focusSwitch.visible = !classic;
        focusExpander.visible = classic;
        focusColorRow.visible = !settings.get_boolean(CLASSIC_HIGHLIGHT_SETTINGS.focusDominant);
        radiusRow.visible = !windowsXp && !windows10 && (settings.get_boolean(CLASSIC_HIGHLIGHT_SETTINGS.hoverEnabled) ||
            settings.get_boolean(CLASSIC_HIGHLIGHT_SETTINGS.focusEnabled));
        thicknessRow.visible = !windows10;
        fitToIconSwitch.visible = !windowsXp && !windows10;
        setUnavailableReason(fitToIconSwitch, fitToIconReason(settings));
        if (lengthRow) {
            lengthRow.visible = !windows10;
            setUnavailableReason(lengthRow, taskbarAppLabelsVisible(settings) ? _('Not used while app labels are shown') : '');
        }
    };
    for (const key of [
        'taskbar-highlight-style',
        'windows-10-theme-enabled',
        'windows-xp-theme-enabled',
        'combine-app-buttons-mode',
        CLASSIC_HIGHLIGHT_SETTINGS.focusDominant,
        CLASSIC_HIGHLIGHT_SETTINGS.hoverEnabled,
        CLASSIC_HIGHLIGHT_SETTINGS.focusEnabled,
        HIGHLIGHT_SIZE_SETTINGS.enabled,
        ...(settings.isDefaultPanelWindows ? [] : PANEL_SHAPE_KEYS),
    ])
        connectSettings(settings, `changed::${key}`, sync);
    sync();
}
