// Run from any directory. Tauri records the Cargo command in generated
// Gradle and Xcode projects, so use the same CLI for init and build.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const [platform, ...options] = process.argv.slice(2)
const version = '2.13.1'

if (!['desktop', 'android', 'ios'].includes(platform)) {
  console.error('Choose desktop, android or ios. Example command\nnode src-tauri/package.mjs desktop')
  process.exit(1)
}
if (platform === 'ios' && process.platform !== 'darwin') {
  console.error('Build the iOS app on a Mac with Xcode.')
  process.exit(1)
}

const cli = spawnSync('cargo', ['tauri', '--version'], { cwd: root, encoding: 'utf8' })
if (cli.status !== 0 || cli.stdout.trim().split(/\s+/).at(-1) !== version) {
  console.error('Install the pinned Tauri CLI with Rust 1.94 or newer.\ncargo install tauri-cli --version ' + version + ' --locked')
  process.exit(1)
}
function tauri(...args) {
  const result = spawnSync('cargo', ['tauri', ...args], { cwd: root, stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}

const mobile = platform !== 'desktop'
if (mobile) {
  const project = platform === 'ios' ? 'apple/project.yml' : 'android/gradlew'
  if (!existsSync(new URL('./gen/' + project, import.meta.url))) tauri(platform, 'init', '--ci')
}
// Running icon after init writes the generated asset catalogs directly.
tauri('icon', 'docs/brand/mark.svg', '--ios-color', '#0a0a0c')
tauri(...(mobile ? [platform] : []), 'build', '--ci', ...options)
