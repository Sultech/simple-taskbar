// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {
    ExtensionPreferences,
    gettext as _,
} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {addApplicationIconsGroup} from './src/prefs/applicationIconsGroup.js';
import {addEmptyBarScrollCard} from './src/prefs/applicationInteractionGroup.js';
import {addDockAppearanceGroup} from './src/prefs/dockAppearanceGroup.js';
import {addDockBehaviorGroup} from './src/prefs/dockBehaviorGroup.js';
import {addTaskbarBehaviorGroup} from './src/prefs/taskbarBehaviorGroup.js';
import {createBarPreviewTheme} from './src/prefs/barAppearancePreview.js';
import {createBlurMyShellState} from './src/prefs/blurMyShellState.js';
import {addPanelAppearancePage} from './src/prefs/panelAppearancePage.js';
import {addPanelItemsPage} from './src/prefs/panelItemsPage.js';
import {addDockItemsPage} from './src/prefs/dockItemsPage.js';
import {addLocationsGroup} from './src/prefs/locationsGroup.js';
import {addStartMenuPage} from './src/prefs/startMenuPage.js';
import {SettingsSignalTracker} from './src/prefs/settingsSignalTracker.js';
import {SettingsSearchController} from './src/prefs/settingsSearchController.js';
import {addFeaturesSection, addProfilesPage} from './src/prefs/featuresSection.js';
import {addModesPage} from './src/prefs/panelModeGroup.js';
import {addAppearancePage, addAppsSection, addAutoHidePage, addBarBehaviorPage, addItemsPage, addLocationsPage, addSizePage} from './src/prefs/panelSubpages.js';
import {PreferencesLayout} from './src/prefs/preferencesLayout.js';
import {addAboutPage} from './src/prefs/aboutPage.js';
import {createRoutedSettings} from './src/shared/routedSettings.js';
export default class SimpleTaskbarPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        Gtk.IconTheme.get_for_display(window.get_display()).add_search_path(
            `${this.path}/icons/scalable/actions`
        );
        window.set_default_size(960, 760);
        window.set_search_enabled(false);
        window._preferencesLayout = new PreferencesLayout(window);
        window._settingsSearch = new SettingsSearchController(window);
        window._barPageTabs = [];
        window._preferencesLayout.addHeaderButton(window._settingsSearch.createButton());
        const createSettings = () => createRoutedSettings(this.getSettings(),
            this.getSettings(`${this.metadata['settings-schema']}.legacy`));
        window._settings = createSettings();
        const settings = window._settings;
        const settingsSignalTracker = new SettingsSignalTracker();
        window.connect('close-request', () => {
            window._settingsSearch.destroy();
            window._settingsSearch = null;
            window._barPageTabs = null;
            window._modesPage = null;
            window._preferencesLayout.destroy();
            window._preferencesLayout = null;
            settingsSignalTracker.destroy();
        });
        const connectSettings = (object, signal, callback) =>
            settingsSignalTracker.connect(object, signal, callback);
        const blurMyShell = createBlurMyShellState(settings, connectSettings);
        const blurMyShellPanelBlurEnabled =
            blurMyShell.blurMyShellPanelBlurEnabled;
        const previewThemes = {
            panel: createBarPreviewTheme(settings, connectSettings, {dock: false, blurActive: blurMyShellPanelBlurEnabled}),
            dock: createBarPreviewTheme(settings, connectSettings, {dock: true, blurActive: blurMyShell.dockBlurActive}),
        };
        const panelPositions = [
            {value: 'left', label: _('Left')},
            {value: 'center', label: _('Center')},
            {value: 'right', label: _('Right')},
        ];

        const modesPage = addModesPage({window, settings, createSettings, connectSettings});
        window._modesPage = modesPage;

        const layout = window._preferencesLayout;
        const size = addSizePage({window, settings, connectSettings});
        const appearance = addAppearancePage({window, settings, connectSettings});
        const appPages = addAppsSection({window, settings, connectSettings});
        const locations = addLocationsPage({window, settings, connectSettings});
        const autoHide = addAutoHidePage({window, settings, connectSettings});
        const items = addItemsPage({window, settings, connectSettings});
        const barBehavior = addBarBehaviorPage({window, settings, connectSettings});
        const startMenuSection = layout.addSection({
            title: _('Start Menu'),
            iconName: 'view-app-grid-symbolic',
        });
        const startMenuPage = new Adw.PreferencesPage({title: _('General')});
        const startMenuRow = layout.addSubpage(startMenuSection, {
            title: startMenuPage.title,
            tooltip: _('Choose the menus and set up the Start button'),
            iconName: 'simple-taskbar-start-button-symbolic',
            page: startMenuPage,
        });
        window._settingsSearch.addSubpage({page: startMenuPage, row: startMenuRow});
        const startMenu = addStartMenuPage({
            window,
            page: startMenuPage,
            section: startMenuSection,
            settings,
            extensionPath: this.path,
            panelPositions,
            blurMyShellPanelBlurEnabled,
            blurMyShellPopupBlurEnabled: blurMyShell.blurMyShellPopupBlurEnabled,
            connectSettings,
        });
        blurMyShell.setStartMenuSync(startMenu.syncTransparency);

        addFeaturesSection({window, settings, connectSettings});
        const profilesPage = addProfilesPage({window, settings, createSettings, connectSettings});

        const icons = addApplicationIconsGroup({
            appPages,
            previewThemes,
            settings,
            connectSettings,
            panelPositions,
        });

        const panelAppearance = addPanelAppearancePage({
            sizePage: size.panel,
            appearancePage: appearance.panel,
            settings,
            connectSettings,
            createSettings,
            blurMyShellPanelBlurEnabled,
            blurMyShellPanelColorBlocked: blurMyShell.blurMyShellPanelColorBlocked,
            previewTheme: previewThemes.panel,
            iconSpacingRow: icons.iconSpacingRow,
            appAlignmentRow: icons.appAlignmentRow,
        });
        blurMyShell.setPanelSyncs(
            () => {
                panelAppearance.syncTransparency();
                previewThemes.panel.refresh();
            },
            panelAppearance.syncCustomColor
        );

        const dockAppearance = addDockAppearanceGroup({
            sizePage: size.dock,
            appearancePage: appearance.dock,
            settings,
            connectSettings,
            createSettings,
            dockBlurAvailable: blurMyShell.dockBlurAvailable,
            dockBlurActive: blurMyShell.dockBlurActive,
            previewTheme: previewThemes.dock,
        });
        blurMyShell.setDockPanelSyncs(
            () => {
                dockAppearance.syncTransparency();
                previewThemes.dock.refresh();
            },
            dockAppearance.syncCustomColor
        );

        addEmptyBarScrollCard(barBehavior.panel, settings, connectSettings, {dock: false});
        addTaskbarBehaviorGroup({
            visibilityPage: autoHide.panel,
            behaviorPage: barBehavior.panel,
            settings,
            connectSettings,
            isolateMonitorsSwitch: icons.isolateMonitorsSwitch,
            previewTheme: previewThemes.panel,
        });
        addEmptyBarScrollCard(barBehavior.dock, settings, connectSettings, {dock: true});
        addDockBehaviorGroup({
            visibilityPage: autoHide.dock,
            behaviorPage: barBehavior.dock,
            settings,
            connectSettings,
            previewTheme: previewThemes.dock,
        });

        addPanelItemsPage({
            window,
            settings,
            connectSettings,
            page: items.panel,
            panelPositions,
            followAppAlignmentSwitch: startMenu.followAppAlignmentSwitch,
            previewTheme: previewThemes.panel,
        });
        addDockItemsPage({
            page: items.dock,
            settings,
            connectSettings,
            panelPositions,
            previewTheme: previewThemes.dock,
        });

        addLocationsGroup({
            page: locations.panel,
            dockPage: locations.dock,
            previewThemes,
            settings,
            connectSettings,
        });

        addAboutPage(window, this.path);
        window._settingsSearch.setPages([
            modesPage,
            profilesPage,
        ]);
        layout.attach();

        const showRequestedPage = () => {
            const target = settings.get_string('target-prefs-page');
            if (target === 'start-menu')
                layout.showPage(startMenuPage);
            if (target === 'taskbar' || target === 'dock') {
                for (const selectTab of window._barPageTabs)
                    selectTab(target === 'dock');
                size.show(target === 'dock');
            }

            if (target)
                settings.set_string('target-prefs-page', '');
        };
        connectSettings(settings, 'changed::target-prefs-page', showRequestedPage);
        showRequestedPage();
    }
}
