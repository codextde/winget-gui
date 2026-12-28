//! Which installed entries are apps, and which are parts other apps rely on.

const PARTS: [&str; 34] = [
    "Microsoft.VCLibs",
    "Microsoft.VCRedist",
    "Microsoft.NET.Native",
    "Microsoft.DotNet",
    "Microsoft.UI.Xaml",
    "Microsoft.WindowsAppRuntime",
    "Microsoft.WinAppRuntime",
    "Microsoft.DirectX",
    "Microsoft.EdgeWebView2Runtime",
    "Microsoft.AppInstaller",
    "Microsoft.Winget.Source",
    "Microsoft.Winget.Fonts.Source",
    "Microsoft.Services.Store.Engagement",
    "Microsoft.Advertising",
    "Microsoft.SecHealthUI",
    "Microsoft.StorePurchaseApp",
    "Microsoft.StartExperiencesApp",
    "Microsoft.WidgetsPlatformRuntime",
    "Microsoft.ApplicationCompatibilityEnhancements",
    "Microsoft.Windows.DevHome",
    "Microsoft.Xbox.TCUI",
    "Microsoft.XboxIdentityProvider",
    "Microsoft.XboxSpeechToTextOverlay",
    "Microsoft.GameInput",
    "Microsoft.LanguageExperiencePack",
    "Microsoft.MicrosoftEdge.Stable",
    "Microsoft.MSODBCSQL",
    "Microsoft.CLRTypesSQLServer",
    "Microsoft.WSL.Kernel",
    "Microsoft.WindowsSDK",
    "MicrosoftWindows.",
    "Microsoft.Windows.Augment",
    "Microsoft.UI.Runtime",
    "Microsoft.XNARedist",
];

pub fn is_system(id: &str) -> bool {
    let name = id.strip_prefix("MSIX\\").unwrap_or(id);
    if PARTS.iter().any(|part| name.starts_with(part)) {
        return !name.starts_with("Microsoft.DotNet.SDK");
    }
    // Codecs: MSIX\Microsoft.HEIFImageExtension_…
    id.starts_with("MSIX\\Microsoft.")
        && name
            .split('_')
            .next()
            .is_some_and(|name| name.ends_with("Extension") || name.ends_with("Extensions"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn apps_stay_apps() {
        for id in [
            "Google.Chrome",
            r"MSIX\Microsoft.WindowsNotepad_11.2609.11.0_arm64__8wekyb3d8bbwe",
            r"ARP\Machine\X64\Extension",
            "Microsoft.Teams",
            "Microsoft.DotNet.SDK.10",
        ] {
            assert!(!is_system(id), "{id}");
        }
    }

    #[test]
    fn runtimes_and_codecs_are_parts() {
        for id in [
            "Microsoft.VCLibs.Desktop.14",
            "Microsoft.DotNet.DesktopRuntime.8",
            r"MSIX\Microsoft.HEIFImageExtension_1.2.70.0_arm64__8wekyb3d8bbwe",
            r"MSIX\Microsoft.VP9VideoExtensions_1.2.48.0_arm64__8wekyb3d8bbwe",
            r"MSIX\MicrosoftWindows.Client.WebExperience_526.28801.60.0_arm64__cw5n1h2txyewy",
        ] {
            assert!(is_system(id), "{id}");
        }
    }
}
