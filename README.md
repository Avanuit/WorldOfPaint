<h1 align="center">World of Paint</h1>

<p align="center">Un barrio entero para pintar, sin salir del navegador.</p>

<p align="center">
  <a href="https://avanuit.github.io/WorldOfPaint/"><img src="piezas/avanuit-cancha-la-74.jpg" alt="Pieza AVANUIT en negro y rojo con burbujas naranjas, pintada en la medianera de la Cancha La 74" width="100%"></a>
</p>

<p align="center"><em>AVANUIT en la Cancha La 74, pintada dentro del juego.</em></p>

<h3 align="center"><a href="https://avanuit.github.io/WorldOfPaint/">Coge una lata y pinta</a></h3>

<p align="center">Es gratis, no hay que instalar nada ni crear cuenta. Funciona en el ordenador y en el móvil.</p>

---

## Elige tu muro

<table>
  <tr>
    <td width="50%"><img src="paint/assets/menu/metro-b.webp" alt="Vagón de metro con una pieza verde"><br><b>Estación de metro</b><br>El tren por fuera, por dentro y hasta los cristales.</td>
    <td width="50%"><img src="paint/assets/menu/valla-b.webp" alt="Valla en una azotea con dos bombas blancas sobre fondo rosa"><br><b>Valla publicitaria</b><br>Trece metros de panel blanco en una azotea, de noche.</td>
  </tr>
  <tr>
    <td><img src="paint/assets/menu/mural-a.webp" alt="Medianera vacía de la cancha"><br><b>Cancha La 74</b><br>La medianera, el taller, la tapia y el camión de trasteos.</td>
    <td><img src="paint/assets/menu/casa-b.webp" alt="Salón de una casa abandonada con una pieza gris y naranja"><br><b>Casa abandonada</b><br>Todas las habitaciones y un patio con tapias.</td>
  </tr>
</table>

No hay puntos, niveles ni reloj. Solo tú, la lata y la pared.

## Tu primera pieza en un minuto

1. Entra en un mapa y acércate a la pared con `W` `A` `S` `D`.
2. Mantén el clic para pintar. La **rueda** acerca o aleja la lata: cerca sale una línea fina y cargada, lejos sale niebla.
3. Abre las latas con `Tab` y las boquillas con `C`. Hay 748 tonos y 19 boquillas, y cada una pinta distinto.
4. Marca el contorno con `B`: saca el negro que estés usando y, si la vuelves a pulsar, te devuelve tu color.
5. ¿Un error? `Ctrl + Z`. Aquí nadie te está mirando.

El muro se guarda solo en tu navegador, así que puedes seguir otro día.

## Comparte lo que pintes

Cuando te guste cómo queda, pulsa `P`. El juego hace una foto en alta resolución de lo que estás viendo, sin menús ni mano por medio, y la puedes descargar o compartir desde ahí mismo.

**[Enseña tu pieza aquí](https://github.com/Avanuit/WorldOfPaint/issues/new?title=Mi%20pieza&body=Arrastra%20aqu%C3%AD%20la%20foto.%0A%0AMapa%3A%20%0ALatas%20y%20boquillas%20que%20us%C3%A9%3A%20)**: arrastra la foto, cuenta en qué mapa la hiciste y con qué latas. Da igual si es tu primer tag o un muro completo. También puedes ver [lo que han subido otros](https://github.com/Avanuit/WorldOfPaint/issues).

## Para ir más lejos

- **Stencils de cartón** (`N`). Usa una plantilla, escribe un texto o sube tu propia imagen y el juego la recorta en capas. El cartón se pega con cinta, se pinta encima y se retira.
- **Tus propios diseños.** Sube un boceto, ponlo translúcido sobre el muro y úsalo de guía.
- **Handstyle o cámara fija** (`Espacio`). Pinta moviendo el cuerpo, como en la calle, o con la vista quieta y el cursor.
- **Latas recientes** (`G`). Una rueda rápida para no volver al estante cada vez.

<details>
<summary><b>Todos los controles</b></summary>

| Tecla | Acción |
| --- | --- |
| Clic | Pintar |
| Clic derecho | Mirar |
| `W` `A` `S` `D` | Moverse |
| `Q` `E` | Bajar y subir |
| Rueda | Distancia de la lata |
| `Espacio` | Cambiar entre handstyle y cámara fija |
| `Tab` | Latas |
| `C` | Boquillas |
| `B` | El negro que estás usando, y vuelta a tu color |
| `G` | Rueda de latas recientes (un toque: la lata anterior) |
| `N` | Modo stencil |
| `L` | Siguiente capa del stencil |
| `Z`, `Mayús + Z` | Quitar el último cartón, quitarlos todos |
| `X` | Borrar |
| `P` | Foto |
| `Ctrl + Z`, `Ctrl + Y` | Deshacer, rehacer |

En el móvil se camina y se pinta con los dedos. La ayuda completa está dentro del juego.

</details>

<details>
<summary><b>Abrirlo en tu equipo y ver cómo está hecho</b></summary>

No hay que compilar nada. Descarga el repositorio, sirve la carpeta con cualquier servidor estático y abre `http://localhost:5181`:

```
npx serve -l 5181
```

Está hecho con Three.js y GLSL, sin framework. Los escenarios están modelados en Blender, con la luz horneada en Cycles.

| Archivo | Qué hay |
| --- | --- |
| `paint/menu.js` | El menú: un muro que se pinta con el cursor |
| `paint/main.js` | Bucle, cámara, controles y puntería |
| `paint/spray.js` | El spray: gotas, niebla, chorreo y mascarillas |
| `paint/world.js`, `scenes.js` | Carga de escenarios y dónde se puede pintar |
| `paint/hand.js` | La mano y la lata en primera persona |
| `paint/cards.js`, `cut.js` | Los cartones y el modo stencil |
| `paint/stencil.js` | De una imagen a un stencil recortable |
| `paint/ui.js` | La interfaz |
| `paint/assets`, `designs` | Modelos, texturas y diseños |

</details>

---

Hecho por Juan Pablo Chaves. Si pintas algo, [enséñalo](https://github.com/Avanuit/WorldOfPaint/issues/new?title=Mi%20pieza&body=Arrastra%20aqu%C3%AD%20la%20foto.%0A%0AMapa%3A%20%0ALatas%20y%20boquillas%20que%20us%C3%A9%3A%20).
