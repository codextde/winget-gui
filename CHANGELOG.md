# Changelog

## 1.0.1 (2026-12-29)

- Winget GUI no longer appears in its own list of updates, it updates itself
- `winget uninstall --silent` removes Winget GUI without opening a window

## 1.0.0 (2026-12-29)

Winget GUI is rewritten. It talks to winget through the interface Microsoft's own tools use, instead of reading its
text output through PowerShell.

New

- Three views: Discover, Installed and Updates, with details for every program: description, publisher, license, release notes, all versions
- Install a certain version, not only the newest one
- Real download progress, cancelling, and a queue: click as many programs as you like
- "Update all", updates you can ignore, and the installed and the new version side by side
- Real icons of installed apps
- App lists: save which apps you have, install them on another PC. The files work with `winget export` and `winget import`
- Sets up winget where it is missing
- English and German, light and dark, in the accent colour of Windows
- Installs without administrator rights, is signed, updates itself, and runs natively on ARM

Fixed

- The window of 0.1.7 had no design at all: its own security policy blocked the stylesheet
- "Package updated" and "Package uninstalled" appeared even when it failed. Errors now say what happened and what to do
- An update without effect is not called a success: Winget GUI looks which version Windows lists afterwards
- "Update" was offered for every installed app, and the version shown was the one in the catalog, not the installed one
- Apps with a long name, an umlaut or an id like `ARP\Machine\X64\{…}` were shown wrong or could not be removed
- Names and ids from the package list were passed to PowerShell as code
- Every start loaded and drew all 17,000 packages, which took up to a minute and 600 MB of memory
- The automatic setup of winget never worked

## 0.1.7 (2023-01-09)

- Content security policy, new icon
