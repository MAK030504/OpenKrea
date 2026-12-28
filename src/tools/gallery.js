import { photos } from '../photos.js'
export const examples = [
  'Alpine valley',
  'Mountain lake',
  'Shopping in winter',
  'Times Square',
  'Canyon road',
  'Portrait in magenta',
  'Dusk reflections',
  'Starry mountains',
  'Blank paper',
  'Neon workspace',
  'Street fashion',
  'Conference hall',
  'Blue portrait',
  'City fashion',
  'Red sneaker',
  'Machu Picchu',
].map((title, i) => ({ title, id: 'sample-' + i, src: photos[i] }))
