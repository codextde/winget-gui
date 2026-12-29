#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
#![cfg_attr(not(windows), allow(dead_code))]

mod classify;
mod error;
mod list;
mod model;
mod queue;
mod rank;

#[cfg(windows)]
mod app;
#[cfg(windows)]
mod icons;
#[cfg(all(windows, test))]
mod live_tests;
#[cfg(windows)]
mod setup;
#[cfg(windows)]
mod system;
#[cfg(windows)]
mod winget;

#[cfg(windows)]
fn main() {
    app::run();
}

#[cfg(not(windows))]
fn main() {
    eprintln!("Winget GUI needs Windows: winget is part of it.");
}
