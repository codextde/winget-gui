`Microsoft.Management.Deployment.winmd` describes winget's COM API. It is taken unchanged from the NuGet package
[Microsoft.WindowsPackageManager.ComInterop](https://www.nuget.org/packages/Microsoft.WindowsPackageManager.ComInterop)
1.29.380 (MIT, © Microsoft Corporation, [winget-cli](https://github.com/microsoft/winget-cli)).

It is needed twice: `build.rs` generates the Rust bindings from it, and it is installed next to `winget-gui.exe`, because
Windows looks there for the description of the interfaces when an app without a package identity calls winget.
