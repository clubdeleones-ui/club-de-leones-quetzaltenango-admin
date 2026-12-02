# Contexto y Reglas de Trabajo: Club de Leones Quetzaltenango Admin

Este archivo contiene el contexto específico del proyecto y las instrucciones para el agente. Se carga automáticamente al abrir este espacio de trabajo.

## Contexto del Proyecto
- **Nombre:** Club de Leones Quetzaltenango Admin (Dashboard Administrativo)
- **Repositorio de GitHub:** [clubdeleones-ui/club-de-leones-quetzaltenango-admin](https://github.com/clubdeleones-ui/club-de-leones-quetzaltenango-admin)
- **Colaborador / Usuario de Push:** `pasaporteqr1` (configurado mediante Token de Acceso Personal en la URL remota de git).
- **Stack:** React 19 + TypeScript + Vite 6 + Tailwind CSS 4 + Firebase (Auth, Firestore, Storage) + react-router-dom 7.
- **Comandos:** `npm run dev` (servidor en puerto 3000), `npm run build` (compila a `dist/`), `npm run preview`.

## Despliegue a Producción

### Alojamiento
- **Alojamiento de Producción:** GitHub Pages (despliegue automático en cada push a la rama `main`).
- **Workflow:** `.github/workflows/deploy.yml` — instala deps, `npm run build` y publica el contenido de `dist/` (artifact `~/dist`) en GitHub Pages.
- **Dominio Personalizado:** `https://clubdeleonesquetzaltenango.org/` (fijado por `public/CNAME` + DNS en Hostinger). Mantener `public/CNAME` intacto al compilar o cambiar config.
- **Despliegue Continuo:** Todo cambio implementado y validado se envía a producción con `git push origin main`. El CNAME no debe agregarse jamás al `dist/` manualmente; lo copia Vite desde `public/`.

### Firebase
- **Proyecto:** `club-leones-quetzaltenango` (ver `.firebaserc`).
- **Config de empaquetado:** `firebase.json` — hosting sobre `dist/`, redirects 301 a `https://clubdeleonesquetzaltenango.org/:path*`, headers de caché (`index.html` no-cache, `/assets/**` immutable 1 año), rewrite SPA `**` → `/index.html`.
- **Rules:** `firestore.rules` y `storage.rules` (desplegar con `firebase login:use clubdeleonesquetzaltenango@gmail.com && firebase deploy --only firestore:rules --project club-leones-quetzaltenango --non-interactive` cuando cambien). Incluye reglas explícitas para `donaciones` y `tesoreria_cuentas_movimientos`.
- **Cuenta de Firebase CLI:** `clubdeleonesquetzaltenango@gmail.com` (asegurarse de usar esta cuenta con `firebase login:use` antes de desplegar, ya que la máquina tiene otras cuentas locales).
- **Config del SDK:** `services/firebase.ts` con valores por defecto incrustados (projectId `club-leones-quetzaltenango`). Las variables `VITE_FIREBASE_*` del `.env` tienen prioridad si existen.
- **Roles/Auth:** Firebase Auth soporta Google OAuth. Dominios autorizados de producción: `clubdeleonesquetzaltenango.org` y `www.clubdeleonesquetzaltenango.org`.

### Pasarela de Pagos CyberSource / BAC Credomatic y Automatizaciones
- **Estado:** **Producción (LIVE)** por defecto (`isTestMode: false` en `services/cybersourceService.ts`, `merchantIdLive: 'bac_gt_clubdeleonesdeqtng'`, `hostLive: 'api.cybersource.com'`).
- **Protocolo:** **3D Secure 2.x completo** (`setup3DS` → DDC iframe oculto → `enrollAndPay3DS` → Step-Up Challenge OTP/SMS si `PENDING_AUTHENTICATION` → `validateAndPay3DS` → `/pts/v2/payments` con `capture: true` en LIVE).
- **Proxy Serverless (Google Apps Script):** `https://script.google.com/macros/s/AKfycbxHavZC9GLdknX0shmNBOyElfg75WPeJfqnHePpP1i9I2raAsMruyWj37SXdJppMOk/exec` (cuenta `clubdeleonesquetzaltenango@gmail.com`, código completo documentado en `docs/GOOGLE_APPS_SCRIPT_GMAIL.md`).
  - Las llaves secretas LIVE (`LIVE_KEY_ID`, `LIVE_SHARED_SECRET`) residen únicamente en `Código.gs` de Google Apps Script (nunca en el repositorio).
  - Cuando `api.cybersource.com` responde `201 AUTHORIZED`, `Código.gs` dispara automáticamente: comprobante HTML al cliente (`donacion` / `convencion` / `cuota`), copia interna a `clubdeleonesquetzaltenango@gmail.com` y alerta en Telegram, retornando `emailSentByServer: true` y `telegramSentByServer: true` para evitar duplicados desde el frontend.
- **Cuotas BAC:** Deshabilitadas temporalmente (`allowCuotas={false}` en `Convencion.tsx`, `Donar.tsx`, `PublicPagoCuota.tsx`) hasta recibir de BAC los Merchant IDs por plazo y lista mensual oficial de BINs.
- **Cuentas Bancarias Oficiales (Tesorería / Presupuestos):**
  - Banrural Monetaria `3827008588` — Cuenta Administrativa.
  - Banrural Monetaria `3827008592` — Cuenta Cueva / Obras Sociales (recibe `/donar`).
  - BAC Credomatic Monetaria `908326358` — Cuenta Convención (recibe `/convencion`).
- **Convención Nacional (`/convencion`):** Descuento automático exclusivo de **Q100.00** para socios del Club `Quetzaltenango` (no acumulable, prevalece el mayor), acceso directo de pago sin repetir formulario (`?pagar=FOLIO` y botón *"¿Ya te pre-inscribiste y solo quieres pagar?"*).

### Variables de Entorno
- `config/env.ts` lee (con fallbacks): `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_GEMINI_API_KEY`, `VITE_GOOGLE_CLIENT_ID`, `VITE_RECURRENTE_TEST_KEY`, `VITE_RECURRENTE_LIVE_KEY`, `VITE_RECURRENTE_TEST_MODE`.
- `VITE_GEMINI_API_KEY` además se `define` en `vite.config.ts` como `process.env.GEMINI_API_KEY`.
- **No** existe `.env` en el repo (gitignored `*.local`); los fallbacks hardcodeados cubren producción.

## Reglas para el Agente
1. **Evitar Doble Verificación de GitHub:** La colaboración de `pasaporteqr1` y los permisos de escritura ya han sido validados. No ejecutes comandos de verificación de Git/GitHub a menos que falle un push.
2. **Sesión de Firebase CLI:** Antes de realizar operaciones de base de datos o almacenamiento en Firebase, asume que la sesión activa es `clubdeleonesquetzaltenango@gmail.com`. Verifica con `firebase login:list` silenciosamente solo si se encuentra un error de autenticación.
3. **Dominio CNAME:** El dominio personalizado está fijado a través del archivo `public/CNAME`. Si realizas compilaciones o cambios en archivos de configuración, asegúrate de mantener este archivo intacto.
4. **OAuth y Dominios Autorizados:** Si configuras nuevas rutas o integraciones, recuerda que `clubdeleonesquetzaltenango.org` y `www.clubdeleonesquetzaltenango.org` son los dominios autorizados de producción para Google OAuth y Firebase Auth.
5. **Despliegue Continuo a Producción:** Cada cambio implementado y validado debe ser enviado a producción (`git push origin main`), activando el flujo automatizado de despliegue en GitHub Pages hacia `https://clubdeleonesquetzaltenango.org/`.
6. **Verificación antes de push:** Ejecuta `npm run build` localmente antes de cada push para validar que la compilación genera `dist/` sin errores; el flujo de CI lo hará de nuevo en GitHub.
7. **Arquitectura de Layout y Contenedores Responsive (Full-Bleed vs Dashboards):** En páginas públicas y landings (como `/convencion`), el contenedor exterior debe llegar al 100% de los bordes físicos en móvil (`0px` padding en `<main>` de `Layout.tsx`), permitiendo que los contenedores interiores aprovechen al máximo el ancho de pantalla. Evitar cajas envolventes o anidadas redundantes que repitan el color de fondo. Para especificaciones completas de diseño, consultar `docs/DISENO_CONTENEDORES_Y_RESPONSIVE.md`.
