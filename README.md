# World of Paint

Graffiti libre en 3D, en el navegador. Eliges lata, boquilla y muro, y pintas.

- **Cuatro escenarios enteros para pintar**: una estación de metro, una valla en una azotea, una cancha de barrio con su calle y su camión de trasteos, y una casa abandonada con patio.
- **748 tonos y 19 boquillas**: la distancia de la lata cambia el grosor, la carga y la niebla de cada línea.
- **Trazo continuo**: la pintura se proyecta desde la vista, así que una misma línea cruza paredes, esquinas y objetos sin cortarse.
- **Cristales por las dos caras**: lo que pintas en una ventanilla se ve al revés desde el otro lado, y al vagón se puede entrar.
- **La lata siempre en la mano**: se acerca al muro al pintar y vuelve sola al reposo.
- **Stencils de cartón**: tiras de máscara con el grosor que quieras, plantillas, texto o tu propia imagen, que se recorta sola. El cartón se desenrolla, se pega con cinta, se pinta encima y se retira cuando quieras.
- **Latas recientes** siempre a la vista y en una rueda rápida (`G`).
- Los muros se guardan solos en el navegador y se exportan como foto.

## Controles

| Tecla | Acción |
| --- | --- |
| Clic | Pintar |
| Clic derecho | Mirar |
| `W A S D` · `Q E` | Moverse · bajar y subir |
| Rueda | Distancia de la lata |
| `Espacio` | Cambiar entre handstyle y cámara fija |
| `Tab` · `C` · `B` | Latas · boquillas · lata negra |
| `G` | Rueda de latas recientes (un toque: la lata anterior) |
| `N` | Modo stencil |
| `L` · `Z` · `Mayús + Z` | Siguiente capa · quitar el último cartón · quitarlos todos |
| `Ctrl + Z` · `Ctrl + Y` | Deshacer · rehacer |

La ayuda completa está dentro del juego.

## Abrirlo en tu equipo

No hay que compilar nada. Sirve la carpeta con cualquier servidor estático:

```
npx serve -l 5181
```

y abre `http://localhost:5181`.

## Publicarlo

En GitHub, *Settings → Pages → Deploy from a branch → main / root*. El archivo `.nojekyll` ya está incluido. Todas las rutas son relativas, así que funciona igual en un subdirectorio, en un dominio propio o en cualquier otro alojamiento estático.

Si la dirección cambia, hay que actualizarla en dos sitios: `og:image` en `index.html` y `WORLD_OF_PAINT` en el portafolio (`projects/proyecto1/index2.html`).

## Cómo está hecho

Three.js y GLSL, sin framework. Los escenarios están modelados en Blender, con la luz horneada en Cycles.

| Carpeta | Qué hay |
| --- | --- |
| `paint/main.js` | Bucle, cámara, controles y puntería |
| `paint/spray.js` | El spray: gotas, niebla, chorreo y mascarillas |
| `paint/world.js` · `scenes.js` | Carga de escenarios y dónde se puede pintar |
| `paint/hand.js` | La mano y la lata en primera persona |
| `paint/cards.js` · `cut.js` | Los cartones y el modo stencil |
| `paint/stencil.js` | De una imagen a un stencil recortable |
| `paint/ui.js` | La interfaz |
| `paint/assets` · `designs` | Modelos, texturas y diseños |

Hecho por Juan Pablo Chaves.
