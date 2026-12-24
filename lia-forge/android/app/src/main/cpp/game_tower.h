#ifndef GAME_TOWER_H
#define GAME_TOWER_H

#include "lia_engine.h"

void game_start(LiaEngine *e);
void game_key(int k);
void game_update(float delta_time);
int game_won(void);
void game_render(LiaEngine *e);
void game_shutdown(void);

#endif
