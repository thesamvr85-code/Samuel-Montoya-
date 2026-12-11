# LiaCraft

Juego voxel estilo Minecraft con estética low-poly inspirada en el robot LiaBot, optimizado para Android de gama baja. Construido con Three.js + Capacitor.

## Características

- **Motor**: Three.js con `InstancedMesh` para todos los bloques, sistema de chunks 16×16, niebla y frustum culling.
- **Mundo**: Isla fija de 100×100 bloques con biomas (montaña de piedra con nieve, llanura de tierra/madera, bordes de arena/agua). Construcción flotante hasta 256×256.
- **Controles móviles**: Joystick virtual izquierdo, deslizar en la zona derecha para rotar cámara, botones de saltar y volar.
- **Hotbar**: Tierra, Piedra, Madera, Cobre, Vidrio, Silicio, Antorcha, TNT, Motor + fila de componentes (Repetidor, Pantalla, Microchip).
- **Interacción**: Toque corto coloca bloque, mantener presionado rompe (suma al inventario).
- **Electrónica por ticks (10 Hz)**: Antorchas generan energía, el cobre la transmite iluminándose, los repetidores retrasan 1 tick, las pantallas se encienden en cian, los motores giran y la TNT explota. Permite construir compuertas AND, OR y NOT.
- **Mesa de trabajo**: Crisol (fundir cobre/arena), Ensamblaje (microchips y pantallas), Herramientas (cables, antorchas, repetidores, TNT, motores).

## Desarrollo web

```bash
npm install
npm run dev
```

## Compilar APK

```bash
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
```

El APK se genera en `android/app/build/outputs/apk/debug/app-debug.apk`.

## CI/CD

El workflow `.github/workflows/build-apk.yml` compila automáticamente el APK en cada push a `main` y lo publica como artifact descargable (y como Release en tags `v*`).

## Controles de escritorio (pruebas)

- WASD mover, Space saltar, F volar, E mesa de trabajo
- Arrastrar ratón para mirar, clic izquierdo coloca, clic derecho rompe
- Teclas 1-9 para la hotbar
