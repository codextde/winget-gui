//! Turns winget's and Windows' error numbers into something the interface can explain.
//! Numbers: microsoft/winget-cli doc/windows/package-manager/winget/returnCodes.md

use serde::Serialize;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ErrorCode {
    NoNetwork,
    HashMismatch,
    NoInstaller,
    NeedsAdmin,
    AppInUse,
    OtherInstallRunning,
    DiskFull,
    RebootFirst,
    AlreadyInstalled,
    NewerInstalled,
    BlockedByPolicy,
    MissingDependency,
    NotFound,
    NotSupported,
    InstallerFailed,
    WingetMissing,
    ConnectionLost,
    StillInstalled,
    StoppedWaiting,
    Unknown,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct AppError {
    pub code: ErrorCode,
    pub detail: Option<String>,
}

impl AppError {
    pub fn new(code: ErrorCode) -> Self {
        Self { code, detail: None }
    }

    pub fn unknown(detail: impl std::fmt::Display) -> Self {
        Self {
            code: ErrorCode::Unknown,
            detail: Some(detail.to_string()),
        }
    }

    pub fn from_hresult(hresult: i32) -> Self {
        Self {
            code: classify(hresult as u32),
            detail: Some(format!("0x{:08X}", hresult as u32)),
        }
    }
}

/// How a finished installer ended, from winget's result.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Outcome {
    Done {
        reboot: bool,
    },
    /// The installer reported no error, but Windows still lists the old version.
    Unchanged,
    Cancelled,
    Failed(AppError),
}

impl Outcome {
    /// `hresult` is winget's own error, `exit_code` the one of the installer it ran.
    pub fn of(ok: bool, hresult: i32, exit_code: u32, reboot: bool) -> Self {
        if ok {
            return Self::Done { reboot };
        }
        match exit_code {
            1641 | 3010 => return Self::Done { reboot: true },
            1223 | 1602 => return Self::Cancelled,
            _ => {}
        }
        match hresult as u32 {
            // Refusing the administrator prompt arrives as ERROR_CANCELLED.
            0x8007_04C7 | 0x8A15_0005 | 0x8A15_010C => return Self::Cancelled,
            0x8A15_0109 | 0x8A15_010B => return Self::Done { reboot: true },
            _ => {}
        }
        let known = classify(hresult as u32);
        if exit_code != 0 && matches!(known, ErrorCode::Unknown | ErrorCode::InstallerFailed) {
            return Self::Failed(AppError {
                code: classify_exit(exit_code),
                detail: Some(format!("exit code {}", exit_code as i32)),
            });
        }
        Self::Failed(AppError::from_hresult(hresult))
    }
}

/// The winget service went away in the middle of a call, for example because App Installer updated itself.
pub fn connection_lost(hresult: i32) -> bool {
    matches!(
        hresult as u32,
        0x8007_06BA | 0x8007_06BE | 0x8007_06BF | 0x8001_0108 | 0x8001_0007 | 0x8001_0012 | 0x8000_01FD
    )
}

fn classify(hresult: u32) -> ErrorCode {
    use ErrorCode::*;
    if connection_lost(hresult as i32) {
        return ConnectionLost;
    }
    match hresult {
        0x8A15_0011 | 0x8A15_002D | 0x8A15_002E | 0x8A15_0060 => HashMismatch,
        0x8A15_0010 | 0x8A15_0113 => NoInstaller,
        0x8A15_0019 | 0x8007_02E4 | 0x8007_0005 => NeedsAdmin,
        0x8A15_0101 | 0x8A15_0103 | 0x8A15_0111 | 0x8007_0020 | 0x8007_3D02 => AppInUse,
        0x8A15_0102 | 0x8007_0652 | 0x8A15_006D => OtherInstallRunning,
        0x8A15_0105 | 0x8007_0070 => DiskFull,
        0x8A15_010A => RebootFirst,
        0x8A15_0061 | 0x8A15_010D | 0x8A15_002B | 0x8A15_004F => AlreadyInstalled,
        0x8A15_010E | 0x8007_3D06 => NewerInstalled,
        0x8A15_003A | 0x8A15_010F | 0x8A15_001B | 0x8A15_001C => BlockedByPolicy,
        0x8A15_0104 | 0x8A15_0110 | 0x8A15_006B => MissingDependency,
        0x8A15_0014 | 0x8A15_0017 | 0x8A15_0035 => NotFound,
        0x8A15_002F | 0x8A15_0056 | 0x8A15_007D | 0x8A15_008E | 0x8A15_0114 | 0x8007_3CFA => NotSupported,
        0x8A15_0006 | 0x8A15_0030 | 0x8A15_0049 | 0x8A15_0052 | 0x8A15_0057 | 0x8A15_0108 | 0x8A15_0115 => InstallerFailed,
        0x8A15_0008 | 0x8A15_0044 | 0x8A15_0045 | 0x8A15_004B | 0x8A15_0086 | 0x8A15_0107 => NoNetwork,
        // WinINet and WinHTTP (12000-12175), and "server not found" from the BITS and MSIX downloaders.
        0x8007_2EE0..=0x8007_2F8F | 0x80D0_2002..=0x80D0_2005 => NoNetwork,
        0x8004_0154 | 0x8007_3D54 | 0x8008_0005 | 0x8007_3CF1 => WingetMissing,
        _ => Unknown,
    }
}

/// Exit codes of msiexec, which most other installers follow.
fn classify_exit(code: u32) -> ErrorCode {
    use ErrorCode::*;
    match code {
        5 | 740 | 1730 | 1925 => NeedsAdmin,
        112 => DiskFull,
        1618 => OtherInstallRunning,
        1625 | 1643 => BlockedByPolicy,
        1633 => NoInstaller,
        1638 => AlreadyInstalled,
        _ => InstallerFailed,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn failed(outcome: Outcome) -> AppError {
        match outcome {
            Outcome::Failed(error) => error,
            other => panic!("{other:?}"),
        }
    }

    #[test]
    fn a_failed_installer_is_never_a_success() {
        let error = failed(Outcome::of(false, 0x8A15_0006_u32 as i32, 1603, false));
        assert_eq!(
            error,
            AppError {
                code: ErrorCode::InstallerFailed,
                detail: Some("exit code 1603".into())
            }
        );
        assert_eq!(failed(Outcome::of(false, 0, 0, false)).code, ErrorCode::Unknown);
    }

    #[test]
    fn a_refused_administrator_prompt_counts_as_cancelled() {
        assert_eq!(Outcome::of(false, 0x8007_04C7_u32 as i32, 0, false), Outcome::Cancelled);
        assert_eq!(Outcome::of(false, 0x8A15_0006_u32 as i32, 1602, false), Outcome::Cancelled);
    }

    #[test]
    fn a_needed_restart_is_a_success_that_says_so() {
        assert_eq!(Outcome::of(false, 0x8A15_0006_u32 as i32, 3010, false), Outcome::Done { reboot: true });
        assert_eq!(Outcome::of(true, 0, 0, true), Outcome::Done { reboot: true });
    }

    #[test]
    fn a_clear_winget_error_beats_the_exit_code() {
        assert_eq!(
            failed(Outcome::of(false, 0x8A15_0102_u32 as i32, 1618, false)).code,
            ErrorCode::OtherInstallRunning
        );
        assert_eq!(
            failed(Outcome::of(false, 0x8A15_0011_u32 as i32, 0, false)).detail.as_deref(),
            Some("0x8A150011")
        );
    }

    #[test]
    fn being_offline_is_recognised() {
        for code in [0x8007_2EE7_u32, 0x8007_2EFD, 0x8A15_0107] {
            assert_eq!(classify(code), ErrorCode::NoNetwork);
        }
    }
}
