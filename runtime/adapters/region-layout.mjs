// @fal-ai/client EditLoRAInput → EditBoundingBox → Box, single input image.
// Shared by the preview and the runner. Never forward arbitrary editor state.
function area(box, width, height) {
  const { x_min, y_min, x_max, y_max } = box ?? {}
  const values = [x_min, y_min, x_max, y_max]
  if (!values.every((n) => Number.isFinite(n) && n >= 0 && n <= 1))
    throw Error('Keep every region inside the picture.')
  if ((x_max - x_min) * width < 1 - 1e-7 || (y_max - y_min) * height < 1 - 1e-7)
    throw Error('Make each region at least one pixel wide and tall.')
  return { x_min, y_min, x_max, y_max }
}

export function validateBoxes(boxes, width, height) {
  if (boxes === undefined) return undefined
  if (!Array.isArray(boxes)) throw Error('Check the regions and try again.')
  if (!boxes.length) return []
  if (![width, height].every((n) => Number.isSafeInteger(n) && n > 0))
    throw Error('Choose a reference picture and wait for it to load first.')
  const labels = new Set()
  return boxes.map((entry, i) => {
    const description = typeof entry?.description === 'string' ? entry.description.trim() : ''
    if (!description) throw Error('Describe the object in region ' + (i + 1) + '.')
    const label = entry.label ?? 'obj_' + (i + 1)
    if (typeof label !== 'string' || !/^[\p{L}\p{N}_-]+$/u.test(label))
      throw Error('Use a short region name with letters, numbers, dashes or underscores.')
    if (labels.has(label)) throw Error('Give each region a different name.')
    labels.add(label)
    const { source_box, source_image_index, target_box, box } = entry
    if (box != null) {
      if (source_box != null || source_image_index != null || target_box != null)
        throw Error('A new object needs only its destination.')
      return { description, label, box: area(box, width, height) }
    }
    if (source_box == null) {
      if (source_image_index != null || target_box == null)
        throw Error('Mark the object or its destination in the picture.')
      return { description, label, target_box: area(target_box, width, height) }
    }
    if (source_image_index !== 0) throw Error('Mark the object on the first reference picture.')
    const result = { description, label, source_image_index: 0, source_box: area(source_box, width, height) }
    if (target_box != null) result.target_box = area(target_box, width, height)
    return result
  })
}

export function regionBoxes(items, width, height) {
  return validateBoxes(items.map(({ action, label, description, from, to }) => {
    const fields = { label: label.trim(), description }
    if (action === 'add') return { ...fields, box: to }
    const source = { ...fields, source_image_index: 0, source_box: from }
    if (action === 'remove') return source
    if (action === 'keep') return { ...source, target_box: from }
    if (action === 'move' && to) return { ...source, target_box: to }
    throw Error('Choose where the object should go.')
  }), width, height)
}
