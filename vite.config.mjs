import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// Quick share links (Cloudflare tunnel) arrive under *.trycloudflare.com; no other outside host is accepted.
const shareHosts = ['.trycloudflare.com'];
// The dev server's live reload needs a local websocket; the built app (web and iOS) must not
// allow connections to localhost, so the build drops those sources from the security policy.
const productionPolicy = {name:'avalen-production-csp',apply:'build',transformIndexHtml:(html)=>{const next=html.replace(/ ws:\/\/127\.0\.0\.1:\* ws:\/\/localhost:\*/,'');if(next===html)throw new Error('Content-Security-Policy dev sources not found in index.html');return next;}};
export default defineConfig({plugins:[react(),productionPolicy],server:{allowedHosts:shareHosts,proxy:{'/api':{target:'http://127.0.0.1:5180',changeOrigin:false}}},preview:{allowedHosts:shareHosts}});
