//! Icons of installed apps, from the same places Windows' own app list takes them.

use std::io::Cursor;

use base64::Engine;
use base64::prelude::BASE64_STANDARD;
use windows::Foundation::Size;
use windows::Management::Deployment::PackageManager;
use windows::Storage::Streams::DataReader;
use windows::Win32::Graphics::Gdi::{
    BI_RGB, BITMAP, BITMAPINFO, BITMAPINFOHEADER, CreateCompatibleDC, DIB_RGB_COLORS, DeleteDC, DeleteObject, GetDIBits, GetObjectW,
};
use windows::Win32::System::Registry::{
    HKEY, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, REG_ROUTINE_FLAGS, RRF_RT_REG_EXPAND_SZ, RRF_RT_REG_SZ, RRF_SUBKEY_WOW6432KEY, RRF_SUBKEY_WOW6464KEY,
    RegGetValueW,
};
use windows::Win32::UI::Shell::SHDefExtractIconW;
use windows::Win32::UI::WindowsAndMessaging::{DestroyIcon, GetIconInfo, HICON, ICONINFO};
use windows::core::{HSTRING, PCWSTR, PWSTR};

const SIZE: u32 = 64;
const TILE: [u8; 3] = [0x0F, 0x6C, 0xBD];

/// Where the icon of an app can be found; reading it waits until somebody wants to see it.
#[derive(Clone, Debug)]
pub enum IconSource {
    Msix(String),
    Uninstall(Vec<String>),
}

impl IconSource {
    pub fn new(families: Vec<String>, product_codes: Vec<String>) -> Self {
        families.into_iter().next().map_or(Self::Uninstall(product_codes), Self::Msix)
    }

    pub fn load(&self) -> Option<String> {
        let png = match self {
            Self::Msix(family) => {
                let logo = msix(family)?;
                on_a_tile(&logo).unwrap_or(logo)
            }
            Self::Uninstall(codes) => codes.iter().find_map(|code| from_location(&location(code)?))?,
        };
        Some(format!("data:image/png;base64,{}", BASE64_STANDARD.encode(png)))
    }
}

fn msix(family: &str) -> Option<Vec<u8>> {
    let packages = PackageManager::new()
        .ok()?
        .FindPackagesByUserSecurityIdPackageFamilyName(&HSTRING::new(), &HSTRING::from(family))
        .ok()?;
    let package = packages.into_iter().next()?;
    let logo = package
        .GetLogoAsRandomAccessStreamReference(Size {
            Width: SIZE as f32,
            Height: SIZE as f32,
        })
        .ok()?;
    let stream = logo.OpenReadAsync().ok()?.join().ok()?;
    let size = u32::try_from(stream.Size().ok()?).ok().filter(|size| *size < 1 << 20)?;
    let reader = DataReader::CreateDataReader(&stream).ok()?;
    reader.LoadAsync(size).ok()?.join().ok()?;
    let mut bytes = vec![0; size as usize];
    reader.ReadBytes(&mut bytes).ok()?;
    bytes.starts_with(b"\x89PNG").then_some(bytes)
}

/// Some logos are plain white because Windows itself puts them on a colour. `None` for all others.
fn on_a_tile(logo: &[u8]) -> Option<Vec<u8>> {
    let mut decoder = png::Decoder::new(Cursor::new(logo));
    decoder.set_transformations(png::Transformations::ALPHA | png::Transformations::STRIP_16);
    let mut reader = decoder.read_info().ok()?;
    let mut data = vec![0; reader.output_buffer_size().filter(|size| *size < 1 << 24)?];
    let info = reader.next_frame(&mut data).ok()?;
    data.truncate(info.buffer_size());
    let mut pixels: Vec<[u8; 4]> = match info.color_type {
        png::ColorType::Rgba => data.as_chunks().0.to_vec(),
        png::ColorType::GrayscaleAlpha => data.as_chunks().0.iter().map(|&[gray, alpha]| [gray, gray, gray, alpha]).collect(),
        _ => return None,
    };
    let white = |&[red, green, blue, alpha]: &[u8; 4]| alpha < 32 || red.min(green).min(blue) > 230;
    if !pixels.iter().all(white) || pixels.iter().all(|pixel| pixel[3] < 32) {
        return None;
    }
    for pixel in &mut pixels {
        let alpha = u32::from(pixel[3]);
        for (channel, tile) in pixel.iter_mut().zip(TILE) {
            *channel = ((u32::from(*channel) * alpha + u32::from(tile) * (255 - alpha)) / 255) as u8;
        }
        pixel[3] = 255;
    }
    encode(info.width, info.height, pixels.as_flattened())
}

/// "C:\Program Files\App\app.exe,0" from the app's entry in the registry.
fn location(code: &str) -> Option<String> {
    let entry = format!(r"Software\Microsoft\Windows\CurrentVersion\Uninstall\{code}");
    let installer = packed(code).map(|packed| format!(r"Software\Classes\Installer\Products\{packed}"));
    [
        (HKEY_CURRENT_USER, REG_ROUTINE_FLAGS(0)),
        (HKEY_LOCAL_MACHINE, RRF_SUBKEY_WOW6464KEY),
        (HKEY_LOCAL_MACHINE, RRF_SUBKEY_WOW6432KEY),
    ]
    .into_iter()
    .find_map(|(root, view)| read(root, &entry, "DisplayIcon", view).or_else(|| read(root, installer.as_deref()?, "ProductIcon", view)))
}

fn read(root: HKEY, key: &str, value: &str, view: REG_ROUTINE_FLAGS) -> Option<String> {
    let mut buffer = [0_u16; 1024];
    let mut bytes = size_of_val(&buffer) as u32;
    let (key, value) = (HSTRING::from(key), HSTRING::from(value));
    let flags = RRF_RT_REG_SZ | RRF_RT_REG_EXPAND_SZ | view;
    unsafe { RegGetValueW(root, &key, &value, flags, None, Some(buffer.as_mut_ptr().cast()), Some(&mut bytes)) }
        .ok()
        .ok()?;
    let text = unsafe { PWSTR(buffer.as_mut_ptr()).to_string() }.ok()?;
    Some(text).filter(|text| !text.trim().is_empty())
}

fn from_location(location: &str) -> Option<Vec<u8>> {
    let (path, index) = split(location);
    if !on_a_drive(path) {
        return None;
    }
    let mut icon = HICON::default();
    let path = HSTRING::from(path);
    unsafe { SHDefExtractIconW(PCWSTR(path.as_ptr()), index, 0, Some(&mut icon), None, SIZE) }
        .ok()
        .ok()?;
    if icon.is_invalid() {
        return None;
    }
    let png = unsafe { pixels(icon) }.and_then(|(width, height, rgba)| encode(width, height, &rgba));
    unsafe { _ = DestroyIcon(icon) };
    png
}

/// A path to a server would sign the user in to whatever machine it names, and a dead one would hold up all other icons.
fn on_a_drive(path: &str) -> bool {
    matches!(path.as_bytes(), [drive, b':', b'\\' | b'/', ..] if drive.is_ascii_alphabetic())
}

fn split(location: &str) -> (&str, i32) {
    let location = location.trim();
    let (path, index) = match location.rsplit_once(',') {
        Some((path, index)) => match index.trim().parse() {
            Ok(index) => (path, index),
            Err(_) => (location, 0),
        },
        None => (location, 0),
    };
    (path.trim().trim_matches('"'), index)
}

unsafe fn pixels(icon: HICON) -> Option<(u32, u32, Vec<u8>)> {
    unsafe {
        let mut info = ICONINFO::default();
        GetIconInfo(icon, &mut info).ok()?;
        let mut bitmap = BITMAP::default();
        let read = GetObjectW(info.hbmColor.into(), size_of::<BITMAP>() as i32, Some((&raw mut bitmap).cast()));
        let (width, height) = (bitmap.bmWidth, bitmap.bmHeight);
        let mut data = vec![0_u8; (width * height * 4) as usize];
        let mut header = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: width,
                biHeight: -height,
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };
        let screen = CreateCompatibleDC(None);
        let lines = if read == 0 {
            0
        } else {
            GetDIBits(
                screen,
                info.hbmColor,
                0,
                height as u32,
                Some(data.as_mut_ptr().cast()),
                &mut header,
                DIB_RGB_COLORS,
            )
        };
        _ = DeleteDC(screen);
        _ = DeleteObject(info.hbmColor.into());
        _ = DeleteObject(info.hbmMask.into());
        if lines == 0 {
            return None;
        }
        // Icons from before Windows XP have no transparency; without this they would be invisible.
        let opaque = data.as_chunks::<4>().0.iter().all(|pixel| pixel[3] == 0);
        for pixel in data.as_chunks_mut::<4>().0 {
            pixel.swap(0, 2);
            if opaque {
                pixel[3] = 255;
            }
        }
        Some((width as u32, height as u32, data))
    }
}

fn encode(width: u32, height: u32, rgba: &[u8]) -> Option<Vec<u8>> {
    let mut png = Vec::new();
    let mut encoder = png::Encoder::new(&mut png, width, height);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    encoder.write_header().ok()?.write_image_data(rgba).ok()?;
    Some(png)
}

/// Windows Installer files its products under the GUID with every part turned around.
fn packed(code: &str) -> Option<String> {
    let digits: Vec<char> = code.strip_prefix('{')?.strip_suffix('}')?.chars().filter(|c| *c != '-').collect();
    if digits.len() != 32 {
        return None;
    }
    let mut packed = String::with_capacity(32);
    let mut start = 0;
    for length in [8, 4, 4, 2, 2, 2, 2, 2, 2, 2, 2] {
        packed.extend(digits[start..start + length].iter().rev());
        start += length;
    }
    Some(packed.to_uppercase())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_every_way_to_write_an_icon_location() {
        assert_eq!(split(r#""C:\A, B\app.exe",3"#), (r"C:\A, B\app.exe", 3));
        assert_eq!(split(r"C:\app.exe,-101"), (r"C:\app.exe", -101));
        assert_eq!(split(r"C:\A, B\app.ico"), (r"C:\A, B\app.ico", 0));
    }

    #[test]
    fn never_asks_a_server_for_an_icon() {
        assert!(on_a_drive(r"C:\Program Files\App\app.exe"));
        for path in [r"\\server\share\a.ico", "//server/share/a.ico", r"\\?\UNC\server\a.ico", "app.exe", ""] {
            assert!(!on_a_drive(path), "{path}");
        }
    }

    #[test]
    fn only_white_logos_get_a_tile() {
        let logo = |colour: [u8; 4]| encode(2, 1, &[colour, [0, 0, 0, 0]].concat()).unwrap();
        let tiled = on_a_tile(&logo([255, 255, 255, 255])).unwrap();
        assert_eq!(tiled, encode(2, 1, &[255, 255, 255, 255, TILE[0], TILE[1], TILE[2], 255]).unwrap());
        assert!(on_a_tile(&logo([200, 30, 30, 255])).is_none());
        assert!(on_a_tile(&tiled).is_none());
        assert!(on_a_tile(&logo([0, 0, 0, 0])).is_none());
        assert!(on_a_tile(b"no picture").is_none());
    }

    #[test]
    fn packs_a_product_code() {
        assert_eq!(
            packed("{69BD95E0-351F-4942-806E-F37AAA3EA984}").as_deref(),
            Some("0E59DB96F1532494 08E63FA7AAE39A48".replace(' ', "").as_str())
        );
        assert_eq!(packed("Google Chrome"), None);
    }
}
