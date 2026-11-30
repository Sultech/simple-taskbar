// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {addClickActionsCard, addPreviewOptionsRow} from './applicationActionRows.js';
import {addHoverAnimationPreview, addHoverAnimationRows} from './hoverAnimationRows.js';
import {
    APPLICATION_CLICK_ANIMATION,
    APP_ICON_HOVER_ANIMATION,
    APP_ICON_MAGNIFY_SETTING_KEYS,
    WINDOW_MINIMIZE_EFFECT,
    appIconMagnifyAllowed,
} from '../shared/applicationAnimations.js';
import {
    HOVER_ACTION,
    PANEL_SCROLL_ACTION,
    SCROLL_ACTION,
} from '../shared/interactionActions.js';

import {
    addComboRow,
    addToggleChoiceRow,
    createSwitchRow,
} from './preferencesWidgets.js';
import {bindBarLabels, bindPanelLabels} from './panelLabels.js';
import {addCardGroup, addIcon} from './panelShapeRows.js';
import {addSliderRow} from './sliderRow.js';

function getApplicationClickAnimationChoices() {
    return [
        {
            value: APPLICATION_CLICK_ANIMATION.NONE,
            label: _('None'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.GNOME_ZOOM_OUT,
            label: _('GNOME Launch Zoom'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.BOUNCE,
            label: _('Bounce'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.JUMP,
            label: _('Jump'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.HEARTBEAT,
            label: _('Heartbeat'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.SQUISH,
            label: _('Squish'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.JELLY,
            label: _('Jelly'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.SPIN,
            label: _('Spin'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.SPIN_3D,
            label: _('3D Spin'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.FLIP,
            label: _('Horizontal Flip'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.ROLL,
            label: _('Roll'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.ZOOM_FADE,
            label: _('Zoom Out & Fade'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.SQUEEZE,
            label: _('Squeeze'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.GLOW,
            label: _('Glow'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.DIM,
            label: _('Dim'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.TADA,
            label: _('Tada'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.SWING,
            label: _('Swing'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.SHAKE,
            label: _('Shake'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.MOVE_UP,
            label: _('Nudge Up'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.MOVE_DOWN,
            label: _('Nudge Down'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.MOVE_LEFT,
            label: _('Nudge Left'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.MOVE_RIGHT,
            label: _('Nudge Right'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.ENLARGE,
            label: _('Pulse Larger'),
        },
        {
            value: APPLICATION_CLICK_ANIMATION.SHRINK,
            label: _('Pulse Smaller'),
        },
    ];
}

function scrollActionChoices(includeVolume = false) {
    const choices = [
        {value: SCROLL_ACTION.SWITCH_WORKSPACE, label: _('Switch Workspace')},
        {value: SCROLL_ACTION.CYCLE_WINDOWS, label: _('Cycle Windows')},
    ];
    if (includeVolume)
        choices.push({value: PANEL_SCROLL_ACTION.CHANGE_VOLUME, label: _('Change Volume')});
    choices.push({value: SCROLL_ACTION.DO_NOTHING, label: _('Do Nothing')});
    return choices;
}

function addScrollDelayRow(card, settings, connectSettings, key) {
    return addIcon(addSliderRow(card, settings, {
        key,
        unit: 'ms',
        title: _('Scroll Delay'),
        lower: 5,
        upper: 250,
        step: 5,
        curve: 2,
    }, connectSettings), 'preferences-system-time-symbolic');
}

function addAppIconScrollCard(page, settings, connectSettings) {
    const card = addCardGroup(page, {title: _('App Icon Scrolling')});
    const action = addComboRow(card, settings, {
        key: 'scroll-icon-action',
        title: _('Scroll Action'),
        choices: scrollActionChoices(),
    }, connectSettings);
    action.tooltip_text = _('Choose what happens when scrolling over an application icon');
    addIcon(action, 'input-touchpad-symbolic');
    const timing = new Adw.ExpanderRow({
        title: _('Scroll Timing'),
        tooltip_text: _('Choose how quickly scrolling over an app icon can repeat'),
    });
    card.add(addIcon(timing, 'preferences-system-time-symbolic'));
    const rows = {add: row => timing.add_row(row)};
    const follow = createSwitchRow(settings, {
        key: 'scroll-icon-follow-panel-delay',
        title: '',
    });
    bindBarLabels(settings, connectSettings, [
        [follow, 'title', [_('Use Taskbar Scroll Delay'), _('Use Panel Scroll Delay'), _('Use Dock Scroll Delay')]],
        [follow, 'tooltip_text', [
            _('Use the same delay as scrolling over empty taskbar space'),
            _('Use the same delay as scrolling over empty panel space'),
            _('Use the same delay as scrolling over empty dock space'),
        ]],
    ]);
    rows.add(addIcon(follow, 'insert-link-symbolic'));
    const delay = addScrollDelayRow(rows, settings, connectSettings, 'scroll-icon-delay');
    delay.tooltip_text = _('Minimum delay between app icon scrolls in milliseconds');
    const sync = () => {
        timing.visible = settings.get_string('scroll-icon-action') !== SCROLL_ACTION.DO_NOTHING;
        if (!timing.visible)
            timing.expanded = false;
        delay.visible = !follow.active;
    };
    follow.connect('notify::active', sync);
    connectSettings(settings, 'changed::scroll-icon-action', sync);
    sync();
    return card.group;
}

export function addEmptyBarScrollCard(page, settings, connectSettings, {dock}) {
    const prefix = dock ? 'dock-' : '';
    const actionKey = prefix + 'workspace-scroll-action';
    const card = addCardGroup(page);
    const action = addComboRow(card, settings, {
        key: actionKey,
        title: _('Scroll Action'),
        choices: scrollActionChoices(true),
    }, connectSettings);
    if (dock) {
        card.group.title = _('Empty Dock Scrolling');
        action.tooltip_text = _('Choose what happens when scrolling over empty dock space');
    } else {
        bindPanelLabels(settings, connectSettings, [
            [card.group, 'title', [_('Empty Taskbar Scrolling'), _('Empty Panel Scrolling')]],
            [action, 'tooltip_text', [
                _('Choose what happens when scrolling over empty taskbar space'),
                _('Choose what happens when scrolling over empty panel space'),
            ]],
        ]);
    }
    addIcon(action, 'input-touchpad-symbolic');
    const delay = addScrollDelayRow(card, settings, connectSettings, prefix + 'workspace-scroll-delay');
    delay.tooltip_text = _('Minimum delay between empty-space scroll actions in milliseconds');
    const direction = createSwitchRow(settings, {
        key: 'panel-scroll-ignore-natural',
        title: _('Ignore Natural Scrolling'),
    });
    bindPanelLabels(settings, connectSettings, [[direction, 'tooltip_text', [
        _('Use traditional scrolling on the taskbar, the Dock, window previews, the volume icon and Quick Settings sliders'),
        _('Use traditional scrolling on the panel, the Dock, window previews, the volume icon and Quick Settings sliders'),
    ]]]);
    card.add(addIcon(direction, 'object-flip-vertical-symbolic'));
    const sync = () => {
        const available = !dock || (settings.get_boolean('dock-mode') && !settings.get_boolean('windows-xp-theme-enabled'));
        card.group.sensitive = available;
        delay.visible = settings.get_string(actionKey) !== PANEL_SCROLL_ACTION.DO_NOTHING;
    };
    connectSettings(settings, `changed::${actionKey}`, sync);
    if (dock) {
        for (const key of ['dock-mode', 'windows-xp-theme-enabled'])
            connectSettings(settings, `changed::${key}`, sync);
    }
    sync();
}

export function addApplicationInteractionGroup({
    page,
    animationsPage,
    groups,
    settings,
    connectSettings,
    previewTheme,
}) {
    const clickGroup = addClickActionsCard(page, settings, connectSettings);
    const hover = addCardGroup(page, {title: _('Hovering')});
    const scrollGroup = addAppIconScrollCard(page, settings, connectSettings);
    const animationPreview = addHoverAnimationPreview(animationsPage, settings, connectSettings, previewTheme);
    const animationGroup = addCardGroup(animationsPage, {title: _('Application Animations')});
    groups.push(clickGroup, hover.group, scrollGroup, animationPreview, animationGroup.group);
    const clickAnimationRow = addComboRow(
        animationGroup,
        settings,
        {
            key: 'application-click-animation',
            title: _('Click Animation'),
            choices: getApplicationClickAnimationChoices(),
        },
        connectSettings
    );
    clickAnimationRow.tooltip_text = _('Choose the animation shown when an application is clicked');
    addIcon(clickAnimationRow, 'input-mouse-symbolic');
    const hoverActionRow = addComboRow(
        hover,
        settings,
        {
            key: 'application-hover-action',
            title: _('Hover Action'),
            choices: [
                {
                    value: HOVER_ACTION.SHOW_PREVIEWS,
                    label: _('Show Previews'),
                },
                {
                    value: HOVER_ACTION.SHOW_TOOLTIP,
                    label: _('Show Tooltip'),
                },
                {
                    value: HOVER_ACTION.DO_NOTHING,
                    label: _('Do Nothing'),
                },
            ],
        },
        connectSettings
    );
    hoverActionRow.tooltip_text = _('Choose what happens when hovering over an application icon');
    addIcon(hoverActionRow, 'view-dual-symbolic');
    addPreviewOptionsRow(hover, settings, connectSettings);
    const hoverAnimationChoices = [
        {
            value: APP_ICON_HOVER_ANIMATION.NONE,
            label: _('None'),
        },
        {
            value: APP_ICON_HOVER_ANIMATION.SIMPLE,
            label: _('Simple'),
        },
        {
            value: APP_ICON_HOVER_ANIMATION.RIPPLE,
            label: _('Ripple'),
        },
        {
            value: APP_ICON_HOVER_ANIMATION.MAGNIFY,
            label: _('Magnify'),
        },
    ];
    const hoverAnimationTypeRow = addComboRow(
        animationGroup,
        settings,
        {
            key: 'animate-appicon-hover-animation-type',
            title: _('Hover Animation'),
            choices: hoverAnimationChoices,
            choicesProvider: () => appIconMagnifyAllowed(settings)
                ? hoverAnimationChoices
                : hoverAnimationChoices.filter(
                    choice => choice.value !==
                        APP_ICON_HOVER_ANIMATION.MAGNIFY
                ),
            choicesChangedKeys: APP_ICON_MAGNIFY_SETTING_KEYS,
        },
        connectSettings
    );
    hoverAnimationTypeRow.tooltip_text = _('Choose the animation style for application icon hover');
    addIcon(hoverAnimationTypeRow, 'starred-symbolic');
    const setAnimationRowsVisible = addHoverAnimationRows(animationGroup, settings, connectSettings);
    if (!settings.isDefaultPanelWindows) {
        const effectsGroup = addCardGroup(animationsPage, {title: _('Window Effects')});
        groups.push(effectsGroup.group);
        const minimizeEffectRow = addToggleChoiceRow(
            effectsGroup,
            settings,
            {
                key: 'window-minimize-effect',
                title: _('Window Minimize Effect'),
                choices: [
                    {
                        value: WINDOW_MINIMIZE_EFFECT.GNOME_DEFAULT,
                        label: _('GNOME Default'),
                    },
                    {
                        value: WINDOW_MINIMIZE_EFFECT.MAGIC_LAMP,
                        label: _('Magic Lamp'),
                    },
                ],
            },
            connectSettings
        );
        minimizeEffectRow.tooltip_text = _('Choose the effect shown when a window is minimized or restored');
        addIcon(minimizeEffectRow, 'window-minimize-symbolic');
    }
    const syncAnimationOptionsSensitivity = () => {
        const enabled = !settings.get_boolean('windows-xp-theme-enabled');
        hoverAnimationTypeRow.sensitive = enabled;
        const type = settings.get_string(
            'animate-appicon-hover-animation-type'
        );
        setAnimationRowsVisible(enabled &&
            type !== APP_ICON_HOVER_ANIMATION.NONE &&
            (type !== APP_ICON_HOVER_ANIMATION.MAGNIFY ||
                appIconMagnifyAllowed(settings)));
    };
    connectSettings(
        settings,
        'changed::animate-appicon-hover-animation-type',
        syncAnimationOptionsSensitivity
    );
    connectSettings(
        settings,
        'changed::windows-xp-theme-enabled',
        syncAnimationOptionsSensitivity
    );
    for (const key of APP_ICON_MAGNIFY_SETTING_KEYS) {
        connectSettings(
            settings,
            `changed::${key}`,
            syncAnimationOptionsSensitivity
        );
    }
    syncAnimationOptionsSensitivity();
}
