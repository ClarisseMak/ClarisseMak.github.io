import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import App from '../App.vue'
import Home from '../views/Home.vue'
import ProjectDetail from '../views/ProjectDetail.vue'
import Info from '../views/Info.vue'
import Missing from '../views/Missing.vue'

// Each document contains just its own project and the shared cover index.
export async function createSite(data) {
  const router = createRouter({
    // A full navigation loads a new document. Use the same canonical route
    // when hydrating /work/slug/, /work/slug/index.html and a custom 404.
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: Home },
      { path: '/index/', component: Home, props: { list: true } },
      { path: '/info/', component: Info },
      { path: '/work/:slug/', component: data.project ? ProjectDetail : Missing },
      { path: '/:pathMatch(.*)*', component: Missing },
    ],
  })
  const app = createSSRApp(App)
  app.provide('portfolio', data)
  app.use(router)
  await router.push(data.path)
  await router.isReady()
  return app
}
