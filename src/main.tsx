import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

const root = createRoot(document.getElementById('root')!)

// App is imported dynamically so a missing Supabase config shows a message
// on screen instead of a blank page (useful when testing on the iPhone).
import('./App.tsx')
  .then(({ default: App }) => {
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
  })
  .catch((error: unknown) => {
    console.error(error)
    root.render(
      <main className="screen screen--center">
        <h1 className="screen__title">No se pudo iniciar la app</h1>
        <p className="screen__subtitle">
          Falta la configuración de Supabase. Revisa las variables de entorno.
        </p>
      </main>,
    )
  })
