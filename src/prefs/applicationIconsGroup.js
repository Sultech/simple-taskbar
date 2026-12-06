// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {DefaultPanelWindowSettings} from '../shared/defaultPanelWindowSettings.js';
import {defaultPanelWindowsEnabled} from '../shared/panelApplicationVisibility.js';
import {createDefaultPanelIconSizingRows} from './defaultPanelIconSizing.js';
import {isDefaultPanelWithoutDock} from '../shared/panelModeProfiles.js';
import {panelApplicationAlignment} from '../shared/panelModeSettings.js';
import {axisPanelPositions} from './panelPositionChoices.js';
import {activePanelPosition} from '../shared/panelPositionUtils.js';
import {addApplicationGroupingRows} from './applicationGroupingRows.js';
import {addHighlightGroups} from './highlightSettingsGroup.js';
import {createNotificationBadgeRow, createProgressBarRow} from './iconStatusRows.js';
import {addRunningIndicatorPreview} from './runningIndicatorPreview.js';
import {addApplicationIconPreview} from './applicationIconPreview.js';
import {addApplicationInteractionGroup} from './applicationInteractionGroup.js';
import {addCardGroup, addCardSwitch, addCardSwitchExpander, addIcon, expanderRows} from './panelShapeRows.js';
import {addStyleBanner, setUnavailableReason} from './availabilityNotices.js';
import {addSliderRow} from './sliderRow.js';
import {
    MAX_ICON_EDGE_PADDING,
    MAX_ICON_SIZE,
    MIN_ICON_SIZE,
    MIN_ICON_EDGE_PADDING,
} from '../shared/panelSizing.js';
import {
    RUNNING_INDICATOR_RESERVE_SETTINGS,
    RUNNING_INDICATOR_STYLES,
    runningIndicatorFillsLength,
    runningIndicatorReserveIsPossible,
} from '../shared/runningIndicatorSettings.js';
import {
    addColorRow,
    addComboRow,
    addToggleChoiceRow,
} from './preferencesWidgets.js';

function addApplicationIconControls({
    page,
    groups,
    lockGroup,
    settings,
    connectSettings,
    panelPositions,
    positionKey = 'panel-position',
    edgePaddingTooltip,
}) {
    const group = addCardGroup(page, {title: _('Icon Layout')});
    const advanced = new Adw.ExpanderRow({title: _('Advanced Sizing')});
    const advancedRows = expanderRows(advanced);
    groups.push(group.group);

    const defaultPanelSizing = settings.isDefaultPanelWindows
        ? createDefaultPanelIconSizingRows(settings, connectSettings)
        : null;
    const iconSizeRow = defaultPanelSizing ? defaultPanelSizing.iconSizeRow : addSliderRow(
        group,
        settings,
        {
            key: 'icon-size',
            title: _('Icon Size'),
            subtitle: '',
            lower: MIN_ICON_SIZE,
            upper: MAX_ICON_SIZE,
        },
        connectSettings
    );
    if (defaultPanelSizing)
        group.add(iconSizeRow);
    const dockMinIconSizeRow = addSliderRow(
        advancedRows,
        settings,
        {
            key: 'dock-min-icon-size',
            title: _('Minimum Icon Size'),
            subtitle: '',
            lower: MIN_ICON_SIZE,
            upper: MAX_ICON_SIZE,
        },
        connectSettings
    );
    const iconSpacingRow = addSliderRow(
        group,
        settings,
        {
            key: 'icon-spacing',
            title: _('Icon Spacing'),
            lower: 0,
            upper: 16,
        },
        connectSettings
    );
    const iconEdgePaddingRow = defaultPanelSizing ? defaultPanelSizing.iconEdgePaddingRow : addSliderRow(
        advancedRows,
        settings,
        {
            key: 'icon-edge-padding',
            title: _('Icon Edge Padding'),
            subtitle: '',
            lower: MIN_ICON_EDGE_PADDING,
            upper: MAX_ICON_EDGE_PADDING,
        },
        connectSettings
    );
    if (defaultPanelSizing)
        advancedRows.add(iconEdgePaddingRow);
    const syncIconCardLock = () => {
        lockGroup(group.group, settings.get_boolean('windows-xp-theme-enabled'));
    };
    connectSettings(settings, 'changed::windows-xp-theme-enabled', syncIconCardLock);
    syncIconCardLock();
    const appAlignmentRow = addComboRow(
        group,
        settings,
        {
            key: 'app-alignment',
            getValue: () => panelApplicationAlignment(settings),
            title: _('Icon Alignment'),
            choices: panelPositions.slice(0, 2),
            choicesProvider: () => axisPanelPositions(
                settings.get_string(positionKey),
                panelPositions
            ).slice(0, 2),
            choicesChangedKeys: [positionKey, 'taskbar-dynamic', 'windows-xp-theme-enabled'],
        },
        connectSettings
    );
    group.add(addIcon(advanced, 'document-properties-symbolic'));
    if (!defaultPanelSizing) {
        iconSizeRow.tooltip_text = _('The panel grows automatically when larger icons need more room');
        iconEdgePaddingRow.tooltip_text = edgePaddingTooltip;
    }
    dockMinIconSizeRow.tooltip_text = _('Smallest application icon size used when space is limited');
    iconSpacingRow.tooltip_text = _('Space between application icons');
    appAlignmentRow.tooltip_text = _('Choose the application icon alignment');
    addIcon(iconSizeRow, 'zoom-in-symbolic');
    addIcon(dockMinIconSizeRow, 'zoom-out-symbolic');
    addIcon(iconSpacingRow, 'simple-taskbar-item-spacing-symbolic');
    addIcon(iconEdgePaddingRow, 'simple-taskbar-side-padding-symbolic');
    addIcon(appAlignmentRow, 'simple-taskbar-icon-alignment-symbolic');

    addHighlightGroups({page, groups, settings, connectSettings, dock: positionKey === 'dock-position'});

    const syncMinimumIconSize = () => {
        const enabled = !settings.isDefaultPanelWindows &&
            !settings.get_boolean('windows-xp-theme-enabled') &&
            !isDefaultPanelWithoutDock(settings);
        dockMinIconSizeRow.visible = enabled;
        if (!enabled || settings.get_boolean('panel-profile-transition'))
            return;

        const maximum = settings.get_int('icon-size');
        dockMinIconSizeRow.get_adjustment().set_upper(maximum);
        if (settings.get_int('dock-min-icon-size') > maximum)
            settings.set_int('dock-min-icon-size', maximum);
        dockMinIconSizeRow.set_value(settings.get_int('dock-min-icon-size'));
    };
    for (const key of [
        'dock-mode',
        'windows-xp-theme-enabled',
        'default-gnome-panel',
        'icon-size',
        'panel-profile-transition',
    ]) {
        connectSettings(
            settings,
            `changed::${key}`,
            syncMinimumIconSize
        );
    }
    syncMinimumIconSize();

    return {
        iconSpacingRow,
        appAlignmentRow,
    };
}

function addIndicatorControls({
    page,
    groups,
    settings,
    connectSettings,
    previewTheme,
    dock,
}) {
    const preview = addRunningIndicatorPreview(page, settings, connectSettings, previewTheme, dock);
    const styleLabels = {
        rounded: _('Rounded'),
        dots: _('Dots'),
        squares: _('Squares'),
        dashes: _('Dashes'),
        segmented: _('Segmented'),
        solid: _('Solid'),
        ciliora: _('Ciliora'),
        metro: _('Metro'),
    };
    const layout = addCardGroup(page, {title: _('Style and Position')});
    const colors = addCardGroup(page, {title: _('Colors')});
    groups.push(preview, layout.group, colors.group);

    const styleRow = addComboRow(layout, settings, {
        key: 'running-indicator-style',
        title: _('Style'),
        choices: RUNNING_INDICATOR_STYLES.map(value => ({value, label: styleLabels[value]})),
    }, connectSettings);
    styleRow.tooltip_text = _('Choose the shape of indicators around running applications');
    addIcon(styleRow, 'view-more-horizontal-symbolic');
    const positionRow = addToggleChoiceRow(layout, settings, {
        key: 'running-indicator-position',
        title: _('Position'),
        choices: [
            {value: 'top', label: _('Top')},
            {value: 'bottom', label: _('Bottom')},
            {value: 'left', label: _('Left')},
            {value: 'right', label: _('Right')},
        ],
    }, connectSettings);
    positionRow.tooltip_text = _('Choose which edge of the application icon to use');
    addIcon(positionRow, 'go-bottom-symbolic');
    const sizeRow = addSliderRow(layout, settings, {
        key: 'running-indicator-size',
        title: _('Size'),
        lower: 1,
        upper: 5,
    }, connectSettings);
    sizeRow.tooltip_text = _('Choose the indicator thickness in pixels');
    addIcon(sizeRow, 'object-flip-vertical-symbolic');
    const stretchSwitch = addCardSwitch(layout, settings, {
        key: 'running-indicator-full-length',
        title: _('Stretch Indicators'),
        tooltip: _('Run indicators the full length of the application icon'),
        iconName: 'object-flip-horizontal-symbolic',
    });
    const reserveRow = addCardSwitchExpander(layout, settings, {
        key: RUNNING_INDICATOR_RESERVE_SETTINGS.enabled,
        title: _('Reserve Space'),
        tooltip: _('Add space beside indicators for Glass and Classic effects'),
        iconName: 'simple-taskbar-side-padding-symbolic',
    }, connectSettings);
    const reserveRows = expanderRows(reserveRow);
    addCardSwitch(reserveRows, settings, {
        key: RUNNING_INDICATOR_RESERVE_SETTINGS.symmetrical,
        title: _('Symmetrical'),
        tooltip: _('Add the same reserve to the opposite side'),
        iconName: 'object-flip-horizontal-symbolic',
    });
    const reserveSizeRow = addSliderRow(reserveRows, settings, {
        key: RUNNING_INDICATOR_RESERVE_SETTINGS.size,
        title: _('Reserve Size'),
        lower: 1,
        upper: 20,
    }, connectSettings);
    reserveSizeRow.tooltip_text = _('Reserve in pixels');
    addIcon(reserveSizeRow, 'simple-taskbar-side-padding-symbolic');

    const colorModeRow = addComboRow(colors, settings, {
        key: 'custom-indicator-colors-enabled',
        title: _('Color'),
        choices: [
            {value: 'theme', label: _('Theme')},
            {value: 'match', label: _('Match Icon')},
            {value: 'custom', label: _('Custom')},
        ],
        getValue: () => {
            if (settings.get_boolean('custom-indicator-colors-enabled'))
                return 'custom';
            return settings.get_boolean('match-icon-color') ? 'match' : 'theme';
        },
        setValue: mode => {
            settings.set_boolean('custom-indicator-colors-enabled', mode === 'custom');
            settings.set_boolean('match-icon-color', mode === 'match');
        },
        changedKeys: ['match-icon-color'],
    }, connectSettings);
    colorModeRow.tooltip_text = _('Use the theme colors, the application icon color, or colors of your own');
    addIcon(colorModeRow, 'color-select-symbolic');
    const focusedColorRow = addColorRow(colors, settings, {
        key: 'focused-indicator-color',
        title: _('Focused Color'),
    }, connectSettings);
    addIcon(focusedColorRow, 'focus-windows-symbolic');
    const unfocusedColorRow = addColorRow(colors, settings, {
        key: 'unfocused-indicator-color',
        title: _('Unfocused Color'),
    }, connectSettings);
    addIcon(unfocusedColorRow, 'color-select-symbolic');

    const syncIndicatorControls = () => {
        const windows10Theme = settings.get_boolean('windows-10-theme-enabled');
        const style = settings.get_string('running-indicator-style');
        const custom = settings.get_boolean('custom-indicator-colors-enabled');
        styleRow.visible = !windows10Theme;
        sizeRow.visible = !windows10Theme;
        stretchSwitch.visible = !windows10Theme && runningIndicatorFillsLength(style);
        reserveRow.visible = runningIndicatorReserveIsPossible(
            activePanelPosition(settings),
            settings.get_string('running-indicator-position')
        );
        focusedColorRow.visible = custom;
        unfocusedColorRow.visible = custom;
    };
    for (const key of [
        'windows-10-theme-enabled',
        'dock-position',
        'panel-position',
        'running-indicator-position',
        'running-indicator-style',
        'custom-indicator-colors-enabled',
    ])
        connectSettings(settings, `changed::${key}`, syncIndicatorControls);
    syncIndicatorControls();
}

function addOverflowAndIsolationControls({
    page,
    groups,
    settings,
    connectSettings,
    overflowTooltip,
    flyoutLabel,
    monitorTooltip,
}) {
    const card = addCardGroup(page, {title: _('Overflow and Isolation')});
    groups.push(card.group);
    const overflow = addCardSwitchExpander(card, settings, {
        key: 'application-overflow-enabled',
        title: _('Enable Application Overflow'),
        tooltip: overflowTooltip,
        iconName: 'view-more-horizontal-symbolic',
    }, connectSettings);
    const style = addComboRow(expanderRows(overflow), settings, {
        key: 'application-overflow-style',
        title: _('Overflow Style'),
        choices: [
            {value: 'taskbar', label: flyoutLabel},
            {value: 'list', label: _('Application List')},
        ],
    }, connectSettings);
    addIcon(style, 'view-grid-symbolic');
    const syncOverflow = () => {
        overflow.visible = !settings.get_boolean('windows-xp-theme-enabled');
    };
    connectSettings(settings, 'changed::windows-xp-theme-enabled', syncOverflow);
    syncOverflow();

    addCardSwitch(card, settings, {
        key: 'isolate-workspaces',
        title: _('Isolate Workspaces'),
        tooltip: _('Show running applications from the current workspace only'),
        iconName: 'preferences-desktop-multitasking-symbolic',
    });
    return addCardSwitch(card, settings, {
        key: 'isolate-monitors',
        title: _('Isolate Monitors'),
        tooltip: monitorTooltip,
        iconName: 'preferences-desktop-display-symbolic',
    });
}

function addApplicationSections({
    pages,
    settings,
    connectSettings,
    panelPositions,
    positionKey,
    previewTheme,
    edgePaddingTooltip,
    overflowTooltip,
    monitorTooltip,
}) {
    const groups = [addApplicationIconPreview(pages.icons, settings, connectSettings, positionKey, previewTheme)];
    const lockedGroups = new Set();
    let sectionVisible = true;
    const syncGroups = () => {
        for (const group of groups)
            group.visible = sectionVisible && !lockedGroups.has(group);
    };
    const lockGroup = (group, locked) => {
        if (locked)
            lockedGroups.add(group);
        else
            lockedGroups.delete(group);
        group.visible = sectionVisible && !locked;
    };
    const controls = addApplicationIconControls({
        page: pages.icons,
        groups,
        lockGroup,
        settings,
        connectSettings,
        panelPositions,
        positionKey,
        edgePaddingTooltip,
    });
    addApplicationInteractionGroup({
        page: pages.interaction,
        animationsPage: pages.animations,
        groups,
        settings,
        connectSettings,
        previewTheme,
    });
    const status = addCardGroup(pages.icons, {title: _('Badges and Progress')});
    status.add(createNotificationBadgeRow(settings, connectSettings));
    status.add(createProgressBarRow(settings, connectSettings));
    groups.push(status.group);

    addApplicationGroupingRows({page: pages.grouping, groups, settings, connectSettings, positionKey, previewTheme});
    const isolateMonitorsSwitch = addOverflowAndIsolationControls({
        page: pages.grouping,
        groups,
        settings,
        connectSettings,
        overflowTooltip,
        flyoutLabel: positionKey === 'dock-position' ? _('Dock Flyout')
            : settings.isDefaultPanelWindows ? _('Panel Flyout') : _('Taskbar Flyout'),
        monitorTooltip,
    });
    addIndicatorControls({
        page: pages.indicators,
        groups,
        settings,
        connectSettings,
        previewTheme,
        dock: positionKey === 'dock-position',
    });
    const setVisible = visible => {
        sectionVisible = visible;
        syncGroups();
    };
    return {controls, isolateMonitorsSwitch, setVisible};
}

function addDockApplicationSections({pages, settings, connectSettings, panelPositions, previewTheme}) {
    const {controls} = addApplicationSections({
        pages,
        settings,
        connectSettings,
        panelPositions,
        positionKey: 'dock-position',
        previewTheme,
        edgePaddingTooltip: _(
            'Space between icons and the Dock edges; lower it to fit larger icons in a thinner Dock'
        ),
        overflowTooltip: _(
            'Show applications that do not fit in an overflow popup instead of scrolling the Dock'
        ),
        monitorTooltip: _(
            'Show running applications only in the Dock for their monitor'
        ),
    });
    const syncDockApplicationIcons = () => {
        setUnavailableReason(controls.appAlignmentRow,
            settings.get_boolean('dock-panel-mode') ? '' : _('Needs the Full Width shape'));
    };
    for (const key of ['dock-mode', 'dock-panel-mode'])
        connectSettings(settings, `changed::${key}`, syncDockApplicationIcons);
    syncDockApplicationIcons();
}

function addDefaultPanelApplicationSections({pages, settings, connectSettings, panelPositions, previewTheme}) {
    const windowSettings = new DefaultPanelWindowSettings(settings);
    const {isolateMonitorsSwitch, setVisible} = addApplicationSections({
        pages,
        settings: windowSettings,
        connectSettings,
        panelPositions,
        positionKey: 'panel-position',
        previewTheme,
        overflowTooltip: _('Show windows that do not fit in an overflow popup instead of scrolling the panel'),
        monitorTooltip: _('Show running windows only on the panel for their monitor'),
    });
    const syncMonitorIsolation = () => {
        setUnavailableReason(isolateMonitorsSwitch,
            settings.get_boolean('multi-monitor-panels') ? '' : _('Needs Show Panel on All Monitors'));
    };
    connectSettings(settings, 'changed::multi-monitor-panels', syncMonitorIsolation);
    syncMonitorIsolation();
    const syncVisibility = () => {
        setVisible(defaultPanelWindowsEnabled(settings));
    };
    for (const key of ['default-gnome-panel', 'default-panel-show-running-windows', 'panel-position'])
        connectSettings(settings, `changed::${key}`, syncVisibility);
    syncVisibility();
}

export function addApplicationIconsGroup({
    appPages,
    previewThemes,
    settings,
    connectSettings,
    panelPositions,
}) {
    const panelPages = appPages.panel;
    const {
        controls,
        isolateMonitorsSwitch,
        setVisible,
    } = addApplicationSections({
        pages: panelPages,
        settings,
        connectSettings,
        panelPositions,
        positionKey: 'panel-position',
        previewTheme: previewThemes.panel,
        edgePaddingTooltip: _(
            'Space between icons and the taskbar edges; lower it to fit larger icons in a thinner taskbar'
        ),
        overflowTooltip: _(
            'Show applications that do not fit in an overflow popup instead of scrolling the taskbar'
        ),
        monitorTooltip: _(
            'Show running applications only on the taskbar for their monitor'
        ),
    });
    const syncTaskbarApplicationIcons = () => {
        setVisible(!settings.get_boolean('default-gnome-panel'));
    };
    for (const key of ['default-gnome-panel', 'dock-mode'])
        connectSettings(settings, `changed::${key}`, syncTaskbarApplicationIcons);
    syncTaskbarApplicationIcons();
    addDefaultPanelApplicationSections({pages: panelPages, settings, connectSettings, panelPositions, previewTheme: previewThemes.panel});
    addStyleBanner(panelPages.icons.page, settings, connectSettings, {windowsXp: true, windows10: true});
    addStyleBanner(panelPages.grouping.page, settings, connectSettings, {windowsXp: true});
    addStyleBanner(panelPages.indicators.page, settings, connectSettings, {windows10: true});
    addStyleBanner(panelPages.animations.page, settings, connectSettings, {windowsXp: true});
    addDockApplicationSections({
        pages: appPages.dock,
        settings,
        connectSettings,
        panelPositions,
        previewTheme: previewThemes.dock,
    });

    return {
        iconSpacingRow: controls.iconSpacingRow,
        appAlignmentRow: controls.appAlignmentRow,
        isolateMonitorsSwitch,
    };
}
