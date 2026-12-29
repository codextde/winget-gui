import { ErrorCode, JobKind } from '../core/api';

type ByKind = Record<JobKind, (name: string) => string>;

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const en = {
  nav: 'Main areas',
  discover: 'Discover',
  installed: 'Installed',
  updates: 'Updates',
  updatesBadge: (n: number) => count(n, 'update available', 'updates available'),
  wingetVersion: (version: string) => `winget ${version}`,
  appUpdateReady: (version: string) => `Version ${version} is ready`,
  appUpdateInstall: 'Install and restart',
  appUpdateInstalling: 'Installing…',
  appUpdateWaits: 'Once all tasks are done',

  search: 'Search apps',
  searchHint: 'Search thousands of apps',
  clearSearch: 'Clear search',
  searching: 'Searching…',
  results: (n: number) => count(n, 'app found', 'apps found'),
  noResults: (query: string) => `Nothing found for “${query}”`,
  noResultsHint: 'Check the spelling, or search for the publisher instead.',
  truncated: (n: number) => `Only the first ${n} matches are shown. Type more to narrow it down.`,
  groups: {
    browsers: 'Browsers',
    communication: 'Communication',
    developer: 'Developer tools',
    media: 'Media',
    utilities: 'Utilities',
    productivity: 'Productivity',
    games: 'Games',
  },

  install: 'Install',
  update: 'Update',
  uninstall: 'Uninstall',
  retry: 'Try again',
  cancel: 'Cancel',
  close: 'Close',
  isInstalled: 'Installed',
  installNamed: (name: string) => `Install ${name}`,
  updateNamed: (name: string) => `Update ${name}`,
  uninstallNamed: (name: string) => `Uninstall ${name}`,
  retryNamed: (name: string) => `Try again: ${name}`,
  stopWaiting: 'Stop waiting',
  cancelNamed: (name: string) => `Cancel: ${name}`,
  versionUnknown: 'Version unknown',
  unknownShort: 'unknown',
  versionChange: (from: string, to: string) => `Version ${from}, newest version ${to}`,

  filter: 'Filter installed apps',
  filterHint: 'Filter',
  appCount: (n: number) => count(n, 'app', 'apps'),
  moreActions: 'More actions',
  exportList: 'Export app list…',
  importList: 'Import app list…',
  exported: 'The app list was saved.',
  exportedPartly:
    'The app list was saved, but winget couldn’t check every app. Some may be missing in it.',
  updatesAvailable: 'Updates available',
  otherApps: 'Other apps on this PC',
  allApps: 'Apps on this PC',
  systemApps: (n: number) => `Runtimes and system components (${n})`,
  noFilterMatch: (query: string) => `No installed app matches “${query}”`,
  noFilterMatchHint: 'It may not be installed yet.',
  searchInCatalog: 'Search for it in Discover',
  noApps: 'No apps found on this PC',
  noAppsHint: 'winget reported an empty list. Refresh to ask again.',
  loadFailed: 'The installed apps couldn’t be loaded',
  refresh: 'Refresh',

  uninstallTitle: (name: string) => `Uninstall ${name}?`,
  uninstallText: 'The app is removed from this PC. Its own uninstaller may ask you something else.',
  uninstallSystem: 'Other apps may rely on this component and stop working without it.',

  importTitle: 'Import app list',
  importMissing: (n: number) =>
    count(n, 'app is missing on this PC', 'apps are missing on this PC'),
  importNothing: 'Every app from the list is already on this PC.',
  importNothingKnown: 'None of the apps from this list can be installed.',
  importInstalled: (n: number) =>
    count(n, 'app is already installed', 'apps are already installed'),
  importUnknown: (n: number) =>
    count(n, 'app isn’t known to winget:', 'apps aren’t known to winget:'),
  installCount: (n: number) => `Install ${count(n, 'app', 'apps')}`,

  updateAll: (n: number) => `Update all (${n})`,
  checkAgain: 'Check again',
  checking: 'Checking…',
  lastChecked: (time: string) => `Last checked at ${time}`,
  ignore: 'Ignore',
  ignoreUpdates: 'Ignore updates for this app',
  ignoreNamed: (name: string) => `Ignore updates for ${name}`,
  ignoredUpdates: (n: number) => `Ignored updates (${n})`,
  showAgain: 'Show again',
  showAgainNamed: (name: string) => `Show updates for ${name} again`,
  upToDate: 'Everything is up to date',
  upToDateHint: 'New versions show up here as soon as winget knows them.',
  checkIncomplete: 'Some updates couldn’t be checked',
  checkIncompleteHint: 'winget didn’t answer completely. Check your connection, then try again.',

  details: 'Details',
  closeDetails: 'Close details',
  description: 'Description',
  installedVersion: 'Installed version',
  newestVersion: 'Newest version',
  publisher: 'Publisher',
  license: 'License',
  installer: 'Installer',
  permissions: 'Permissions',
  elevation: 'Asks for administrator rights',
  noElevation: 'No administrator rights needed',
  scope: 'Installed for',
  scopeUser: 'Only you',
  scopeMachine: 'All users of this PC',
  wingetId: 'winget ID',
  copyId: 'Copy winget ID',
  copied: 'Copied',
  tags: 'Tags',
  homepage: 'Website',
  releaseNotes: 'Release notes',
  support: 'Support',
  privacy: 'Privacy policy',
  otherVersion: 'Install another version',
  version: 'Version',
  noCatalog: 'winget only knows this app from Windows’ own list, so it can’t update it.',
  updatesIgnored: 'Updates for this app are ignored.',
  detailsFailed: 'The details couldn’t be loaded',

  activity: 'Activity',
  showActivity: 'Show all tasks',
  hideActivity: 'Hide tasks',
  clearFinished: 'Clear finished',
  openLog: 'Open log',
  waiting: 'Waiting',
  isWaiting: (name: string) => `${name} is waiting`,
  cancelled: 'Cancelled',
  restartNeeded: 'Restart Windows to finish.',
  takesLong: 'This is taking a while. The installer may be waiting for you in its own window.',
  moreWaiting: (n: number) => `${n} more waiting`,
  downloading: (name: string) => `Downloading ${name}`,
  downloadingShort: 'Downloading…',
  ofSize: (done: string, total: string) => `${done} of ${total}`,
  preparing: (name: string) => `Preparing ${name}`,
  running: {
    install: (name) => `Installing ${name}`,
    upgrade: (name) => `Updating ${name}`,
    uninstall: (name) => `Uninstalling ${name}`,
  } as ByKind,
  runningShort: {
    install: 'Installing…',
    upgrade: 'Updating…',
    uninstall: 'Uninstalling…',
  } as Record<JobKind, string>,
  done: {
    install: (name) => `${name} was installed`,
    upgrade: (name) => `${name} was updated`,
    uninstall: (name) => `${name} was uninstalled`,
  } as ByKind,
  failed: {
    install: (name) => `${name} couldn’t be installed`,
    upgrade: (name) => `${name} couldn’t be updated`,
    uninstall: (name) => `${name} couldn’t be uninstalled`,
  } as ByKind,
  wasCancelled: (name: string) => `${name}: cancelled`,
  allDone: (n: number) => `${count(n, 'task', 'tasks')} finished`,
  allCancelled: 'Cancelled',
  someFailed: (failed: number, total: number) => `${failed} of ${total} tasks failed`,

  setupTitle: 'winget is missing on this PC',
  setupText:
    'Winget GUI installs apps through winget, the package manager from Microsoft. It is part of Windows, but it isn’t set up here yet.',
  setupButton: 'Set up winget',
  setupFailed: 'winget couldn’t be set up',
  setupSteps: {
    register: 'Activating winget…',
    download: 'Downloading winget from Microsoft…',
    install: 'Installing winget…',
    done: 'Done',
  },
  blockedTitle: 'winget is switched off on this PC',
  blockedText:
    'Your organisation has turned off the Windows Package Manager. Winget GUI can’t install or update anything without it.',
  blockedHint: 'Your IT department can allow it with the group policy “Enable App Installer”.',
  startFailed: 'Winget GUI couldn’t start properly',

  closeTitle: 'Tasks are still running',
  closeText:
    'If you close now, waiting apps won’t be installed, and a running one may stay unfinished.',
  keepWorking: 'Keep working',
  closeAnyway: 'Close anyway',

  technicalDetail: (detail: string) => `Technical detail: ${detail}`,
  errors: {
    no_network: {
      title: 'No internet connection',
      advice: 'Check your connection, then try again.',
    },
    hash_mismatch: {
      title: 'The download isn’t the file winget expected',
      advice:
        'For your safety it wasn’t used. Usually the publisher has just released a new version: try again in a few hours.',
    },
    no_installer: {
      title: 'There is no installer for this PC',
      advice: 'The publisher offers nothing that fits your Windows version or processor.',
    },
    needs_admin: {
      title: 'Administrator rights are missing',
      advice: 'Try again and choose “Yes” when Windows asks for permission.',
    },
    app_in_use: {
      title: 'The app is still open',
      advice: 'Close it, then try again.',
    },
    other_install_running: {
      title: 'Windows is busy with another installation',
      advice: 'Wait until it has finished, then try again.',
    },
    disk_full: {
      title: 'Not enough disk space',
      advice: 'Free up some space, then try again.',
    },
    reboot_first: {
      title: 'Windows has to restart first',
      advice: 'Restart your PC, then try again.',
    },
    already_installed: {
      title: 'The app is already installed',
      advice: 'There is nothing left to do.',
    },
    newer_installed: {
      title: 'A newer version is already installed',
      advice: 'To get the older one, uninstall the app first.',
    },
    blocked_by_policy: {
      title: 'Your organisation doesn’t allow this',
      advice: 'Ask your IT department to allow it.',
    },
    missing_dependency: {
      title: 'A component this app needs couldn’t be installed',
      advice: 'Try again. If it keeps failing, the publisher’s website says what the app needs.',
    },
    not_found: {
      title: 'winget can’t find the app',
      advice: 'It may have been removed or renamed. Search for it again.',
    },
    not_supported: {
      title: 'winget can’t do this for this app',
      advice: 'Use the Windows settings instead: Apps > Installed apps.',
    },
    installer_failed: {
      title: 'The app’s own installer reported an error',
      advice: 'Try again. If it keeps failing, ask the publisher.',
    },
    winget_missing: {
      title: 'winget doesn’t respond',
      advice: 'Restart Winget GUI. It then offers to set up winget again.',
    },
    connection_lost: {
      title: 'The connection to winget broke off',
      advice: 'Try again. If that doesn’t help, restart Winget GUI.',
    },
    still_installed: {
      title: 'The app is still on this PC',
      advice: 'Its uninstaller was closed or is still open. Finish it there, or try again.',
    },
    stopped_waiting: {
      title: 'You stopped waiting for the installer',
      advice: 'It may still be running. Finish or close it before you try again.',
    },
    unknown: {
      title: 'Something unexpected went wrong',
      advice: 'Try again. If it keeps happening, please report it on GitHub.',
    },
  } as Record<ErrorCode, { title: string; advice: string }>,
};

export type Dictionary = typeof en;
