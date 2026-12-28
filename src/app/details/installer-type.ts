/** Most names arrive ready from Rust; for some installed apps it only knows winget's raw word. */
const NAMES: Record<string, string> = {
  exe: 'EXE',
  msi: 'MSI',
  msix: 'MSIX',
  appx: 'APPX',
  zip: 'ZIP',
  wix: 'MSI',
  burn: 'Burn',
  inno: 'Inno Setup',
  nullsoft: 'NSIS',
  portable: 'Portable',
  msstore: 'Microsoft Store',
};

export function installerName(type: string): string {
  return NAMES[type.toLowerCase()] ?? type;
}
