import { Dictionary } from '../i18n/en';

/** winget's name for its community source, where all of these come from. */
export const CURATED_CATALOG = 'winget';

export interface CuratedApp {
  id: string;
  name: string;
  en: string;
  de: string;
  /** Package of the German edition, where the main one is English only. */
  german?: string;
}

export interface CuratedGroup {
  key: keyof Dictionary['groups'];
  apps: CuratedApp[];
}

const app = (id: string, name: string, en: string, de: string, german?: string): CuratedApp => ({
  id,
  name,
  en,
  de,
  german,
});

export const CURATED: CuratedGroup[] = [
  {
    key: 'browsers',
    apps: [
      app(
        'Mozilla.Firefox',
        'Firefox',
        'Independent browser from Mozilla',
        'Unabhängiger Browser von Mozilla',
        'Mozilla.Firefox.de',
      ),
      app('Google.Chrome', 'Google Chrome', 'Browser from Google', 'Browser von Google'),
      app('Brave.Brave', 'Brave', 'Blocks ads and trackers', 'Blockt Werbung und Tracker'),
      app(
        'Vivaldi.Vivaldi',
        'Vivaldi',
        'Browser you can shape to your taste',
        'Browser mit vielen Einstellungen',
      ),
      app(
        'Zen-Team.Zen-Browser',
        'Zen Browser',
        'Browser based on Firefox',
        'Browser auf Firefox-Basis',
      ),
      app('TorProject.TorBrowser', 'Tor Browser', 'Browse anonymously', 'Anonym surfen'),
    ],
  },
  {
    key: 'communication',
    apps: [
      app(
        'Discord.Discord',
        'Discord',
        'Voice and text chat for groups',
        'Sprach- und Textchat für Gruppen',
      ),
      app(
        'OpenWhisperSystems.Signal',
        'Signal',
        'Encrypted messenger',
        'Verschlüsselter Messenger',
      ),
      app(
        'Telegram.TelegramDesktop',
        'Telegram',
        'Messenger with cloud chats',
        'Messenger mit Cloud-Chats',
      ),
      app('SlackTechnologies.Slack', 'Slack', 'Team chat for work', 'Teamchat für die Arbeit'),
      app('Zoom.Zoom', 'Zoom', 'Video meetings', 'Videokonferenzen'),
      app(
        'Mozilla.Thunderbird',
        'Thunderbird',
        'Email, calendar and contacts',
        'E-Mail, Kalender und Kontakte',
        'Mozilla.Thunderbird.de',
      ),
    ],
  },
  {
    key: 'developer',
    apps: [
      app(
        'Microsoft.VisualStudioCode',
        'Visual Studio Code',
        'Code editor from Microsoft',
        'Code-Editor von Microsoft',
      ),
      app('Git.Git', 'Git', 'Version control', 'Versionsverwaltung'),
      app(
        'OpenJS.NodeJS.LTS',
        'Node.js (LTS)',
        'Runs JavaScript outside the browser',
        'JavaScript ohne Browser',
      ),
      app('Python.Python.3.14', 'Python 3.14', 'Programming language', 'Programmiersprache'),
      app(
        'Docker.DockerDesktop',
        'Docker Desktop',
        'Runs containers on your PC',
        'Container auf deinem PC',
      ),
      app(
        'Microsoft.PowerShell',
        'PowerShell',
        'Command line from Microsoft',
        'Kommandozeile von Microsoft',
      ),
    ],
  },
  {
    key: 'media',
    apps: [
      app(
        'VideoLAN.VLC',
        'VLC media player',
        'Plays almost any video and audio',
        'Spielt fast jedes Video ab',
      ),
      app('Spotify.Spotify', 'Spotify', 'Music and podcasts', 'Musik und Podcasts'),
      app(
        'OBSProject.OBSStudio',
        'OBS Studio',
        'Record and stream your screen',
        'Aufnehmen und streamen',
      ),
      app(
        'Audacity.Audacity',
        'Audacity',
        'Record and edit audio',
        'Audio aufnehmen und schneiden',
      ),
      app('GIMP.GIMP.3', 'GIMP', 'Edit photos and images', 'Fotos und Bilder bearbeiten'),
      app('HandBrake.HandBrake', 'HandBrake', 'Convert videos', 'Videos umwandeln'),
    ],
  },
  {
    key: 'utilities',
    apps: [
      app('7zip.7zip', '7-Zip', 'Pack and unpack archives', 'Archive packen und entpacken'),
      app(
        'Microsoft.PowerToys',
        'PowerToys',
        'Handy extras for Windows',
        'Praktische Extras für Windows',
      ),
      app(
        'voidtools.Everything',
        'Everything',
        'Finds files in an instant',
        'Findet Dateien sofort',
      ),
      app(
        'ShareX.ShareX',
        'ShareX',
        'Screenshots and screen recordings',
        'Screenshots und Bildschirmvideos',
      ),
      app('Bitwarden.Bitwarden', 'Bitwarden', 'Password manager', 'Passwortmanager'),
      app(
        'AntibodySoftware.WizTree',
        'WizTree',
        'Shows what fills up your drive',
        'Zeigt, was deine Festplatte füllt',
      ),
    ],
  },
  {
    key: 'productivity',
    apps: [
      app(
        'TheDocumentFoundation.LibreOffice',
        'LibreOffice',
        'Free office suite',
        'Freies Office-Paket',
      ),
      app('Obsidian.Obsidian', 'Obsidian', 'Linked notes as text files', 'Verknüpfte Notizen'),
      app('Notion.Notion', 'Notion', 'Notes, wikis and projects', 'Notizen, Wikis und Projekte'),
      app('Notepad++.Notepad++', 'Notepad++', 'Fast text editor', 'Schneller Texteditor'),
      app(
        'SumatraPDF.SumatraPDF',
        'SumatraPDF',
        'Small and fast PDF reader',
        'Kleiner, schneller PDF-Reader',
      ),
      app(
        'Nextcloud.NextcloudDesktop',
        'Nextcloud',
        'Keeps files in sync with your cloud',
        'Dateien in deiner eigenen Cloud',
      ),
    ],
  },
  {
    key: 'games',
    apps: [
      app('Valve.Steam', 'Steam', 'Game store from Valve', 'Spieleshop von Valve'),
      app(
        'EpicGames.EpicGamesLauncher',
        'Epic Games Launcher',
        'Store with free games every week',
        'Jede Woche ein Gratisspiel',
      ),
      app('GOG.Galaxy', 'GOG Galaxy', 'Games without copy protection', 'Spiele ohne Kopierschutz'),
      app('ElectronicArts.EADesktop', 'EA app', 'Games from Electronic Arts', 'Spiele von EA'),
      app('Ubisoft.Connect', 'Ubisoft Connect', 'Games from Ubisoft', 'Spiele von Ubisoft'),
      app(
        'PrismLauncher.PrismLauncher',
        'Prism Launcher',
        'Several Minecraft setups',
        'Mehrere Minecraft-Installationen',
      ),
    ],
  },
];

/** The edition for this language, unless the other one is installed already. */
export function editionId(
  entry: CuratedApp,
  lang: 'en' | 'de',
  installed: ReadonlyMap<string, unknown>,
): string {
  if (!entry.german) return entry.id;
  const [first, second] = lang === 'de' ? [entry.german, entry.id] : [entry.id, entry.german];
  return !installed.has(first) && installed.has(second) ? second : first;
}
