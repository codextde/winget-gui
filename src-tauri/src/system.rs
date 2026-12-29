//! The user's language and accent colour.

use windows::UI::ViewManagement::{UIColorType, UISettings};
use windows::Win32::Globalization::{GetUserDefaultUILanguage, LCIDToLocaleName};

use crate::model::Accent;

pub fn locale() -> String {
    let mut name = [0_u16; 85];
    let length = unsafe { LCIDToLocaleName(u32::from(GetUserDefaultUILanguage()), Some(&mut name), 0) };
    match length {
        1.. => String::from_utf16_lossy(&name[..length as usize - 1]),
        _ => "en-US".into(),
    }
}

/// The shades Windows itself uses for buttons on light and dark windows.
pub fn accent() -> Option<Accent> {
    let settings = UISettings::new().ok()?;
    let shade = |shade| settings.GetColorValue(shade).ok().map(|c| format!("#{:02x}{:02x}{:02x}", c.R, c.G, c.B));
    Some(Accent {
        light: shade(UIColorType::AccentDark1)?,
        dark: shade(UIColorType::AccentLight2)?,
    })
}
