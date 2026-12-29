import { zipSync, strToU8 } from 'fflate'

const panel = {
  main: 'manifest.json',
  shared: ['adobe'],
  kind: 'Panel',
}
const panelSetup = host => 'Unzip the plug-in. Open ' + host + ' and the UXP Developer Tool. Choose Add Plugin, select manifest.json, then Load. Open OpenKrea from Plugins.'
const script = { main: 'OpenKrea.jsx', kind: 'Script' }

export const apps = [
  {
    id: 'chatgpt',
    label: 'ChatGPT',
    kind: 'File panel',
    main: 'server.mjs',
    setup: 'A workspace with developer mode and a reachable HTTPS address is required. Unzip the package and follow INSTALL.txt to connect the panel.',
    advanced: 'In the unzipped folder use Node 22 or later. Run npm install --ignore-scripts and npm start. Connect a secure MCP tunnel or HTTPS proxy to 127.0.0.1:8119/mcp. In the ChatGPT workspace enable developer mode, create a plugin, enter the HTTPS server URL ending in /mcp and choose no authentication. The server only provides a panel. No studio credentials are needed.',
    take: 'In ChatGPT choose your plugin and ask to open the OpenKrea panel. Choose an image from the library, then open and save it. You can also save an image from the chat directly.',
    put: 'In the panel choose your edited PNG, then Share edited PNG with this chat. You can ask about the image in your next message.',
  },
  {
    ...panel,
    id: 'photoshop',
    label: 'Photoshop',
    setup: panelSetup('Photoshop 24 or later'),
    take: 'Select layers. Choose Export PNG and save a new file. Only the chosen layers are exported, at the size of your document.',
    put: 'Activate the original document and choose Bring back a PNG. The edited image appears on a new layer.',
  },
  {
    ...script,
    id: 'illustrator',
    label: 'Illustrator',
    setup: 'Unzip the plug-in. In Illustrator choose File → Scripts → Other Script, then OpenKrea.jsx.',
    take: 'Select objects and run the script. Choose Export selected objects and save a new PNG. This uses the clipboard.',
    put: 'Run the script again with your objects selected. Choose Place an edited copy. The PNG is embedded at the top left of the selection.',
  },
  {
    ...script,
    id: 'after-effects',
    label: 'After Effects',
    setup: 'Unzip the plug-in. In After Effects open a composition. Choose File → Scripts → Run Script File and open OpenKrea.jsx.',
    take: 'Move to the frame you want. Run the script, choose Export current frame and save a new PNG.',
    put: 'At the same time in the composition, run the script again and choose Add edited frame. The new layer lasts one frame. Keep the PNG in place.',
  },
  {
    ...panel,
    id: 'premiere',
    label: 'Premiere Pro',
    setup: panelSetup('Premiere Pro 26 or later'),
    take: 'Move the playhead to the frame you want. Choose Export PNG and select your folder.',
    put: 'Choose Bring back a PNG. The edit appears as a new still in the project bin. Keep the PNG in place.',
  },
  {
    id: 'resolve',
    label: 'DaVinci Resolve',
    kind: 'Frame panel',
    main: 'OpenKrea.py',
    setup: 'Unzip the plug-in. In Resolve Studio with Python 3 installed, open Help → Documentation → Developer → Scripting. Follow the README for your system’s Fusion/Scripts/Utility folder, copy OpenKrea.py there and restart Resolve.',
    take: 'Open a timeline and choose a frame. In Workspace → Scripts → OpenKrea, choose Export playhead frame and save a new PNG.',
    put: 'Choose Import edited still in the same panel. Your edit appears in the media pool. Keep the PNG in place.',
  },
  {
    id: 'rhino',
    label: 'Rhino',
    kind: 'Viewport',
    main: 'OpenKrea.py',
    setup: 'Unzip the plug-in. In Rhino 8 open ScriptEditor. Open OpenKrea.py as a Python 3 script.',
    take: 'Choose the viewport to capture. Run the script, choose Export active view and save a new PNG. Everything visible in that view is included.',
    put: 'Run the script again and choose Insert edited picture. Pick the lower left corner and width to embed it as a new picture.',
  },
  {
    id: 'touchdesigner',
    label: 'TouchDesigner',
    kind: 'Texture',
    main: 'OpenKrea.py',
    setup: 'Unzip the plug-in. Create a Text DAT next to your TOP. Load OpenKrea.py into the DAT as Python.',
    take: 'Right-click the DAT and choose Run Script. Choose Export a TOP, select the texture by name and save a new PNG.',
    put: 'Run the DAT again and choose Load edited PNG. A new Movie File In TOP links the image. Keep the PNG in place.',
  },
  {
    id: 'blender',
    label: 'Blender',
    kind: 'Image Editor',
    main: '__init__.py',
    setup: 'In Blender 4.2 or later open Preferences → Add-ons → Install from Disk. Choose the ZIP as it is and enable OpenKrea.',
    take: 'Choose a texture in the Image Editor. Press N for the sidebar. In OpenKrea choose Export selected image and save a new PNG.',
    put: 'Choose Load edited copy in the same panel. Select the downloaded PNG to pack a new image into your project.',
  },
]

export async function archive(entry, modules, license) {
  const files = { 'LICENSE.txt': strToU8(license) }
  for (const folder of [...(entry.shared || []), entry.id]) {
    const base = '../../hosts/' + folder + '/'
    for (const [path, read] of Object.entries(modules)) {
      if (!path.startsWith(base)) continue
      files[path.slice(base.length)] = strToU8(await read())
    }
  }
  if (!files[entry.main]) throw Error('Missing installer')
  files['INSTALL.txt'] = strToU8([entry.setup, entry.advanced, entry.take, entry.put].filter(Boolean).join('\n\n'))
  return new Blob([zipSync({ ['openkrea_' + entry.id.replaceAll('-', '_')]: files })], {
    type: 'application/zip',
  })
}
