import { renderToString } from 'vue/server-renderer'
import { createSite } from './router'

export async function render(data) {
  return renderToString(await createSite(data))
}
