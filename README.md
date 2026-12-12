# Cartago City

Juego original de navegador, inspirado en el estilo de los juegos de mundo abierto, ambientado en Cartago, Valle del Cauca. Se hizo para una charla sobre inteligencia artificial. No usa nombres, logos, música ni arte de otras sagas de autos. Los personajes son inventados y no hay retratos de personas reales.

La versión publicada está en [https://cartago-city-ibusu.vercel.app](https://cartago-city-ibusu.vercel.app).

Esta rama `main` es la versión vista desde arriba (Phaser). La rama [`version-3d`](https://github.com/andressepulveda-lab/cartago-city/tree/version-3d) es la misma ciudad en tres dimensiones, con la cámara detrás del personaje (Three.js).

Lo hizo Andrés Sepúlveda con ayuda de IA.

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

`npm run build` tiene que terminar sin errores. El sitio estático queda en la carpeta `dist/`. No hace falta base de datos, servidor ni variables de entorno.

## Controles

1. Abra el juego y pulse **Jugar la historia**. Son seis mandados cortos, del pandebono hasta la tarima del Santiago Plaza. **Paseo libre** deja la ciudad abierta y, con el botón Mandados, se puede elegir uno solo.
2. En el computador: flechas o WASD para caminar. En la moto o el carro, arriba acelera, abajo frena y los lados giran. **E** monta, baja, recoge, entrega o entra. **Espacio** es la bocina.
3. En el celular: palanca a la izquierda, botones **Acción** y **Bocina** a la derecha.
4. Hay motos y carros parqueados (no se toman los que van por la calle). El tránsito no dispara: si lo alcanza, cobra una multa de $ 10.000.
5. La flecha amarilla apunta al objetivo. El último mandado, **Llega a la charla a tiempo**, entra por la fachada del Santiago Plaza (calle 14) y termina de pie en la tarima del auditorio.

El crédito del mapa permanece en pantalla: © colaboradores de OpenStreetMap (ODbL).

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

La historia de esas decisiones está en `DEVLOG.md`.

## Licencia

MIT. Copyright (c) 2026 Andrés Sepúlveda. El texto completo está en `LICENSE`.

El mapa es de los colaboradores de OpenStreetMap y sigue bajo la licencia ODbL, aparte de este código.
