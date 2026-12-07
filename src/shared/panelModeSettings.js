// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import {defaultPanelWindowsEnabled} from './panelApplicationVisibility.js';

const GNOME_DATE_FORMAT = '%b %-e';
const WINDOWS_DATE_FORMATS = {
    'day-month-year': '%d/%m/%Y',
    'month-day-year': '%m/%d/%Y',
    'year-month-day': '%Y/%m/%d',
};
const GNOME_CLOCK_SEPARATOR = '\u2002';

export const START_BUTTON_LOCATION_KEY = 'default-panel-start-button-location';

export const TASKBAR_GEOMETRY_KEYS = Object.freeze([
    'taskbar-dynamic',
    'taskbar-floating',
    'taskbar-dynamic-floating',
    'windows-xp-theme-enabled',
]);

export const DOCK_FLOATING_KEYS = Object.freeze([
    'dock-panel-mode',
    'dock-floating',
    'dock-panel-mode-floating',
]);

export function usesPanelName(settings) {
    return !settings.get_boolean('windows-10-theme-enabled') &&
        !settings.get_boolean('windows-xp-theme-enabled') &&
        (settings.get_boolean('default-gnome-panel') ||
            settings.get_boolean('dock-mode') ||
            settings.get_boolean('macos-dock-theme-enabled'));
}

function panelGeometryModesAvailable(settings) {
    return !settings.isDock &&
        !settings.get_boolean('windows-xp-theme-enabled');
}

export function dynamicTaskbarEnabled(settings) {
    return panelGeometryModesAvailable(settings) &&
        settings.get_boolean('taskbar-dynamic');
}

export function floatingTaskbarEnabled(settings) {
    return panelGeometryModesAvailable(settings) &&
        settings.get_boolean(settings.get_boolean('taskbar-dynamic')
            ? 'taskbar-dynamic-floating'
            : 'taskbar-floating');
}

export function taskbarGeometryEnabled(settings) {
    return dynamicTaskbarEnabled(settings) || floatingTaskbarEnabled(settings);
}

export function panelApplicationAlignment(settings) {
    return dynamicTaskbarEnabled(settings)
        ? 'center' : settings.get_string('app-alignment');
}

export function startButtonInPanel(settings) {
    return settings.get_boolean('default-gnome-panel') &&
        settings.get_string(START_BUTTON_LOCATION_KEY) === 'panel';
}

export function startButtonAlignmentKey(settings, key) {
    return !settings.isDock && startButtonInPanel(settings)
        ? `default-panel-${key}` : key;
}

function defaultPanelTwinKey(settings, key, defaultPanelKey) {
    return settings.get_boolean('default-gnome-panel') ? defaultPanelKey : key;
}

export function clockStyleKey(settings) {
    return defaultPanelTwinKey(settings, 'clock-style', 'default-panel-clock-style');
}

export const PANEL_BUTTON_PADDING_KEYS = Object.freeze([
    'panel-button-padding',
    'taskbar-dynamic-panel-button-padding',
]);

export function panelButtonPaddingKey(settings) {
    return dynamicTaskbarEnabled(settings)
        ? 'taskbar-dynamic-panel-button-padding'
        : 'panel-button-padding';
}

export function panelButtonCornerRadiusKey(settings) {
    return defaultPanelTwinKey(settings, 'panel-button-corner-radius', 'default-panel-button-corner-radius');
}

export function panelButtonsFollowAppHighlightKey(settings) {
    return defaultPanelTwinKey(settings, 'panel-buttons-follow-app-highlight', 'default-panel-buttons-follow-app-highlight');
}

export function windowsClockEnabled(settings) {
    return !settings.get_boolean('windows-xp-theme-enabled') &&
        settings.get_string(clockStyleKey(settings)) === 'windows';
}

export function startButtonFollowsApplications(settings) {
    if (settings.isDock || !startButtonInPanel(settings))
        return settings.get_boolean('start-button-follow-app-alignment');
    return defaultPanelWindowsEnabled(settings) &&
        settings.get_boolean('default-panel-start-button-follow-app-alignment');
}

export function panelStartButtonPosition(settings) {
    if (dynamicTaskbarEnabled(settings))
        return 'center';

    return startButtonFollowsApplications(settings)
        ? settings.get_string('app-alignment')
        : settings.get_string(startButtonAlignmentKey(settings, 'start-button-position'));
}

export function dockFloatingEnabled(settings) {
    return settings.get_boolean(settings.get_boolean('dock-panel-mode')
        ? 'dock-panel-mode-floating'
        : 'dock-floating');
}

function twelveHourClock(desktopSettings) {
    return desktopSettings.get_string('clock-format') === '12h';
}

function clockTime(desktopSettings, now) {
    const seconds = desktopSettings.get_boolean('clock-show-seconds') ? ':%S' : '';
    return now.format(twelveHourClock(desktopSettings) ? `%l:%M${seconds} %p` : `%R${seconds}`).trim();
}

function clockTimeParts(desktopSettings, now) {
    const twelveHour = twelveHourClock(desktopSettings);
    const parts = [now.format(twelveHour ? '%l' : '%H').trim(), now.format('%M')];
    if (desktopSettings.get_boolean('clock-show-seconds'))
        parts.push(now.format('%S'));
    return {parts, meridiem: twelveHour ? now.format('%p') : null};
}

export function gnomeClockText(desktopSettings, now) {
    const details = [];
    if (desktopSettings.get_boolean('clock-show-weekday'))
        details.push(now.format('%a'));
    if (desktopSettings.get_boolean('clock-show-date'))
        details.push(now.format(GNOME_DATE_FORMAT));
    const time = clockTime(desktopSettings, now);
    return details.length > 0 ? `${details.join(' ')}${GNOME_CLOCK_SEPARATOR}${time}` : time;
}

export function clockLayoutCandidates(settings, desktopSettings, now, {windows, vertical}) {
    const time = clockTime(desktopSettings, now);
    const weekday = desktopSettings.get_boolean('clock-show-weekday') ? now.format('%a') : null;
    const dateFormat = windows ? WINDOWS_DATE_FORMATS[settings.get_string('clock-date-order')] : GNOME_DATE_FORMAT;
    const date = desktopSettings.get_boolean('clock-show-date') ? now.format(dateFormat) : null;
    const details = [];
    if (weekday && date)
        details.push(`${weekday} ${date}`);
    if (date)
        details.push(date);
    if (weekday)
        details.push(weekday);

    const candidates = [
        ...details.flatMap(detail => [
            {lines: [time, detail], stacked: true},
            {lines: [`${detail} ${time}`], stacked: false},
        ]),
        {lines: [time], stacked: false},
    ];
    if (vertical)
        candidates.push({...clockTimeParts(desktopSettings, now), stacked: true});
    return candidates;
}
