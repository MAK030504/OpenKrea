import { paidNames } from './graph-media.js'
import { looks } from '../art.js'
import { photos } from '../photos.js'
import { hostedImages, hostedLabel } from './hosted-images.js'
import { modules, isGenerator, isOutput } from './pipeline.js'

const gallery = photos.map((_, i) => String(i))
const ranges = { blend: 100, tone: 200, blur: 40, saturation: 200 }
export function appFields(entries) {
  const fields = []
  for (const node of entries) {
    const { type, id } = node
    function field(key, label, kind, options = {}) {
      fields.push({
        id,
        type,
        key,
        label,
        kind,
        initial: String(node[key] ?? ''),
        description: '',
        visible: true,
        required: true,
        ...options,
      })
    }
    const title = modules[type].label + ' #' + id
    if (isOutput(node)) field('output', type === 'output' ? 'Output #' + id : title, 'output')
    if (modules[type].choices) field('value', title, 'select', { choices: modules[type].choices })
    if (type === 'trim') {
      field('from', 'Start % #' + id, 'number', { min: 0, max: 99 })
      field('to', 'End % #' + id, 'number', { min: 1, max: 100 })
    }
    if (type === 'input') field('source', title, 'image', { choices: ['', ...gallery] })
    if (type === 'text' || isGenerator(node))
      field('value', title, 'text', { max: type === 'text' ? 180 : 1200 })
    if (modules[type].hosted)
      field('provider', 'Paid model #' + id, 'select', { choices: Object.keys(hostedImages) })
    if (modules[type].local || type === 'wan')
      field('seed', 'Seed #' + id, 'number', { min: 0, max: 2147483647 })
    if (type === 'redraw') field('strength', 'Redraw #' + id, 'range', { min: 5, max: 100 })
    if (type === 'caption')
      field('value', 'Position #' + id, 'select', { choices: ['Top', 'Center', 'Bottom'] })
    if (type === 'print') {
      field('value', 'Look #' + id, 'select', { choices: Object.keys(looks) })
      field('mix', 'Filter strength #' + id, 'range', {
        min: 0,
        max: 100,
        initial: String(node.mix ?? 82),
      })
    }
    if (Object.hasOwn(ranges, type)) field('value', title, 'range', { min: 0, max: ranges[type] })
  }
  return fields.sort((a, b) => Number(a.kind === 'output') - Number(b.kind === 'output'))
}
const identity = (f) => [f.id, f.type, f.key].join('/')
export function validateField(field, value) {
  if (
    typeof value !== 'string' ||
    (field.choices && !field.choices.includes(value)) ||
    (field.kind === 'text' && (!value.trim() || value.length > field.max)) ||
    (['number', 'range'].includes(field.kind) &&
      (!value.trim() || !Number.isInteger(+value) || +value < field.min || +value > field.max))
  )
    throw Error('Check the value for ' + field.label + '.')
  return ['number', 'range'].includes(field.kind) ? +value : value.trim()
}

// Match only known graph properties. Discard URLs, HTML, files and extra keys.
// A visible input can use any valid option. A hidden or optional image needs a
// bundled default so private source pixels never enter a published form.
export function formSchema(entries, form, { ids, strict = false } = {}) {
  const base = appFields(entries)
  if (form === undefined) return base
  const invalid = () => {
    throw Error('Check the app form and its connected nodes.')
  }
  if (!Array.isArray(form) || form.length > 128) invalid()
  const available = new Map(base.map((f) => [identity(f), f]))
  const fields = []
  for (const value of form) {
    if (
      !value ||
      !Number.isSafeInteger(value.id) ||
      typeof value.key !== 'string' ||
      typeof value.type !== 'string'
    )
      invalid()
    const key = identity({ ...value, id: ids ? ids.get(value.id) : value.id })
    const spec = available.get(key)
    if (!spec) {
      if (strict) invalid()
      continue
    }
    available.delete(key)
    if (
      typeof value.visible !== 'boolean' ||
      typeof value.label !== 'string' ||
      !value.label.trim() ||
      value.label.length > 64 ||
      typeof value.description !== 'string' ||
      value.description.length > 220
    )
      invalid()
    const field = {
      ...spec,
      visible: value.visible,
      label: value.label.trim(),
      description: value.description.trim(),
    }
    if (spec.kind !== 'output') {
      if (typeof value.required !== 'boolean') invalid()
      field.required = value.required
      if (field.kind === 'image' && !value.initial && (!field.required || !field.visible))
        throw Error('Choose a sample picture for ' + field.label + ' or make the upload required.')
      field.initial = String(validateField(field, value.initial))
    }
    fields.push(field)
  }
  if (strict && available.size) invalid()
  fields.push(...available.values())
  if (!fields.some((f) => f.kind === 'output' && f.visible))
    throw Error('Show at least one output.')
  return fields.sort((a, b) => Number(a.kind === 'output') - Number(b.kind === 'output'))
}

export function portableForm(entries, form, options) {
  if (form === undefined) return
  return formSchema(entries, form, options).map(
    ({ id, type, key, label, description, visible, initial, required, kind }) => ({
      id,
      type,
      key,
      label,
      description,
      visible,
      ...(kind === 'output' ? {} : { initial, required }),
    }),
  )
}

export function formControl(field, label) {
  const control = document.createElement(
    field.choices ? 'select' : field.kind === 'text' ? 'textarea' : 'input',
  )
  control.setAttribute('aria-label', label)
  if (field.choices) {
    for (const choice of field.choices) {
      const text =
        field.kind === 'image'
          ? choice === ''
            ? 'User upload'
            : 'Example ' + (+choice + 1)
          : field.key === 'provider'
            ? hostedLabel(choice)
            : modules[field.type].paid ? paidNames[choice] : choice
      control.add(new Option(text, choice))
    }
  } else if (field.kind === 'text') {
    control.maxLength = field.max
    control.rows = 3
  } else {
    control.type = field.kind
    control.min = field.min
    control.max = field.max
    control.step = 1
  }
  control.value = field.initial
  if (field.kind !== 'range' && field.kind !== 'image') return control
  const wrapper = document.createElement('div')
  wrapper.className = 'appAdjust'
  const view = document.createElement(field.kind === 'image' ? 'img' : 'span')
  view.setAttribute('aria-hidden', 'true')
  wrapper.append(control, view)
  const update = () => {
    if (field.kind === 'image') {
      view.hidden = control.value === ''
      if (!view.hidden) view.src = photos[+control.value]
    } else view.textContent = control.value
  }
  control.oninput = update
  update()
  return wrapper
}
