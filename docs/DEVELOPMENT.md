# Development

## The parts

| Where | What |
|---|---|
| `src/` | The interface: Angular, Tailwind. `src/app/core/api.ts` is the contract with the Rust side |
| `src-tauri/src/winget.rs` | Everything that talks to winget, through its COM API |
| `src-tauri/src/queue.rs` | Installs, updates and removals, one after the other |
| `src-tauri/src/setup.rs` | Gets winget onto PCs without it |
| `src-tauri/src/error.rs` | Turns error numbers into something the interface can explain |
| `src-tauri/vendor/` | The description of winget's COM API; see the README there |

## Run it

Needs [Node 24](https://nodejs.org), [pnpm](https://pnpm.io), [Rust](https://rustup.rs) and the C++ build tools of Visual Studio.

```sh
pnpm install
pnpm tauri dev
```

The interface alone runs in any browser, also on macOS and Linux, with a made-up winget behind it: `pnpm dev`, then
<http://localhost:1420>. `?lang=de`, `?state=missing`, `?state=blocked`, `?updates=none` and `?fail=installed` show the
less common situations.

## Test it

```sh
pnpm test                                             # interface
cd src-tauri && cargo test                            # queue, errors, search order, app lists
cargo test -- --ignored --nocapture --test-threads=1  # against the real winget, Windows only: installs and removes jq
```

## Build on a Mac

`brew install llvm nsis`, `cargo install cargo-xwin`, `rustup target add aarch64-pc-windows-msvc x86_64-pc-windows-msvc`, then

```sh
LC_ALL=en_US.UTF-8 PATH=/opt/homebrew/opt/llvm/bin:$PATH pnpm tauri build --runner cargo-xwin --target aarch64-pc-windows-msvc
```

## Release

1. Describe the changes in `CHANGELOG.md` under `## 1.0.1 (date)`.
2. `scripts/bump-version.sh 1.0.1`, commit, merge.
3. `git tag v1.0.1 && git push origin v1.0.1`
4. Try the installers of the draft release, then publish it.

The release workflow tests, builds and signs both installers and drafts a release with the feed the installed apps update
from. The secrets live in the `release` environment, which only `v*` tags may use: `TAURI_SIGNING_PRIVATE_KEY` and
`TAURI_SIGNING_PRIVATE_KEY_PASSWORD` for the updates, `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`,
`WINDOWS_SIGNING_ENDPOINT`, `WINDOWS_SIGNING_ACCOUNT` and `WINDOWS_SIGNING_PROFILE` for the Windows signature (Azure
Artifact Signing).
