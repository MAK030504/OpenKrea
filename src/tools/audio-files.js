// Keep the binary separate from the library index, the same way Files stores uploads.
export async function saveRecording({ allFiles, storeFiles }, blob, title) {
  const id = crypto.randomUUID()
  const item = {
    id,
    created: Date.now(),
    title,
    size: blob.size,
    mime: blob.type,
    kind: 'attachment',
    blobKey: 'attachment-' + id,
  }
  await storeFiles([item, ...allFiles()], [[item.blobKey, blob]])
}
