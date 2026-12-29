<img src="app-icon.png" width="72" alt="">

# Winget GUI

A small, fast window for [winget](https://learn.microsoft.com/windows/package-manager/), the package manager that is
part of Windows. Find programs, install them with one click, keep everything on your PC up to date.

**[Download for Windows](https://github.com/codextde/winget-gui/releases/latest)** (about 2 MB, Windows 10 and 11, Intel/AMD and ARM)

![Discover: popular apps with one Install button each](docs/images/discover.png)

- **Discover**: search more than 17,000 programs, or pick from the popular ones. Click as many as you like, they install one after the other.
- **Installed**: everything on this PC, with the version you have. Remove what you don't need.
- **Updates**: the old and the new version side by side, one button for all of them. Ignore the apps you don't want to update.
- **Details**: description, publisher, license, release notes, and every older version, in case you need one.
- **New PC**: export your app list, import it there, done. The files also work with `winget export` and `winget import`.
- winget is missing? Winget GUI sets it up.

English and German, light and dark. No account, no tracking, no ads.

| Updates | Details |
|---|---|
| ![Updates with the old and the new version](docs/images/updates.png) | ![Details of a program](docs/images/details.png) |

## Good to know

- Winget GUI asks winget through its official programming interface. What it shows and installs is exactly what winget knows and does; the programs come straight from their publishers.
- Some installers ask for administrator rights. That is the installer of the program, not Winget GUI, which never needs them.
- Programs install without a wizard, at most with a small progress window, and their package terms are accepted for you, like with `winget install --accept-package-agreements`. License and homepage are in the details.
- The Microsoft Store as a source is left out: it wants its own terms accepted and your region sent. Sources you added to winget yourself are searched too.

## Development

[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) explains how to run, test and release it. What changed: [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE), © Codext GmbH. winget is a product of Microsoft; this project is not affiliated with Microsoft. The app
logos belong to their owners.
