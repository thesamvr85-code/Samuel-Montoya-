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

## Git
    git init && git add -A && git commit -m "LIA FORGE F1: motor como libreria + CLI"
