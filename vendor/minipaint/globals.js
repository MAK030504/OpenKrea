// Upstream uses webpack's ProvidePlugin for the jQuery controls.
import jquery from 'jquery'
import '@fontsource-variable/inter/index.css'
import './studio.css'

window.$ = window.jQuery = jquery
