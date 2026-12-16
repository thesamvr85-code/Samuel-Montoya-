# EL DOBLE — Animación web (estilo TikTok educativo)

Animación plana 2D de ~67 segundos sobre el interés compuesto llevado al absurdo,
basada en el guion de "¿Qué pasaría si cada día ganaras el doble?". Cero dependencias:
HTML + CSS + JS puro, sin fuentes ni imágenes externas.

## Estilo

- Fondo casi negro `#0A0A0F` con textura de puntos (halftone) en movimiento lento.
- Formas sólidas simples (SVG plano), colores saturados (verde dinero, dorado, cian).
- Tipografía blanca grande y limpia, cifras protagonistas.
- Movimientos suaves y mínimos (fade, pop, bob, parpadeo).

## Cómo reproducir

Abre `index.html` directamente en el navegador, o sirve la carpeta:

```bash
npx serve .
# o
python3 -m http.server 8080
```

## Controles

| Control | Acción |
|---|---|
| ▶ / ❚❚ | Reproducir / pausar (también barra espaciadora) |
| ⟲ (o tecla R) | Reiniciar |
| 🔊 / 🔇 | Activar / silenciar narración TTS en español (voz del navegador) |
| ⛶ | Pantalla completa |
| Barra de progreso | Clic para saltar a cualquier punto |

La voz narradora usa la API `SpeechSynthesis` del navegador con `lang: es-ES`.
Si el sistema no tiene voz en español instalada, la narración se silencia pero los
subtítulos siempre aparecen sincronizados.

## Estructura de escenas (67 s)

| # | Escena | Tiempo | Contenido |
|---|---|---|---|
| 1 | hook | 0–7 | Protagonista en fondo negro + pregunta inicial |
| 2 | firstDays | 7–16 | Día 1: $50 → Día 2: $100 → Día 3: $200 |
| 3 | yearMontage | 16–25 | Duplicación acelerada hasta el día 365 + pila de billetes |
| 4 | yearTotal | 25–34 | "188" + 109 ceros apareciendo en cadena; comparación con el dinero mundial |
| 5 | twoYears | 34–43 | Calculadora desbordada (ERROR) + compra de planetas |
| 6 | hundredYears | 43–52 | Exponente 10^n escalando hasta 10^10989 + generaciones humanas desvaneciéndose |
| 7 | overwhelmed | 52–60 | Personaje diminuto frente a montañas de monedas, expresión vacía |
| 8 | final | 60–67 | Pantalla negra: número final y la pregunta de cierre |

Las cifras grandes se calculan de verdad con `BigInt` en `js/scenes.js`
(`YEAR2 = 50·2⁷²⁹`, `YEAR100 = 50·2³⁶⁵⁰⁰`), no son texto fijo.

## Cómo grabar el video

1. Abre la animación en pantalla completa (botón ⛶).
2. Graba la pantalla con OBS Studio (vertical 1080×1920, 30 fps) o la grabadora del sistema.
3. Para doblar con voz humana, silencia el TTS (🔇) y graba el audio aparte con el guion de `js/scenes.js` (campo `line` de cada escena).

## Personalización rápida

- Tiempos y textos de cada escena: `SCENES` en `js/scenes.js`.
- Pasos de la duplicación acelerada: `MONTAGE_STEPS` en `js/scenes.js`.
- Duración total: constante `DURATION` en `js/app.js` (debe coincidir con el `end` de la última escena).
- Paleta de colores: variables CSS en `:root` en `css/style.css`.
