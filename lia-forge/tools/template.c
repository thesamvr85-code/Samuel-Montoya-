#include "lia_engine.h"
#include <stdio.h>
int main(void){
    LiaEngine e; LiaConfig c={100,50,24,"@NAME@"};
    if(!lia_init(&e,&c)) return 1;
    LiaWorld *w=lia_world_new(4,4,2);
    for(int y=0;y<4;y++) for(int x=0;x<4;x++) lia_world_set(w,x,y,0,1);
    LiaView v; v.robot.x=1; v.robot.y=1; v.robot.z=0; v.yaw=0.6f;
    lia_input_init(); printf("\x1b[2J");
    while(lia_should_run(&e)){
        lia_begin_frame(&e);
        int k; while((k=lia_input_poll())) if(k==LIA_K_X) e.running=false;
        lia_render(&e,w,&v);
        printf("\x1b[H\x1b[38;2;0;229;255mLIA FORGE | @NAME@\x1b[0m | x salir\n");
        lia_present(&e);
        lia_end_frame(&e);
    }
    lia_input_shutdown(); lia_shutdown(&e); lia_world_free(w);
    return 0;
}
