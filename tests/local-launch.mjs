// Exercise the packaged launcher on private ephemeral ports, leaving the user's session alone.
import { launch as startStudio } from '../runtime/launch.mjs'

export async function launch() {
  process.env.STUDIO_NO_OPEN = '1'
  return startStudio({ localPort: 0 })
}
