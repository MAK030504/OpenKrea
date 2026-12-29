# OpenKrea desktop and mobile

Open **Files → My devices → Choose picture** to open a local PNG, JPEG or WebP
up to 25 MB. Edit the copy and use the studio’s download action to pick where
to save it. Pictures and saved graphs live in the app’s own storage.

## Copy a team workflow

1. Use a secure team link from the [workspace host](../workspace/server.mjs).
   The host must serve the built studio and API together over HTTPS.
2. In the installed app, open **Files → My devices**, paste the link and
   choose **Get a code**.
3. Choose **Open in browser** or visit My devices in a signed-in team browser.
   Check the workspace, enter the code within five minutes and name the device.
   Only approve a code you requested.
4. Return to the app and choose **Open a copy**. Choose **Save graph** to keep
   your version on this device.

Access is read-only. The app keeps its token in memory for up to one hour.
Disconnect in the app or revoke access in the browser. Already downloaded
copies remain on the device. Model tools still need their own configured
runner or provider.

## Package locally

Install Rust 1.94 or newer and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)
for the target. Android requires its SDK, NDK and JDK. iOS requires macOS and
Xcode. Run the setup commands from the repository root.

```sh
npm ci
cargo install tauri-cli --version 2.13.1 --locked
```

Choose one command for the build machine. The script generates the native
icons and initializes each mobile project on first use. Tauri builds the
studio and embeds it with the license notices.

```sh
node src-tauri/package.mjs desktop --no-sign
node src-tauri/package.mjs android --debug --apk
node src-tauri/package.mjs ios --no-sign --archive-only
```

Desktop bundles go under `src-tauri/target/release/bundle`. Android outputs
go under `src-tauri/gen/android/app/build/outputs`. Xcode writes the archive
under `src-tauri/gen/apple`. An unsigned iOS archive requires signing before
device installation. The script forwards extra options to Tauri’s build
command. For release builds, configure platform signing and omit the local
debug or unsigned options.
