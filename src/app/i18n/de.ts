import { Dictionary } from './en';

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const de: Dictionary = {
  nav: 'Hauptbereiche',
  discover: 'Entdecken',
  installed: 'Installiert',
  updates: 'Updates',
  updatesBadge: (n) => count(n, 'Update verfügbar', 'Updates verfügbar'),
  wingetVersion: (version) => `winget ${version}`,
  appUpdateReady: (version) => `Version ${version} ist da`,
  appUpdateInstall: 'Installieren und neu starten',
  appUpdateInstalling: 'Wird installiert …',
  appUpdateWaits: 'Sobald alle Aufgaben fertig sind',

  search: 'Apps suchen',
  searchHint: 'Tausende Apps durchsuchen',
  clearSearch: 'Suche leeren',
  searching: 'Suche läuft …',
  results: (n) => count(n, 'App gefunden', 'Apps gefunden'),
  noResults: (query) => `Nichts gefunden für „${query}“`,
  noResultsHint: 'Prüf die Schreibweise oder such nach dem Hersteller.',
  truncated: (n) =>
    `Nur die ersten ${n} Treffer sind zu sehen. Tipp mehr ein, um sie einzugrenzen.`,
  groups: {
    browsers: 'Browser',
    communication: 'Kommunikation',
    developer: 'Entwicklung',
    media: 'Medien',
    utilities: 'Werkzeuge',
    productivity: 'Produktivität',
    games: 'Spiele',
  },

  install: 'Installieren',
  update: 'Aktualisieren',
  uninstall: 'Deinstallieren',
  retry: 'Nochmal versuchen',
  cancel: 'Abbrechen',
  close: 'Schließen',
  isInstalled: 'Installiert',
  installNamed: (name) => `${name} installieren`,
  updateNamed: (name) => `${name} aktualisieren`,
  uninstallNamed: (name) => `${name} deinstallieren`,
  retryNamed: (name) => `Nochmal versuchen: ${name}`,
  stopWaiting: 'Nicht mehr warten',
  cancelNamed: (name) => `Abbrechen: ${name}`,
  versionUnknown: 'Version unbekannt',
  unknownShort: 'unbekannt',
  versionChange: (from, to) => `Version ${from}, neueste Version ${to}`,

  filter: 'Installierte Apps filtern',
  filterHint: 'Filtern',
  appCount: (n) => count(n, 'App', 'Apps'),
  moreActions: 'Weitere Aktionen',
  exportList: 'App-Liste exportieren …',
  importList: 'App-Liste importieren …',
  exported: 'Die App-Liste ist gespeichert.',
  exportedPartly:
    'Die App-Liste ist gespeichert, aber winget konnte nicht jede App prüfen. Einige fehlen vielleicht darin.',
  updatesAvailable: 'Updates verfügbar',
  otherApps: 'Weitere Apps auf diesem PC',
  allApps: 'Apps auf diesem PC',
  systemApps: (n) => `Laufzeiten und Systemteile (${n})`,
  noFilterMatch: (query) => `Keine installierte App passt zu „${query}“`,
  noFilterMatchHint: 'Vielleicht ist sie noch nicht installiert.',
  searchInCatalog: 'Unter „Entdecken“ suchen',
  noApps: 'Keine Apps auf diesem PC gefunden',
  noAppsHint: 'winget hat eine leere Liste gemeldet. Lade sie neu, um noch einmal zu fragen.',
  loadFailed: 'Die installierten Apps konnten nicht geladen werden',
  refresh: 'Neu laden',

  uninstallTitle: (name) => `${name} deinstallieren?`,
  uninstallText:
    'Die App wird von diesem PC entfernt. Vielleicht fragt ihr eigenes Deinstallationsprogramm noch etwas.',
  uninstallSystem: 'Andere Apps könnten diese Komponente brauchen und ohne sie nicht mehr laufen.',

  importTitle: 'App-Liste importieren',
  importMissing: (n) => count(n, 'App fehlt auf diesem PC', 'Apps fehlen auf diesem PC'),
  importNothing: 'Alle Apps aus der Liste sind schon auf diesem PC.',
  importNothingKnown: 'Keine App aus dieser Liste lässt sich installieren.',
  importInstalled: (n) => count(n, 'App ist schon installiert', 'Apps sind schon installiert'),
  importUnknown: (n) => count(n, 'App kennt winget nicht:', 'Apps kennt winget nicht:'),
  installCount: (n) => `${count(n, 'App', 'Apps')} installieren`,

  updateAll: (n) => `Alle aktualisieren (${n})`,
  checkAgain: 'Erneut suchen',
  checking: 'Suche läuft …',
  lastChecked: (time) => `Zuletzt geprüft um ${time}`,
  ignore: 'Ignorieren',
  ignoreUpdates: 'Updates für diese App ignorieren',
  ignoreNamed: (name) => `Updates für ${name} ignorieren`,
  ignoredUpdates: (n) => `Ignorierte Updates (${n})`,
  showAgain: 'Wieder anzeigen',
  showAgainNamed: (name) => `Updates für ${name} wieder anzeigen`,
  upToDate: 'Alles ist aktuell',
  upToDateHint: 'Neue Versionen erscheinen hier, sobald winget sie kennt.',
  checkIncomplete: 'Einige Updates konnten nicht geprüft werden',
  checkIncompleteHint:
    'winget hat nicht vollständig geantwortet. Prüf deine Verbindung und versuch es nochmal.',

  details: 'Details',
  closeDetails: 'Details schließen',
  description: 'Beschreibung',
  installedVersion: 'Installierte Version',
  newestVersion: 'Neueste Version',
  publisher: 'Hersteller',
  license: 'Lizenz',
  installer: 'Installer',
  permissions: 'Rechte',
  elevation: 'Verlangt Administratorrechte',
  noElevation: 'Keine Administratorrechte nötig',
  scope: 'Installiert für',
  scopeUser: 'Nur dich',
  scopeMachine: 'Alle Benutzer dieses PCs',
  wingetId: 'winget-ID',
  copyId: 'winget-ID kopieren',
  copied: 'Kopiert',
  tags: 'Schlagwörter',
  homepage: 'Website',
  releaseNotes: 'Versionshinweise',
  support: 'Support',
  privacy: 'Datenschutz',
  otherVersion: 'Andere Version installieren',
  version: 'Version',
  noCatalog:
    'winget kennt diese App nur aus der Liste von Windows und kann sie deshalb nicht aktualisieren.',
  updatesIgnored: 'Updates für diese App werden ignoriert.',
  detailsFailed: 'Die Details konnten nicht geladen werden',

  activity: 'Aufgaben',
  showActivity: 'Alle Aufgaben anzeigen',
  hideActivity: 'Aufgaben ausblenden',
  clearFinished: 'Fertige entfernen',
  openLog: 'Protokoll öffnen',
  waiting: 'Wartet',
  isWaiting: (name) => `${name} wartet`,
  cancelled: 'Abgebrochen',
  restartNeeded: 'Starte Windows neu, um es abzuschließen.',
  takesLong:
    'Das dauert schon eine Weile. Vielleicht wartet das Installationsprogramm in seinem eigenen Fenster auf dich.',
  moreWaiting: (n) => (n === 1 ? '1 weitere wartet' : `${n} weitere warten`),
  downloading: (name) => `${name} wird geladen`,
  downloadingShort: 'Wird geladen …',
  ofSize: (done, total) => `${done} von ${total}`,
  preparing: (name) => `${name} wird vorbereitet`,
  running: {
    install: (name) => `${name} wird installiert`,
    upgrade: (name) => `${name} wird aktualisiert`,
    uninstall: (name) => `${name} wird deinstalliert`,
  },
  runningShort: {
    install: 'Installiert …',
    upgrade: 'Aktualisiert …',
    uninstall: 'Deinstalliert …',
  },
  done: {
    install: (name) => `${name} ist installiert`,
    upgrade: (name) => `${name} ist aktualisiert`,
    uninstall: (name) => `${name} ist deinstalliert`,
  },
  failed: {
    install: (name) => `${name} konnte nicht installiert werden`,
    upgrade: (name) => `${name} konnte nicht aktualisiert werden`,
    uninstall: (name) => `${name} konnte nicht deinstalliert werden`,
  },
  wasCancelled: (name) => `${name}: abgebrochen`,
  allDone: (n) => `${count(n, 'Aufgabe', 'Aufgaben')} fertig`,
  allCancelled: 'Abgebrochen',
  someFailed: (failed, total) => `${failed} von ${total} Aufgaben fehlgeschlagen`,

  setupTitle: 'Auf diesem PC fehlt winget',
  setupText:
    'Winget GUI installiert Apps über winget, den Paketmanager von Microsoft. Er gehört zu Windows, ist hier aber noch nicht eingerichtet.',
  setupButton: 'winget einrichten',
  setupFailed: 'winget konnte nicht eingerichtet werden',
  setupSteps: {
    register: 'winget wird aktiviert …',
    download: 'winget wird von Microsoft geladen …',
    install: 'winget wird installiert …',
    done: 'Fertig',
  },
  blockedTitle: 'winget ist auf diesem PC abgeschaltet',
  blockedText:
    'Deine Organisation hat den Windows-Paketmanager abgeschaltet. Ohne ihn kann Winget GUI nichts installieren oder aktualisieren.',
  blockedHint:
    'Deine IT-Abteilung kann ihn mit der Gruppenrichtlinie „App-Installer aktivieren“ erlauben.',
  startFailed: 'Winget GUI konnte nicht richtig starten',

  closeTitle: 'Es laufen noch Aufgaben',
  closeText:
    'Wenn du jetzt schließt, werden wartende Apps nicht installiert, und eine laufende bleibt vielleicht unfertig.',
  keepWorking: 'Weiterarbeiten',
  closeAnyway: 'Trotzdem schließen',

  technicalDetail: (detail) => `Technisches Detail: ${detail}`,
  errors: {
    no_network: {
      title: 'Keine Internetverbindung',
      advice: 'Prüf deine Verbindung und versuch es dann nochmal.',
    },
    hash_mismatch: {
      title: 'Der Download ist nicht die Datei, die winget erwartet',
      advice:
        'Zu deiner Sicherheit wurde er nicht verwendet. Meist hat der Hersteller gerade eine neue Version veröffentlicht: Versuch es in ein paar Stunden nochmal.',
    },
    no_installer: {
      title: 'Für diesen PC gibt es keinen Installer',
      advice: 'Der Hersteller bietet nichts an, das zu deinem Windows oder Prozessor passt.',
    },
    needs_admin: {
      title: 'Administratorrechte fehlen',
      advice: 'Versuch es nochmal und wähl „Ja“, wenn Windows um Erlaubnis fragt.',
    },
    app_in_use: {
      title: 'Die App ist noch geöffnet',
      advice: 'Schließ sie und versuch es dann nochmal.',
    },
    other_install_running: {
      title: 'Windows installiert gerade etwas anderes',
      advice: 'Warte, bis das fertig ist, und versuch es dann nochmal.',
    },
    disk_full: {
      title: 'Zu wenig Speicherplatz',
      advice: 'Schaff etwas Platz und versuch es dann nochmal.',
    },
    reboot_first: {
      title: 'Windows muss zuerst neu starten',
      advice: 'Starte deinen PC neu und versuch es dann nochmal.',
    },
    already_installed: {
      title: 'Die App ist schon installiert',
      advice: 'Es gibt nichts mehr zu tun.',
    },
    newer_installed: {
      title: 'Eine neuere Version ist schon installiert',
      advice: 'Wenn du die ältere willst, deinstalliere die App zuerst.',
    },
    blocked_by_policy: {
      title: 'Deine Organisation erlaubt das nicht',
      advice: 'Bitte deine IT-Abteilung, es freizugeben.',
    },
    missing_dependency: {
      title: 'Eine nötige Komponente konnte nicht installiert werden',
      advice:
        'Versuch es nochmal. Klappt es weiter nicht, steht auf der Website des Herstellers, was die App braucht.',
    },
    not_found: {
      title: 'winget findet die App nicht',
      advice: 'Vielleicht wurde sie entfernt oder umbenannt. Such noch einmal nach ihr.',
    },
    not_supported: {
      title: 'Das kann winget bei dieser App nicht',
      advice: 'Nimm stattdessen die Windows-Einstellungen: Apps > Installierte Apps.',
    },
    installer_failed: {
      title: 'Der Installer der App hat einen Fehler gemeldet',
      advice: 'Versuch es nochmal. Klappt es weiter nicht, frag den Hersteller.',
    },
    winget_missing: {
      title: 'winget antwortet nicht',
      advice: 'Starte Winget GUI neu. Dann kannst du winget wieder einrichten.',
    },
    connection_lost: {
      title: 'Die Verbindung zu winget ist abgebrochen',
      advice: 'Versuch es nochmal. Hilft das nicht, starte Winget GUI neu.',
    },
    still_installed: {
      title: 'Die App ist noch auf diesem PC',
      advice:
        'Ihr Deinstallationsprogramm wurde geschlossen oder ist noch offen. Schließ es dort ab oder versuch es nochmal.',
    },
    stopped_waiting: {
      title: 'Du wartest nicht mehr auf das Installationsprogramm',
      advice: 'Vielleicht läuft es noch. Beende es, bevor du es nochmal versuchst.',
    },
    unknown: {
      title: 'Etwas Unerwartetes ist schiefgegangen',
      advice: 'Versuch es nochmal. Passiert es wieder, melde es bitte auf GitHub.',
    },
  },
};
