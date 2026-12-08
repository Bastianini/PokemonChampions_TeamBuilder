import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // base relativa: funciona en local y en GitHub Pages (/PokemonChampions_TeamBuilder/)
  base: './',
  plugins: [react()],
  // Los datos de Champions (~500 KB) van en el bundle a propósito
  build: { chunkSizeWarningLimit: 1200 },
})
