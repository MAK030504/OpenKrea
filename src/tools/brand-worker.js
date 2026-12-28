import { extractBrand } from './brand-parse.js'
self.onmessage = ({ data }) => self.postMessage(extractBrand(data.html, data.base))
