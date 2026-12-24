#ifndef LIA_ENGINE_H
#define LIA_ENGINE_H
#include <stdint.h>
#include <stdbool.h>

typedef struct { int width, height, target_fps; const char *title; } LiaConfig;
typedef struct {
    LiaConfig config;
    bool running;
    double delta_time, total_time;
    uint64_t frame_count;
    float fps;
} LiaEngine;

typedef struct { int w, h, d; uint8_t *b; } LiaWorld;   /* 0 vacio, 1 solido, 2 meta */
typedef struct { int x, y, z; } LiaPos;
typedef struct { LiaPos robot; float yaw; } LiaView;

/* Core */
bool lia_init(LiaEngine *e, const LiaConfig *c);
void lia_shutdown(LiaEngine *e);
bool lia_should_run(const LiaEngine *e);
void lia_begin_frame(LiaEngine *e);
void lia_end_frame(LiaEngine *e);

/* Mundo */
LiaWorld *lia_world_new(int w, int h, int d);
void lia_world_free(LiaWorld *w);
void lia_world_set(LiaWorld *w, int x, int y, int z, uint8_t v);
uint8_t lia_world_get(const LiaWorld *w, int x, int y, int z);

/* Render (isometrico por software, estilo Mekorama) */
void lia_render(LiaEngine *e, const LiaWorld *w, const LiaView *v);
void lia_present(LiaEngine *e);                 /* vuelca a terminal ANSI */
bool lia_save_bmp(LiaEngine *e, const char *p); /* captura a imagen BMP */
const uint8_t *lia_pixels(LiaEngine *e);
const uint8_t *lia_framebuffer(const LiaEngine *e); /* acceso directo al framebuffer RGB888 (JNI) */

/* Input */
enum { LIA_K_W = 1, LIA_K_A, LIA_K_S, LIA_K_D, LIA_K_Q, LIA_K_E, LIA_K_R, LIA_K_X };
bool lia_input_init(void);
void lia_input_shutdown(void);
int lia_input_poll(void);   /* devuelve un codigo de tecla o 0 */
#endif
