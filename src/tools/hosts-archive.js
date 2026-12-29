import { zipSync, strToU8 } from 'fflate'

export const apps = [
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
  files['INSTALL.txt'] = strToU8([entry.setup, entry.take, entry.put].join('\n\n'))
  return new Blob([zipSync({ ['openkrea_' + entry.id.replaceAll('-', '_')]: files })], {
    type: 'application/zip',
  })
}
