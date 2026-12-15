import './style.css'
import { createSite } from './router'

const data = JSON.parse(document.getElementById('portfolio').textContent)
createSite(data).then((app) => app.mount('#app'))
