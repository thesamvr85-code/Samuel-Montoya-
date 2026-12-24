CC ?= cc
CFLAGS ?= -O2 -Iengine/include
GAMES := $(notdir $(wildcard games/*))

all: lib $(addprefix build/,$(GAMES))

lib: build/libliaeon.a

build/libliaeon.a: engine/src/engine.c engine/include/lia_engine.h
	@mkdir -p build
	$(CC) $(CFLAGS) -c engine/src/engine.c -o build/engine.o
	ar rcs build/libliaeon.a build/engine.o

build/%: games/%/main.c build/libliaeon.a
	@mkdir -p build
	$(CC) $(CFLAGS) $< -o $@ build/libliaeon.a -lm

clean:
	rm -rf build
