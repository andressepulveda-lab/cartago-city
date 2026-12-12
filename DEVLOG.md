# Bitácora de Cartago City

Esta es la historia de cómo se armó el juego, escrita para leerla en voz alta. No hace falta saber programar. Las horas son de Colombia (UTC−5), el 11 de diciembre de 2026.

## 12:15 a. m. — Qué íbamos a hacer

Andrés necesita un juego de navegador para una charla de unos treinta minutos: mostrar que con ayuda de la IA se puede construir algo jugable, con las calles de su ciudad.

Decisiones de esa primera media hora:

- El juego se llama **Cartago City**. Es original. No usa nombres, logos, letras ni música de otras sagas de autos.
- Se ve desde arriba, como un arcade de los años noventa, para que corra bien en un celular y en el proyector.
- Todo el texto está en español de Colombia, de usted, con sabor local: pandebono, cholado, tránsito, galería.
- No hay sangre ni disparos. Si el tránsito lo alcanza, le cobra una multa.
- La herramienta es Vite (un empaquetador que deja el juego como una página estática), TypeScript y Phaser, una librería para juegos 2D en el navegador. No hay servidor: el mapa viaja dentro del proyecto.

## 12:20 a. m. — El mapa de verdad

La idea era bajar las calles de OpenStreetMap, el mapa libre del mundo, y guardarlas en el repositorio para que el juego funcione sin internet.

El primer intento fue la API Overpass, el buscador habitual de esos datos. El servidor `overpass-api.de` respondió que este ambiente está vetado. Un espejo (`overpass.kumi.systems`) estaba caído por dentro. Otro (`overpass.openstreetmap.fr`) pide lista blanca.

Lo que sí respondió fue la API oficial del mapa, con un recuadro alrededor del centro:

- oeste −75.928, sur 4.740, este −75.898, norte 4.764

Eso cabe en un solo pedido: unos 10.800 puntos y 2.200 trazos, 3,7 MB. Quedó guardado en `data/cartago-center.osm`. El script `scripts/bake_map.py` lo convierte en `public/map/cartago.json` (370 KB), que es lo que el juego carga.

Dentro de ese recuadro están, con sus coordenadas reales:

- Plaza de Bolívar
- Casa del Virrey
- Catedral Nuestra Señora del Carmen
- Iglesia San Jorge
- Galería (plaza de mercado)
- Parque La Isleta y el Coliseo
- Alcaldía
- Río La Vieja y el Puente Bolívar (la vía a Cerritos)
- Santiago Plaza, calle 14 # 11-19

El cementerio y la cárcel salen en el mapa de calles, pero no los marcamos con letrero. La charla es familiar.

## 12:24 a. m. — El centro casi no tiene edificios dibujados

OpenStreetMap trae muy bien las carreras y las calles. Los edificios, no: a 250 metros de la Plaza de Bolívar apenas había ocho. Si se dibujaban solo esos, el centro se veía pelado.

La solución: el programa cierra cada cuadra con las vías reales, le deja una acera de unos ocho metros y rellena el resto con una manzana de color teja. Esas manzanas van marcadas `generated: true` en el JSON, para no confundirlas con un edificio medido. Donde OSM sí trae un edificio (el norte de la ciudad, la catedral, el Santiago Plaza), se usa el contorno real y no se tapa con el relleno.

Los parques y el río también vienen del mapa. Varios son «multipolígonos»: un parque hecho de varios tramos que hay que pegar. El Parque de Bolívar, La Isleta y el río La Vieja son de esos. El río se ve ancho porque así está dibujado el cauce; el puente es el único sitio por donde se cruza.

Una vista de ese horneado está en `media/mapa-horneado.png`.

## 12:27 a. m. — Andrés pidió el Santiago Plaza, a mitad del trabajo

A esta hora, con el mapa ya horneado y el juego todavía sin pantalla, Andrés pidió el centro comercial **Santiago Plaza**: poder caminar la fachada y el parqueadero, entrar, y que el último momento sea el auditorio donde probablemente será la charla.

Qué se comprobó:

- En OpenStreetMap el edificio existe (way 126115897), con nombre «Santiago Plaza» y tipo centro comercial.
- La dirección pública es calle 14 # 11-19, Cartago.
- El centro del predio cae en 4.7425, −75.9160. El edificio mide unos 130 por 130 metros.
- Ya estaba dentro del mapa jugable, con más de 200 metros de margen hasta el borde sur. No hizo falta ampliar la descarga. Alrededor hay calle para dar la vuelta, y el horneado pinta unas rayas de parqueadero en el lote.

Lo que OSM no tiene es el interior. Nadie ha dibujado el auditorio. Entonces el auditorio es una sala original, pequeña y caminable: tarima de madera, cortinas, filas de sillas, alfombra roja en el centro, pantalla y un letrero de salida. No pretende ser el plano medido del centro comercial. Si más adelante hay una foto de la fachada o de una diapositiva, se suelta el archivo en `public/facades/` y el juego la usa. La pantalla, en concreto, lee `pantalla-charla.png`.

Ese pedido quedó como el sexto mandado: **«Llega a la charla a tiempo»**. Hay que llegar a la entrada, bajarse, cruzar el auditorio y pararse en la tarima antes de que se acabe el reloj.

## 10:05 a. m. — La sesión anterior se cortó; se retoma el juego

El mapa y la simulación (jugador, moto, carro, tráfico, peatones, tránsito y los seis mandados) ya estaban escritos, pero no había página, ni botones, ni la sala del auditorio, y nada estaba empujado al repositorio. Esta segunda tanda armó eso y lo fue guardando por partes, para no perderlo otra vez.

Cómo se juega, por dentro, en cristiano:

- A pie se camina con las flechas o con la palanca de la pantalla.
- Hay motos y carros parqueados. E, o el botón grande, monta y baja. Arriba acelera, los lados giran.
- Por las vías circulan otros carros y motos, y gente en la acera. Si los roza fuerte, se quejan y sube una estrella de tránsito. No hay balas: la patrulla lo alcanza y le cobra $ 10.000.
- El minimapa, el dinero, el reloj y una flecha amarilla dicen a dónde ir.
- En el celular aparecen la palanca y los botones Bocina y Acción. En el computador basta el teclado.

Los seis mandados, en orden:

1. Pandebono caliente, de San Jorge a la Casa del Virrey. Se puede ir a pie.
2. Cholado de la galería hasta la Plaza de Bolívar. Conviene la moto.
3. Llevar a doña Maruja (personaje inventado) de la Alcaldía a la Casa del Virrey.
4. Carrera contra la moto rayada hasta el Puente del río La Vieja.
5. El retén: pasar despacio, o volárselo y esconderse en el Parque La Isleta.
6. Llega a la charla a tiempo, en el auditorio del Santiago Plaza.

Si un mandado largo lo agarra a pie y no hay moto cerca, el juego le deja una al lado. La ciudad mide de verdad (unos 3,3 por 2,7 kilómetros) y a pie un cholado se derrite.

## 10:10 a. m. — Qué se vio al jugarlo, y cómo se corrigió

Se jugó la historia de principio a fin, con teclado, en una ventana de computador, y también se abrió en un celular simulado de 390 por 844 pixeles. Las capturas quedaron en `media/capturas/` (menú, calle, moto, puente, fachada del Santiago Plaza, auditorio, tarima y celular) y hay un video corto de quince segundos, `media/capturas/juego.webm`.

Lo que salió bien a la primera: el menú, caminar por la plaza, montar la moto (el tablero marcó la velocidad), entregar el pandebono, ganar la carrera en el puente, pasar el retén quieto, ver la fachada del Santiago Plaza con el letrero ENTRADA y las rayas del parqueadero, entrar al auditorio y completar la charla en la tarima. El dinero final, $ 133.000, cuadra con la suma de los premios. La consola del navegador no mostró errores.

Lo que se corrigió al verlo:

- El nombre de cada lugar se dibujaba dos veces, uno encima del otro. El aviso de la fachada ahora es solo un dibujo (ventanas y puerta); el nombre va una sola vez, debajo.
- Entre las baldosas del mapa se veía una línea. Cada baldosa se solapa dos pixeles con la vecina.
- En el celular el crédito del mapa tapaba el botón de mandados. Se bajó el crédito y se separó del minimapa.
- Para la prueba automática, la moto «de cortesía» no está donde decía el archivo del mapa, porque el juego la acerca al jugador. La prueba pregunta dónde quedó de verdad.

## Créditos de los datos

Calles, río, parques y lugares: © colaboradores de OpenStreetMap, licencia ODbL.
https://www.openstreetmap.org/copyright

El juego no copia arte, música ni marcas de terceros. Los dibujos de la moto, el carro y la gente son figuras simples hechas en el código.

## 10:20 a. m. — Fase 2: realismo, en tres dimensiones

La versión de arriba (la 2D) se dejó intacta en su rama: ya está publicada. Esta fase vive en otra rama, `cursor/cartago-3d-2095`. El motor pasó de Phaser a Three.js. La cámara va detrás del personaje, como en una persecución. Los mandados, la moto, el carro, el tránsito y el auditorio del Santiago Plaza siguen igual. En el computador y el proyector se usa calidad alta (sombras más nítidas). En el celular, calidad baja. Hay un botón para cambiar, y otro para día y noche.

Qué se intentó para el suelo, y qué no se pudo:

- Los mosaicos 3D de Google no cubren Colombia, así que no sirven.
- Las fotos aéreas de Esri o Mapbox no se pueden incrustar en el juego.
- Se eligió la ortofoto del IGAC de Cartago, a 10 cm por pixel, licencia CC BY 4.0. El servicio es `orto76147cartago` en mapas2.igac.gov.co, coordenadas del origen nacional (EPSG:9377). La ficha del servicio sí respondió. La descarga de la imagen (`exportImage`), en baldosas chiquitas y con reintentos, se quedó callada: la conexión abre y no llega ni un byte. Por eso el suelo no es la foto aérea. Es un dibujo limpio hecho con las calles, parques y el río de OpenStreetMap, en baldosas WebP (`public/ground/`). En pantalla se dice con todas las letras. Si el IGAC vuelve a responder, esas baldosas se pueden reemplazar sin cambiar el juego.

Los edificios salen de las mismas huellas del mapa: las de verdad donde OpenStreetMap las tiene, y las manzanas de relleno en el centro, donde casi no hay edificios dibujados. Se levantan a una altura de uno a tres pisos (el centro es más bajo, colonial). La catedral y el Santiago Plaza son más altos. Los muros llevan ventanas y pañete; los techos, teja. Cuando lleguen las fotos, cada una va en `public/facades/<id>/fachada.jpg` y se pega en la cara que da a la calle. Hasta entonces el muro es genérico.

En esa primera pasada 3D los árboles, la moto y la gente eran figuras hechas en código. La luz era sol, sombra y niebla. El detalle de las licencias está en `CREDITS.md`.

## Fase 2b — otra pasada solo de imagen

Los mandados, las velocidades, el tránsito y el auditorio no se tocaron. Lo que cambió es cómo se ve.

- El cielo es un HDRI de Poly Haven (`kloofendal_43d_clear_puresky`, CC0). Ilumina la ciudad (IBL) y se ve de fondo. El tono es ACES. En calidad alta hay oclusión ambiental (SSAO) y, de noche, un bloom suave. En calidad baja eso se apaga: sombras más chicas, menos postes y sin pases extra, para que el teléfono aguante. La cámara de persecución quedó más baja.
- Las manzanas grandes ya no son un solo bloque con un techo plano. El borde se parte en lotes de ancho y altura distintos (uno a tres pisos), con un hueco entre casa y casa. El pañete usa la textura `plastered_wall` de Poly Haven, teñida en varios colores. Cada frente lleva ventanas con reja, puerta de madera, alero y, en algunos, balcón. El techo usa la teja `roof_tiles_14`. Por el centro hay letreros de café, pan, droguería, miscelánea, arepas, celulares y barbería.
- La Plaza de Bolívar tiene césped, andenes en cruz, un círculo central, bancas, palmas, árboles de hoja ancha, faroles y un monumento (pedestal y figura de bronce, sin retrato de una persona viva).
- Las calles llevan asfalto, andén, línea de carril, sardinel pintado en el suelo, faroles de Poly Haven (`street_lamp_01`), postes de luz y, en calidad alta, cables entre postes.
- Carros, taxi, bus (el modelo es un camión, hace de chiva) y la patrulla salen del Car Kit de Kenney, CC0. Se buscó un glTF fotorrealista de moto trail, de carro y de gente animada (Poly Haven no tiene vehículos; los paquetes de Quaternius en Google Drive estaban bloqueados por cupo; Mixamo pide cuenta). La moto es una trail armada en el juego: ruedas altas, tanque, asiento largo, escape y faro. La gente camina con un ciclo simple de brazos y piernas, también hecho aquí. Los árboles de Poly Haven pesan entre 60 y 200 MB el modelo completo (la versión «1k» igual trae esa malla), así que no se empaquetaron: palmas y copas son láminas pintadas, que se leen de lejos sin tumbar el celular.
- El suelo se volvió a hornear: tierra fuera de la calle, andenes, asfalto y la plaza. Sigue sin ser la ortofoto.

Se volvió a pedir la ortofoto del IGAC, esta vez en su sistema nativo (EPSG:9377, wkid 9377), con la extensión que dio el servicio (xmin 4664663, ymin 2067342, xmax 4688076, ymax 2090765) y imágenes de 256 y 128 píxeles. Las dos respuestas fueron HTTP 503, una página que dice que se acabó el tiempo de espera. No se insistió más: desde otras redes también se queda colgado. El suelo del juego no incluye esa foto.

Las capturas nuevas están en `media/capturas-3d/` (plaza, moto, calle, auditorio) y el video corto es `media/capturas-3d/juego.webm`.

Quedan ganchos para, más adelante, soltar un escaneo de puntos (un «gaussian splat») de tres o cuatro lugares. La carpeta es `public/splats/` y el código está en `src/game3d/splats.ts`. Hoy el gancho existe y no carga el visor, para no sumar otra librería a la charla.
