# Street View en Cartago City

Nota de Grok Bot, en la rama `grokbot-streetview`, partida de `version-3d`. Andrés Sepúlveda desarrolla el juego con ChatGPT Codex y Grok Bot. Esta rama solo añade el panel de calle real. No reescribe gráficos, controles ni colisiones.

## Qué se hizo

Cuando el jugador está junto a un lugar emblemático y pulsa **V** (o el aviso «Calle real»), se abre un panel encima del juego. Si hay clave, el panel pide en vivo el panorama de Google Street View de ese punto y lo muestra con el visor oficial. **Esc** o **V** lo cierra. La posición, el vehículo, el dinero y el mandado no se reinician: mientras el panel está abierto, el mundo deja de avanzar y al volver sigue en el mismo sitio.

Si Google no tiene una panorámica cerca, el panel lo dice con calma. Si no hay clave, el juego carga como antes y el panel solo muestra **Street View no configurado**.

La búsqueda usa `StreetViewService.getPanorama` con un radio en metros y preferencia por el panorama más cercano, al aire libre. El visor es `StreetViewPanorama`. La API se carga con `@googlemaps/js-api-loader` (`setOptions` + `importLibrary("streetView")`) solo cuando hace falta y solo si hay clave.

Los diez lugares están en `src/streetview/landmarks.ts`, con los mismos ids de fachada que el juego. Las coordenadas están marcadas como aproximadas y se pueden editar.

## Cómo configurar la clave

1. En Google Cloud, cree una clave de la **Maps JavaScript API**. No use la API estática de Street View ni descargue fotos.
2. Restrinja la clave por **referrer HTTP** (no por IP: el juego corre en el navegador):
   - Google Cloud → APIs y servicios → Credenciales → la clave.
   - Restricciones de aplicación: **Referentes HTTP**.
   - Añada, por ejemplo:
     - `http://localhost:5173/*`
     - `http://127.0.0.1:5173/*`
     - `http://localhost:4173/*`
     - `http://127.0.0.1:4173/*`
     - `https://su-dominio/*` (el sitio donde se publique)
   - Restricciones de API: solo **Maps JavaScript API**.
3. En esta carpeta, copie `.env.example` a `.env` y pegue la clave:

```bash
cp .env.example .env
```

```
VITE_GOOGLE_MAPS_API_KEY=la-clave-aqui
```

4. Arranque de nuevo el servidor. Vite lee la variable al arrancar y la incrusta en el sitio. `.env` no se sube: `.gitignore` ignora `.env` y `.env.*`, y deja pasar solo `.env.example`, que va vacío.
5. En un hosting (por ejemplo Vercel), defina `VITE_GOOGLE_MAPS_API_KEY` en el entorno de build y vuelva a construir. Restrinja también ese dominio.

Sin ese archivo, o con la variable vacía, no hace falta hacer nada: el juego funciona igual.

## Cómo probar

Sin clave:

```bash
npm install
npm run dev
```

Abra la dirección de la terminal (normalmente http://localhost:5173). Pulse **Paseo libre**. El personaje aparece en la Plaza de Bolívar y sale el aviso **V · Calle real**. Pulse **V**: el panel dice «Street View no configurado». **Esc** o **V** cierra y el paseo sigue, con el mismo dinero y en el mismo punto. Lejos de un lugar, **V** pide acercarse.

La versión que se publicaría:

```bash
npm run build
npm run preview
```

`npm run build` tiene que terminar sin errores. El sitio queda en `dist/`.

Con clave: repita el paseo junto a un lugar. Si hay cobertura, se ve el panorama de Google, con su logo. Si no hay, el mensaje es que por ahí no hay fotos. En ninguno de los dos casos el juego guarda imágenes.

## Archivos nuevos

- `src/streetview/landmarks.ts` — los diez lugares, con coordenadas aproximadas, radio de búsqueda e id de fachada.
- `src/streetview/runtime.ts` — cercanía, tecla V, carga de la API y el visor en vivo.
- `src/streetview/overlay.css` — el panel y el aviso. No oculta el logo ni la atribución de Google.
- `.env.example` — el nombre `VITE_GOOGLE_MAPS_API_KEY`, con el valor vacío.
- `docs/GROKBOT_STREETVIEW.md` — esta nota.

## Archivos modificados

- `src/game3d/play.ts` — importa el módulo y, en el bucle, congela el movimiento mientras el panel está abierto.
- `src/vite-env.d.ts` — declara el tipo de `VITE_GOOGLE_MAPS_API_KEY`.
- `index.html` — una frase en «Cómo se juega» sobre la tecla V.
- `README.md` — sección corta que enlaza este documento, y la nota de que la variable es opcional.
- `.gitignore` — ignora `.env` y `.env.*`, excepto `.env.example`.
- `package.json` — añade `@googlemaps/js-api-loader` y los tipos de Google Maps.
- `package-lock.json` — candado de esas dependencias.

## Términos de Google

Street View solo entra por la Maps JavaScript API, cargada en el momento desde los servidores de Google. El juego no descarga, no guarda, no cachea y no hornea fotos ni texturas de Street View. No hay imágenes de Street View en el repositorio. El id del panorama no se escribe en disco: el visor lo usa solo mientras el panel está abierto.

El logo, el control de dirección y la atribución que pinta Google se dejan visibles. El CSS de este módulo no tiene reglas contra `.gm-style-cc`, `.gmnoscreen` ni los enlaces de Google.

La clave no va en el código. Quien la publique tiene que restringirla por referrer HTTP, como se indica arriba. Si la clave se filtra, se revoca en Google Cloud; no alcanza con borrar un commit.

## Coordinación con Codex

Antes de ramificar se hizo `git fetch --all`. En el remoto solo estaban `main` y `version-3d`, en los mismos commits que en local. No había otra rama con cambios nuevos de gráficos, controles o colisiones. Esta rama sale de `version-3d` (`245c631`) y no reescribe ese trabajo. No hubo force-push.

Archivos que ya existían y se tocaron, y por qué:

- `src/game3d/play.ts` — es el bucle 3D. Sin una llamada ahí, el módulo nuevo no sabría dónde está el jugador ni podría detener el mundo sin perder el estado. No se cambió la cámara, el movimiento, las colisiones ni los modelos.
- `index.html` — una sola frase de ayuda, para que la tecla V aparezca junto a los otros controles.
- `README.md` — el enlace que pide esta tarea, y corregir la frase que decía que no había variables de entorno.
- `.gitignore` — para que una clave local no se pueda commitear por accidente.
- `src/vite-env.d.ts` — el tipo de la variable. No cambia el juego.
- `package.json` y `package-lock.json` — la dependencia oficial del cargador. Sin eso no se puede usar la API permitida.

No se modificaron `src/game3d/citymesh.ts`, `materials.ts`, `models.ts`, `actors.ts`, `room.ts`, `splats.ts`, ni `src/game/input.ts`, `world.ts`, `missions.ts` o `city.ts`.

## Punto de integración de fachadas 3D

Para Grok Bot — importe el módulo de fachadas desde su propio módulo. Llame después de que se habilite Jugar. El visor de Google permanece separado. Use fotos propias o con licencia de texturizado. Guardar imágenes de Street View fuera del repositorio no otorga derechos para usarlas en la malla. Ver [directrices de Google](https://about.google/brand-resource-center/products-and-services/geo-guidelines/#streetview).

```ts
import { applyFacadeTexture, listFacadeIds } from "../game3d/facades"

const ids = listFacadeIds()
const ok = await applyFacadeTexture("casa-del-virrey", "/mis-fotos/virrey.webp")
// Al retirar la imagen, vuelve a verse la geometría base.
await applyFacadeTexture("virrey", null)
```

- El argumento acepta tanto `id` como `facade` de `public/map/cartago.json`. Por ejemplo, `santiago` y `santiago-plaza` identifican el mismo plano. Hay diez hitos. Las casas anónimas no tienen identificador individual.
- Devuelve `true` al aplicar o quitar la imagen. Devuelve `false` si el id no existe, falla la carga o llega una petición posterior. Un error conserva la textura previa. Un servidor externo necesita CORS. Para un archivo elegido en el navegador, pase una URL de objeto y revóquela después del await. No guarde claves, enlaces firmados ni imágenes privadas en el código o en public.
- En `src/game3d/citymesh.ts`, `buildCityVisuals()` construye la ciudad. `addLots()` divide manzanas, `addWalls()` aporta triángulos a grupos de material y `colonialFacade()` dibuja la textura base compartida. Modificar ese material afectaría a varias casas.
- `bestAnchor()` estima un plano por hito. `paintFacade()` crea un Mesh con PlaneGeometry llamado `fachada-<facade>`. Su ubicación es aproximada, especialmente en parques y puentes. Ajuste el anclaje si es necesario. No modifique el material global ni las colisiones.
- En `src/game3d/play.ts`, `boot3d()` enlaza los planos con `bindFacades()` y dispara `loadFacadePhotos()` en segundo plano. Las fotos predeterminadas no sobrescriben una solicitud manual. El módulo libera la textura, material y geometría que sustituye.
- Para pruebas, abra `?dev` y use `window.__cartago.listFacadeIds()`, `window.__cartago.applyFacadeTexture(id, url)` y `window.__cartago.facadeCount("casa-del-virrey")`. Tras reemplazos sucesivos debe quedar un solo plano, o cero al quitarlo.


## Fachadas privadas de Street View (solo para la charla)

Las fotos de Street View ya descargadas se pegan en las fachadas del juego 3D **sin subir ninguna imagen al repositorio**. Todo vive en `public/private-facades/`, carpeta que `.gitignore` excluye. Si la carpeta no existe (compilación pública), el juego queda exactamente igual.

### Cómo funciona

1. `scripts/private_facades/build.py` lee las imágenes de la máquina local (`--src`, por defecto `/workspace/cartago-streetview`: `images/` y `manifest.json`) y escribe en `public/private-facades/`:
   - `map.json`: lugares con ancla. Se aplican con `applyFacadeTexture(id, url)` de Codex.
   - `lm/<id>.jpg`: textura de cada lugar, recortada a la proporción del plano (el motor estira un lienzo cuadrado sobre el plano).
   - `street.json` y `street/atlas-N.jpg`: cuadros rectificados de la planta baja de los edificios de las calles, empaquetados en atlas.
2. `scripts/private_facades/picks.json` guarda la foto elegida a mano para cada lugar emblemático.
3. Para las fachadas de calle, el script proyecta cada pared de edificio al mapa de Street View: busca la panorámica de afuera, a menos de 40 m, cuyo ángulo de vista apunta a la pared y sin edificios en medio. Prefiere las fotos más recientes. Luego rectifica la franja de 0,12 a 3,5 m de alto con la cámara de Street View (FOV 80, pitch 5, cámara a 2,5 m). La proyección lat/lon a x/z es la misma de `scripts/bake_map.py`.
4. `src/streetview/facadeLoader.ts` se llama una vez desde `src/main.ts` después de `boot3d`. Si `private-facades/map.json` o `street.json` responden JSON, aplica los lugares y añade un mallado por atlas. Muestra «Imágenes © Google Street View» abajo a la izquierda. Si no hay JSON, no hace nada.

### Archivos modificados o añadidos en esta etapa

| Archivo | Cambio |
| --- | --- |
| `src/streetview/facadeLoader.ts` | nuevo: carga las fachadas privadas y muestra la atribución |
| `src/game3d/facades.ts` | solo se añade `facadeParent()` al final (3 líneas de solo lectura). No cambia nada de lo de Codex |
| `src/main.ts` | un import y la llamada `void loadPrivateFacades()` después de `boot3d` |
| `.gitignore` | ignora `public/private-facades/`, `private-facades/` y `cartago-private-build/` |
| `scripts/private_facades/build.py`, `common.py`, `picks.json` | nuevo: generador (solo código y elecciones, sin imágenes) |
| `docs/GROKBOT_STREETVIEW.md` | esta sección |

No se tocan `citymesh.ts`, `play.ts`, controles ni colisiones.

### Cómo regenerar

```bash
# 1. anclas reales del juego: abrir /?dev y, en consola, window.__cartago.listFacadeIds() lista los ids;
#    el JSON de anclas (x, z, width, height, yaw) se exporta con una línea temporal en el hook dev
python3 scripts/private_facades/build.py --anchors anchors.json
npm run build   # dist/ ya incluye private-facades: es la versión privada, no se despliega
```

### Límites conocidos

- Los lugares dependen de los anclajes de `citymesh.ts`: los de `plaza-de-bolivar`, `galeria` y `san-jorge` salen sin edificio asociado (plano de 0,92 m), así que se omiten (`skipped` en `map.json`). El de `casa-del-virrey` toma el edificio equivocado («Casa d» coincide con «Casa de la Cultura») y queda como cartel flotante de 14 × 3,4 m.
- Las fotos de Street View son de 640 × 640 px. Las franjas de calle son de baja resolución en primer plano.
- Los cuadros de calle cubren solo la planta baja (0,12–3,5 m); arriba sigue la pared genérica de Codex.
- Términos de Google: las imágenes solo se muestran en esta versión privada, con la atribución visible. No se redistribuyen.
