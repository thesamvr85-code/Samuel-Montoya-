# LIA FORGE
Herramienta oficial para compilar y probar juegos del LIA EON ENGINE.

## Requisitos
cc (clang/gcc), make, bash, termios (Linux/Termux).

## Build
    make all          # compila libliaeon.a + todos los juegos
    chmod +x lia

## Uso
    ./lia new mi_juego
    ./lia run tower_of_eon
    ./lia shot tower_of_eon   # genera BMP 480x480

## Lia Glass
    python3 server.py

Abre http://127.0.0.1:8080. La interfaz permite listar y editar juegos, compilar, generar capturas BMP y crear juegos nuevos. El servidor usa solamente Python 3 estándar y escucha en loopback.

## Android

El runner usa la librería compartida `liaeon` (`libliaeon.so`) y el contrato JNI `init`, `key`, `step`, `grab`, `won` y `shutdown`. La compilación Android está limitada a `arm64-v8a` y conserva la alineación de página de 16 KB.

## Git
    git init && git add -A && git commit -m "LIA FORGE F1: motor como libreria + CLI"
