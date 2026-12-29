# OpenKrea native packages

The package uses the MIT option for the following dependencies. Each license is
included beside this file. Cargo resolves the exact direct versions in Cargo.toml.

| Package | Source revision | License file |
| --- | --- | --- |
| tauri 2.13.1, tauri-build 2.8.1, tauri-cli 2.13.1 | [tauri-apps/tauri](https://github.com/tauri-apps/tauri/tree/e8a798648533627cda58889c09ec970a47e56dc8) | tauri-MIT.txt |
| tauri-plugin-dialog 2.9.0, tauri-plugin-fs 2.8.0 | [tauri-apps/plugins-workspace](https://github.com/tauri-apps/plugins-workspace/tree/f1718bfee399f8ec865f2dad418346c6a0804b05) | tauri-plugins-MIT.txt |
| tauri-plugin-opener 2.7.3 | [tauri-apps/plugins-workspace](https://github.com/tauri-apps/plugins-workspace/tree/8c588be430d803019702f401e80b7cd5f1949aea) | tauri-plugins-MIT.txt |
| oauth2 5.0.0 | [ramosbugs/oauth2-rs](https://github.com/ramosbugs/oauth2-rs/tree/f3424b4b2190c83c6d031fdc71eed2351d49e0df) | oauth2-MIT.txt |
| serde 1.0.229 | [serde-rs/serde](https://github.com/serde-rs/serde/tree/7fc3b4c30c94f73a96ebd1553f2b090d928fc3a8) | serde-MIT.txt |
| serde_json 1.0.157 | [serde-rs/json](https://github.com/serde-rs/json/tree/fb0e0849a5f39efdf2847519d762fd130ec9f290) | serde-json-MIT.txt |
| tokio 1.53.3 | [tokio-rs/tokio](https://github.com/tokio-rs/tokio/tree/a85c3f5baa298a6b554fd3700daf0342289881af) | tokio-MIT.txt |
| base64 0.22.1 | [marshallpierce/rust-base64](https://github.com/marshallpierce/rust-base64/tree/e14400697453bcc85997119b874bc03d9601d0af) | base64-MIT.txt |
| tempfile 3.23.0 | [Stebalien/tempfile](https://github.com/Stebalien/tempfile/tree/fe9f4a305b785abd1f4f912c8304bcc90024f695) | tempfile-MIT.txt |

The native shell uses the [Tauri app template](https://github.com/tauri-apps/tauri/tree/e8a798648533627cda58889c09ec970a47e56dc8/crates/tauri-cli/templates/app/src-tauri).
The desktop entry point and build script are unchanged. OpenKrea replaces the
sample logging setup, configuration and icons with its app entry point, file
pickers, browser approval flow and local studio assets. The CLI generates the
Gradle and Xcode projects on the build machine. No upstream examples, sample
media or default branding ship in the studio.
