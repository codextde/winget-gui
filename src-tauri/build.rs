fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        return;
    }
    winget_bindings();
    tauri_build::build();
}

/// Rust bindings for winget's COM API, from the interface description Microsoft publishes (vendor/README.md).
fn winget_bindings() {
    const WINMD: &str = "vendor/Microsoft.Management.Deployment.winmd";
    println!("cargo::rerun-if-changed={WINMD}");
    let out = format!("{}/winget.rs", std::env::var("OUT_DIR").expect("OUT_DIR is set by cargo"));
    let args = [
        "--in",
        WINMD,
        "default",
        "--out",
        &out,
        "--reference",
        "windows,skip-root,Windows",
        "--flat",
        "--no-allow",
        "--filter",
        "Microsoft.Management.Deployment",
    ];
    windows_bindgen::bindgen(args).unwrap();
}
