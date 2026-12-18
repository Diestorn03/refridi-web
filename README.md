# Refridi, C.A. · web (propuesta en staging)

Propuesta de sitio para **Refridi, C.A.**, refrigeración industrial y comercial en Maracay, Aragua. Es una **vista previa**: lleva `noindex` (sin canonical ni sitemap) y la marca "Vista previa". Desde el 2026-10-21 usa la marca oficial (manual de identidad de CREATIVEN: logo en vector, paleta) y los datos y fotos del brochure de septiembre de 2026. Los textos marcados `[redactado]` y los datos `POR CONFIRMAR` todavía no están aprobados por el cliente.

Astro 7.3.5 (estático) · GSAP 3.15 + Lenis · Poppins (self-host; desde la ronda 1, en lugar de las fuentes del manual: Q26) · CSS y JS vanilla.

## Correrlo

```bash
npm install
npm run dev          # http://localhost:4321
PUBLIC_DEMO=1 npm run build && npm run preview
npm test             # node:test (site.js: WhatsApp, demo, servicios; fotos, logos y galería con sus archivos; despiece; presencia; cotizador; formulario de contacto y su Worker)
npm run check        # contraste AA de los tokens + presupuesto de JS (≤80 KB gz, AJ3; tras el build) + gate de higiene
```

Varios dev servers a la vez: `VITE_CACHE_DIR=.vite-<id> npx astro dev --port <puerto> --ignore-lock` (Astro 7 no deja arrancar un segundo `astro dev` en la misma carpeta sin `--ignore-lock`; `--force` mataría el del otro). Capturas: `node tools/qa/shoot.mjs --port=9431 mobile http://127.0.0.1:4331/ "#sectores"` (la cabecera del script explica el resto). Sondas de movimiento sobre el build (p95 con la CPU ×4, consola, CLS, desborde, reduced/calm/lite, View Transition): `node tools/qa/v2.mjs p95|gates`.

Deploy: cada push a `main` publica la vista previa en GitHub Pages (`.github/workflows/deploy.yml`, con noindex, la marca "Vista previa" y el formulario de contacto sin envío). El sitio real va en Cloudflare (`.github/workflows/deploy-cloudflare.yml`, más abajo): solo corre con la variable del repo `CLOUDFLARE_DEPLOY=on`. GitHub Pages ignora `public/_headers`: la vista previa va sin cabeceras de seguridad.

Fotos y logos: Diego autorizó el 2026-10-07 usar las fotos del IG del cliente y el 2026-10-21 pasó el manual de marca y el brochure. Los recortes publicados están en `public/img/fotos/` (datos en `src/data/fotos.js`, `<picture>` en `src/components/ui/Picture.astro`) y los logos de clientes, marcas y sellos en `public/img/logos/` (`src/data/logos.js`). La galería de trabajos (#trabajos y "En obra" en las fichas; Diego autorizó el material del IG otra vez el 2026-12-05) publica 16 piezas (7 fotos y 9 videos, del IG y del material que mandó el cliente el 2026-12-17, ronda 2) en `public/img/ig/` y `public/video/` (datos en `src/data/galeria.json`, rejilla y visor en `src/components/ui/Galeria.astro`). Los originales y los scripts que los preparan (`insumos/fotos.py`, `insumos/logos.py`, `insumos/logo.py`, `insumos/ig.py`, `insumos/galeria.py`) siguen en `.gitignore` y no se suben. Tampoco se suben los documentos internos (`PREPARACION.md`, `docs/*` salvo `docs/QA-PROPUESTA.md`).

## Formulario de contacto

La placa de `#contacto` (`src/components/home/Contacto.astro`, en el home y en cada ficha) manda nombre, teléfono, correo, empresa (opcional), mensaje y la casilla de la política de privacidad a `POST /api/contacto`. Lo atiende el Worker de Cloudflare (`worker/index.js`): revisa el origen, el tamaño, el campo trampa (`sitio_web`) y el tiempo mínimo de llenado (`t`, 3 s), valida con las mismas reglas que el navegador (`src/data/contacto.js`) y manda un correo de texto con `send_email` (Email Routing): de `CONTACTO_DE` a `CONTACTO_PARA` (`vars` de `wrangler.jsonc`), con Reply-To al correo de quien escribe. No guarda nada.

- Con JS: valida antes de enviar y muestra enviando / recibido / error; si falla, ofrece WhatsApp con el mismo mensaje ya redactado.
- Sin JS: es un POST normal con la validación del navegador; el Worker responde 303 a `/contacto/recibido/` o `/contacto/no-enviado/` (noindex).
- Vista previa (`PUBLIC_DEMO` o github.io, `formularioActivo` de `site.js`): la placa se ve completa y al enviar dice "el formulario se activa al publicar en refridi.com.ve" y ofrece WhatsApp. Sin JS, esa nota va fija y el botón no envía.

Probarlo en local, con el Worker de verdad (no pide cuenta de Cloudflare):

```bash
npm run build                                   # sin PUBLIC_DEMO: el formulario envía
echo 'CONTACTO_PARA="prueba@example.com"' > .dev.vars   # el destino (en Cloudflare es un secreto)
npx wrangler@4.156.0 dev --port 8787            # http://localhost:8787
```

`wrangler dev` simula el envío: escribe cada correo como `.eml` en `.wrangler/tmp/email/…` y lo dice en la consola. `npm test` prueba la validación, el correo (cabeceras, asunto RFC 2047, sin inyección) y las respuestas del Worker (405, 403 por origen, 413, trampa, tiempo mínimo, 400 / 303, 503 sin binding).

## Deploy a Cloudflare

El workflow `deploy-cloudflare.yml` construye sin `PUBLIC_DEMO` y con `SITE_URL=https://refridi.com.ve` (indexable, canonical, sitemap), corre `npm test` y `npm run check` y publica con `wrangler deploy` (Workers con static assets: `dist/` + el Worker de `/api/*`). Pasos, una sola vez (los hace Diego con el cliente):

1. **Correo y cuentas a nombre de Refridi**: un Gmail de la empresa, y con él la cuenta de **NIC.ve** (documento: el RIF de Refridi, C.A.) y la de **Cloudflare** (plan Free), las dos con verificación en dos pasos si la ofrecen. Diego entra a Cloudflare como miembro (Manage Account → Members → Invite, rol Administrator).
2. **Dominio**: en NIC.ve, registrar `refridi.com.ve`. Quien hace el registro queda como titular, y pasarlo después a otro cuesta una transferencia: por eso se hace desde la cuenta de Refridi. La reserva dura 5 días sin pagar; el registro, 1 año. En Cloudflare, Add a domain → `refridi.com.ve` → Free → da 2 servidores de nombres, que se ponen como DNS del dominio en NIC.ve. Esperar a que Cloudflare marque la zona como Active (de horas a 1-2 días).
3. **Email Routing**: en la zona, Email → Email Routing → Enable (agrega sus MX y el SPF; si el dominio ya recibe correo en otro servicio, NO activarlo sin hablarlo: reemplaza esos MX). Routing rules → `contacto@refridi.com.ve` → Send to → el Gmail de Refridi Web, y abrir el enlace de verificación que llega a ese buzón. Ese mismo Gmail recibe el formulario: Workers & Pages → `refridi-web` → Settings → Variables and Secrets → Add → **Secret** `CONTACTO_PARA` con la dirección (después del primer deploy). No va en el repo: es la cuenta que administra el dominio.
4. **Token y cuenta**: My Profile → API Tokens → Create Token → plantilla **Edit Cloudflare Workers** → Account Resources: la cuenta de Refridi; Zone Resources: `refridi.com.ve` → crear y copiar. El Account ID está en la portada de la cuenta (Workers & Pages, columna derecha).
5. **GitHub** (Settings → Secrets and variables → Actions): secretos `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`; variable `CLOUDFLARE_DEPLOY` = `on`. Después, Actions → "Deploy a Cloudflare (producción)" → Run workflow. Desde ahí, cada push a `main` prueba, construye y publica solo.
6. **Dominio en el Worker**: con la zona Active, en `wrangler.jsonc` descomentar `routes` y poner `workers_dev` en `false` (hasta entonces el sitio sale en `workers.dev`). El propio deploy conecta el dominio (registro DNS y certificado). Si el primero falla por permisos en ese paso, agregar al token Zone → DNS → Edit. Para `www`: Rules → Redirect Rules → plantilla "Redirect from WWW to root" (el canonical es sin www).
7. **Límite del formulario**: Security → WAF → Rate limiting rules → Create: si URI Path equals `/api/contacto` y Request Method equals `POST`, por IP, 3 peticiones cada 10 s → Block 10 s (el plan Free admite 1 regla con período de 10 s). El Worker no limita por IP.
8. **SSL/TLS**: Edge Certificates → Always Use HTTPS. HSTS, solo cuando HTTPS funcione en el dominio (y entonces también en `public/_headers`).
9. **Probar**: enviar el formulario en `https://refridi.com.ve/#contacto` → el correo llega al destino y "Responder" va a quien escribió. Probar también con JS apagado (debe llevar a "Recibimos su mensaje").
10. **Antes de anunciarlo**: capital social en `legal.capital` (site.js), destino del formulario confirmado y, si se quiere, apagar la vista previa de GitHub Pages.
11. **Analítica**: la sección siguiente.

## Panel

En `/panel/` el cliente cambia textos, servicios, productos, cursos, la galería de trabajos y las 15 fotos fijas de la página, sin programar. En la galería ordena, quita y edita el pie, el alt y el servicio de cada pieza, y agrega fotos (el panel las recorta a 4:5); los videos nuevos los preparamos nosotros (`insumos/galeria.py` → `galeria.json`). Cada guardado es un commit en `main` (`src/data/contenido.json` y, si hay fotos, `src/data/fotos-panel/` o `src/data/galeria-panel/`) y el deploy publica solo: `tools/fotos-panel.mjs` saca los tamaños en el build. Si dos personas editan a la vez, la segunda recibe un aviso y no pisa a la primera. Todavía no edita: logos, teléfono, correo, horario, mapa ni cotizador.

Entra quien esté en la lista de correos de Cloudflare Access, con un código que llega a su correo. El Worker vuelve a comprobar esa firma en cada pedido; sin configurar, responde 503. En la vista previa (GitHub Pages) el panel se abre y se prueba, pero no guarda.

Activarlo (después de los pasos de «Deploy a Cloudflare», con el dominio ya funcionando):

1. Cloudflare → **Zero Trust**: elegir el nombre del equipo (`<equipo>.cloudflareaccess.com`) y el plan Free (hasta 50 usuarios; puede pedir una tarjeta). Agregar **One-time PIN** como método de entrada.
2. Access → Applications → Add → **Self-hosted**, con cuatro destinos: `refridi.com.ve/panel`, `refridi.com.ve/panel/*`, `refridi.com.ve/api/panel` y `refridi.com.ve/api/panel/*` (una ruta con `/*` no cubre la de arriba). Política: Allow → Emails → los correos que pueden editar.
3. `wrangler.jsonc`: `ACCESS_EQUIPO` (el nombre del equipo) y `ACCESS_AUD` (el AUD Tag de la aplicación).
4. GitHub → Settings → Developer settings → **Fine-grained token**: solo este repo, permiso Contents: Read and write. Vence (máximo un año): anotar la fecha, porque al vencer el panel deja de guardar.
5. Cloudflare → Workers & Pages → `refridi-web` → Settings → Variables and Secrets → Add → **Secret** `GITHUB_TOKEN` con ese token. Nunca en el repo.
6. Probar en una ventana privada: `/panel/` pide el código, un correo fuera de la lista no entra, y un cambio guardado sale publicado.

Qué se edita y con qué topes: `src/data/panel.js`. Para deshacer un cambio del cliente: `git revert` de su commit («Panel: …»).

## Analítica

Cloudflare Web Analytics: visitas por página, referencia, país, dispositivo y tiempos de carga, sin cookies ni nada guardado en el navegador, en totales. El sitio solo inyecta su beacon (`<script defer>` en `Base.astro`) si el build de producción trae la variable `PUBLIC_CF_ANALYTICS_TOKEN` (`analitica()` de `site.js`); entonces el build también agrega sus hosts a la CSP de `dist/_headers` (`script-src https://static.cloudflareinsights.com`, `connect-src https://cloudflareinsights.com`, en `astro.config.mjs`) y `/privacidad/` muestra la sección «Estadísticas de visitas». Sin la variable no sale nada de esto. En la vista previa (`PUBLIC_DEMO` o github.io) nunca, aunque la variable exista.

Activarla (con la zona `refridi.com.ve` ya activa en Cloudflare):

1. En la cuenta de Refridi: Analytics & Logs → Web Analytics → Add a site → `refridi.com.ve`. Como la zona es de Cloudflare, en Manage site elegir **Enable with JS Snippet installation** (no la instalación automática: Cloudflare inyectaría otro beacon por su cuenta, aparte del nuestro y sin pasar por `analitica()`). Del snippet que muestra, copiar solo el valor de `"token"` (32 caracteres hex).
2. GitHub → Settings → Secrets and variables → Actions → **Variables** (no es secreto: va en el HTML) → `PUBLIC_CF_ANALYTICS_TOKEN` = ese token. Volver a correr "Deploy a Cloudflare (producción)".
3. Comprobar: el código fuente de `https://refridi.com.ve/` trae `beacon.min.js` con `data-cf-beacon`, `/privacidad/` muestra «Estadísticas de visitas» y en unos minutos aparecen visitas en Web Analytics.

Para apagarla: borrar la variable y volver a publicar. En local: `PUBLIC_CF_ANALYTICS_TOKEN=<token> npm run build` (un valor que no sea de 32 hex rompe el build a propósito).

## Dónde está cada cosa

- `src/data/site.js`: todo lo que el sitio dice (NAP, RIF, WhatsApp por línea, cifras, servicios, sectores, promesa, calidad, repuestos, academia). Cada dato pendiente lleva `POR CONFIRMAR Qn`.
- `src/data/contenido.json` + `panel.js`: lo que edita el cliente desde `/panel/` y su esquema; los leen `site.js` y `fotos.js`. `worker/panel.js` lo guarda, `tools/fotos-panel.mjs` saca los tamaños de las fotos subidas (en cada build) y lo prueba `tests/panel.test.mjs`.
- `src/data/logos.js`: los logos del brochure (36 clientes tras la ronda 2, 26 marcas, FONDOIN y ARIR).
- `src/data/presencia.json`: el mapa de presencia del home (#presencia): textos, sede y, por estado, si tiene presencia (lleva un punto en su centro visual, `src/lib/centro.js`). La geometría (`src/data/mapa-ve.js`, Natural Earth) y la escarcha se regeneran con `node tools/mapa.mjs` (la cabecera dice cómo bajar los insumos).
- `src/data/contacto.js` + `worker/index.js` + `wrangler.jsonc`: el formulario de contacto (campos y validación, el Worker que lo manda por correo, la configuración de Cloudflare).
- `analitica()` en `src/data/site.js` + `astro.config.mjs` (CSP) + `Base.astro` (beacon): Cloudflare Web Analytics, solo con su token y en producción.
- `src/layouts/Legal.astro`, `src/pages/aviso-legal.astro`, `src/pages/privacidad.astro`: las páginas legales (enlazadas en el pie y, la privacidad, desde el formulario).
- `src/data/galeria.json`: las piezas de la galería (foto o video, archivos, alt, pie, enlace al post de IG o null, y servicio); `galeria.js` deriva lo demás.
- `src/data/cotizador.json` + `cotizador.js`: el cotizador (`/cotizador/`): pasos, equipos, necesidades, reglas de recomendación (la primera que coincide manda) y el mensaje de WhatsApp que arma; lo prueba `tests/cotizador.test.mjs`.
- `src/data/despiece.json`: textos y rótulos de la escena Despiece del home, un acto por equipo (unidad condensadora y chiller; dibujos en `src/components/ui/Equipo.astro` y `Chiller.astro`).
- `src/styles/tokens.css`: la paleta del manual, los temas (`light` / `brand` / `dark`), tipo, espacio y la curva `brand`.
- `src/components/chrome/Logo.astro`: el logo oficial en vector (trazados del PDF del manual, sin redibujar).
- `src/scripts/engine.js`: motor de movimiento. Las escenas ligadas al scroll son CSS (`animation-timeline`), cada una en su componente.

## Pendiente del cliente

| Q | Qué falta | Mientras tanto |
|---|---|---|
| Q1 | Dominio `refridi.com.ve`: registro a nombre de Refridi, en curso | GitHub Pages, sin dominio; el logo va sin la línea "www" |
| Q5 | Repuestos: a quién venden | Familias del IG y las 26 marcas del brochure, sin precios |
| Q10 | Año de fundación | "+40 años" (brochure), sin año en el JSON-LD |
| Q13 | ¿El permiso del brochure vale para la web? | 36 logos de clientes en #clientes: los del brochure, menos los 2 que tachó el cliente en la ronda 1, más los 3 que mandó en la ronda 2 (Hotel Pipo e Industrias Diana, confirmados como clientes el 2026-12-17) |
| Q15 | Dirección, horario y correo vigentes | Los de Google, Cylex e IG (el roll-up del manual de 2023 dice L-V 8:00 a 5:00 pm) |
| Q16 | Tú o usted | Usted |
| Q19 | Temperatura de referencia | El registro de #criterio va sin cifras |
| Q20 | Citar reseñas de Google | Solo la valoración (4,5 ★, 48 opiniones) con enlace |
| Q21 | Personas en las fotos | Hero, #nosotros, #calidad, Academia, #contacto (administración) y 1 ficha muestran personas: marcadas en `src/data/fotos.js`; en #trabajos y "En obra" de las fichas, casi todas las piezas (`src/data/galeria.json`) |
| Q22 | Pin de Google Maps | Enlace de búsqueda por dirección |
| Q25 | ¿Fotos reales o hechas con IA? Dos del brochure (portada y chillers) traen la marca de agua de Gemini | Recortadas sin la marca, en el hero, la ficha de proyectos y #calidad |
| — | Buzón que recibe el formulario de contacto | El Gmail de Refridi Web que crea el equipo (2026-12-18), al que también reenvía `contacto@refridi.com.ve`. Va como secreto `CONTACTO_PARA` en Cloudflare, no en el repo |
| — | Capital social suscrito y pagado (aviso legal, Código de Comercio art. 225) | `legal.capital = null`: marcado en la vista previa, omitido en producción |
| — | Tienda de Mercado Libre | `social.mercadolibre = null`: sin "Tienda" ni enlaces a Mercado Libre |
| — | Revisión de /aviso-legal/ y /privacidad/ por el cliente o su abogado | Publicadas como `[redactado]` |
| — | Cotizador: equipos, necesidades, reglas y el "porque" de cada recomendación | `[redactado]` sobre el brochure (p5) y las fichas, en `src/data/cotizador.json` |
| — | Textos nuevos de la Pro Max: pies de la galería, rótulos del despiece (unidad y chiller), mapa de presencia | `[redactado]`, sin aprobar, en sus JSON de `src/data/` |

Respondidas en la ronda 2 (2026-12-17): Q4 (el tratamiento fenólico anticorrosivo es un servicio principal; la ficha pasa a llamarse "Tratamiento fenólico y restauración") y el logo de Pollos La Caridad.

Respondidas en la ronda 1 (2026-12-07): Q3 (un solo número, 0424 133 8650), Q26 (Poppins en toda la web) y los estados del mapa (Aragua, Carabobo, Distrito Capital, Guárico, Lara y Falcón).

Respondidas con el manual y el brochure (2026-10-21): Q6 (sede oficial de la Academia ARIR), Q7 (logo en vector), Q9 (Refridi, C.A., RIF J-30634792-5), Q11 (mantenimiento 24/7, preventivo y correctivo), Q12 (alcance en todo el territorio nacional), Q14 (personal acreditado por FONDOIN) y, en parte, Q5, Q10 y Q13.
