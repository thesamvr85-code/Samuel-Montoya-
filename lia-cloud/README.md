# Lía Cloud

App móvil/web para desarrolladores que usan IA: chat multi-modelo y **modo agente con dos IAs en equipo** — un modelo *Jefe* que planifica y da órdenes, y un modelo *Ejecutor* que trabaja solo con herramientas reales (archivos, consola JavaScript y acceso web) hasta cumplir la meta.

Compatible con: **Google Gemini** (familia Flash), **xAI Grok**, **DeepSeek**, **Qwen (DashScope)**, **OpenRouter** y cualquier servidor OpenAI-compatible personalizado.

## Características

- **Chat**: conversación con el modelo que elijas desde el selector superior, con historial persistente y render de código.
- **Modo Agente**: escribes UNA meta; el Jefe la divide en órdenes paso a paso, el Ejecutor las cumple con herramientas y el Jefe revisa los resultados hasta marcar la meta como completada.
- **Herramientas del Ejecutor**:
  - `write_file` / `read_file` / `list_files`: espacio de trabajo virtual persistente.
  - `run_js`: ejecución de JavaScript en sandbox (Web Worker aislado, timeout de 10 s, logs capturados).
  - `http_get`: descarga de páginas web (con fallbacks anti-CORS).
  - `finish`: termina la orden con un resumen.
- **Panel de actividad**: ves cada orden del Jefe (cian), cada acción del Ejecutor (naranja) y los resultados (gris) en tiempo real.
- **Archivos**: explorador con visor, copiar y descargar; consola integrada.
- **Ajustes**: API keys por proveedor (guardadas solo en tu dispositivo), selección de modelo para chat/Jefe/Ejecutor, modelos extra, temperatura, límites de ciclos e instrucciones personalizables para cada rol.

## Seguridad y privacidad

- Las API keys se guardan únicamente en el `localStorage` del dispositivo y viajan directas del navegador/app al proveedor.
- El `run_js` corre en un Web Worker sin acceso a red, DOM ni almacenamiento.

## Desarrollo web

```bash
cd lia-cloud
npm install
npm run dev
```

## Compilar APK

```bash
cd lia-cloud
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
```

El APK se genera en `android/app/build/outputs/apk/debug/app-debug.apk`.

## CI/CD

El workflow `.github/workflows/build-liacloud-apk.yml` compila el APK automáticamente en cada push que toque `lia-cloud/**` y lo publica como artifact `LiaCloud-debug-apk` (y en Releases en tags `v*`).

## Notas sobre CORS

Gemini y OpenRouter funcionan directos desde el navegador. Si algún proveedor bloquea CORS, enruta ese modelo a través de OpenRouter o usa el proveedor "Personalizado" apuntando a tu propio proxy OpenAI-compatible.
