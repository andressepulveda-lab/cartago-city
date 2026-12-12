# Cartago City (versión 3D)

Esta rama es la ciudad en tres dimensiones, con la cámara detrás del personaje. La versión vista desde arriba sigue en la otra rama y no se tocó.

Un juego de navegador para recorrer el centro de Cartago, Valle del Cauca. Las calles salen de OpenStreetMap. Sirve sin internet después de cargarlo, en el computador y en el celular. En el proyector use **Calidad alta**. En el teléfono, **Calidad baja**.

Está hecho para la charla de Andrés Sepúlveda. Es un juego original: no usa nombres, logos ni música de otras sagas de autos.

## Cómo se juega

1. Abra el juego y pulse **Jugar la historia**. Son seis mandados cortos, del pandebono hasta la tarima del Santiago Plaza. **Paseo libre** deja la ciudad abierta y, con el botón Mandados, se puede elegir uno solo.
2. En el computador: flechas o WASD. En la moto o el carro, arriba acelera, abajo frena y los lados giran. **E** monta, baja, recoge, entrega o entra. **Espacio** es la bocina. **V**, junto a un lugar emblemático, abre Street View si hay clave.
3. En el celular: palanca a la izquierda, botones **Acción** y **Bocina** a la derecha.
4. Hay motos y carros parqueados (no se «roban» los que van por la calle). El tránsito no dispara: si lo alcanza, cobra una multa de $ 10.000.
5. La flecha amarilla apunta al objetivo. El último mandado, **Llega a la charla a tiempo**, entra por la fachada del Santiago Plaza (calle 14) y termina de pie en la tarima del auditorio.

El crédito permanece en pantalla: calles © OpenStreetMap (ODbL). El cielo, el farol y las texturas de muro y teja son de Poly Haven (CC0). Los carros son de Kenney (CC0). El detalle está en `CREDITS.md`.

## Calle real (Street View)

Junto a la plaza, la catedral, el puente y los demás lugares con nombre, **V** abre un panel con el panorama de Google Street View. **Esc** o **V** lo cierra y el paseo sigue donde iba. Sin clave, el juego se juega igual y el panel dice que Street View no está configurado. Cómo poner la clave, sin subirla al repositorio, está en [`docs/GROKBOT_STREETVIEW.md`](docs/GROKBOT_STREETVIEW.md).

## Cómo correrlo en el computador

Hace falta Node.js 20 o más reciente.

```bash
npm install
npm run dev
```

Abra la dirección que muestre la terminal (normalmente http://localhost:5173).

Para probar la versión que se publicaría:

```bash
npm run build
npm run preview
```

`npm run build` tiene que terminar sin errores. El sitio estático queda en la carpeta `dist/`.

## Cómo publicarlo (por ejemplo en Vercel)

El juego no tiene base de datos ni servidor propio. Cualquier hosting de archivos estáticos sirve.

En Vercel, con el repositorio conectado:

- Comando de build: `npm run build`
- Carpeta de salida: `dist`
- No hace falta variables de entorno para jugar. La de Street View es opcional; si se usa, hay que restringirla por referrer HTTP. El detalle está en `docs/GROKBOT_STREETVIEW.md`.

Desde la terminal, en esta carpeta, también vale:

```bash
npx vercel
```

La primera vez pregunta el equipo y el nombre del proyecto. Un segundo `npx vercel --prod` lo deja en la dirección definitiva.

## Cómo poner fotos reales

Las fachadas de ahora son dibujos de relleno, a propósito, para poder cambiarlas sin tocar el código.

1. Tome o consiga una foto del lugar. Mejor horizontal, de día, y sin personas reconocibles en primer plano.
2. Guárdela en `public/facades/` con uno de estos nombres exactos, en PNG, JPG o WebP:

| Archivo | Dónde aparece |
| --- | --- |
| `plaza-de-bolivar.png` | Plaza de Bolívar |
| `casa-del-virrey.png` | Casa del Virrey |
| `catedral.png` | Catedral |
| `galeria.png` | Galería |
| `puente.png` | Puente del río La Vieja |
| `coliseo.png` | Coliseo La Isleta |
| `alcaldia.png` | Alcaldía |
| `parque-isleta.png` | Parque La Isleta |
| `san-jorge.png` | Iglesia San Jorge |
| `santiago-plaza.png` | Fachada del Santiago Plaza |
| `pantalla-charla.png` | La pantalla del auditorio |

3. Recargue el juego. Si el archivo está, reemplaza el dibujo. Si no está, no pasa nada: sigue el dibujo de relleno.

`pantalla-charla.png` es la diapositiva de la tarima. Puede ser la primera lámina de la charla.

Hay una nota igual en `public/facades/LEEME.txt`.

## De dónde sale el mapa

`data/cartago-center.osm` es un extracto del centro de Cartago, bajado el 11 de diciembre de 2026 de la API de OpenStreetMap. El script `scripts/bake_map.py` lo convierte en `public/map/cartago.json`.

```bash
python3 scripts/bake_map.py
```

Hace falta Python 3 con NumPy. Pillow es opcional y solo sirve para regenerar `media/mapa-horneado.png`.

Las manzanas marcadas como generadas en el JSON no están medidas en OpenStreetMap: el centro casi no tiene edificios dibujados, así que el script cierra cada cuadra con las calles reales y rellena el lote. Los lugares con nombre, el río, los parques y el Santiago Plaza sí usan el contorno del mapa. El auditorio no existe en OpenStreetMap; es una sala original (tarima, sillas, pantalla) para la charla.

La historia de esas decisiones, con los tropiezos, está en `DEVLOG.md`.

## Aviso

Juego original, hecho para una demostración en público. No está afiliado a Rockstar ni a ninguna otra saga de autos, y no usa su arte, su música ni sus marcas. Los personajes (doña Maruja, la moto rayada) son inventados. No hay retratos de personas reales.
