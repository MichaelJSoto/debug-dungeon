/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: Vite build and server settings for the Debug Dungeon web app.
 * Decision: Both dev and preview servers send COOP and COEP so the page is cross-origin isolated, matching the deployed _headers file.
 */
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Cross-origin isolation headers, shared by the dev and preview servers.
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

export default defineConfig({
  plugins: [react()],
  server: { headers: isolationHeaders },
  preview: { headers: isolationHeaders },
})
