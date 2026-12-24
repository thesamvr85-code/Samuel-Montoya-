#include "lia_engine.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#ifndef M_PI_2
#define M_PI_2 1.5707963267948966f
#endif

static const char *LVL[3][4]={
  {"####","####","####","####"},
  {"##..",".#..",".#..","...."},
  {"....","....","..M.","...."}
};
static int topz(const LiaWorld *w,int x,int y){ for(int z=w->d-1;z>=0;z--) if(lia_world_get(w,x,y,z)) return z; return -1; }

int main(int argc,char**argv){
    int shot=(argc>1 && strcmp(argv[1],"shot")==0);
    LiaEngine e; LiaConfig c={ shot?480:132, shot?480:62, 24, "Tower of Eon" };
    if(!lia_init(&e,&c)) return 1;
    LiaWorld *w=lia_world_new(4,4,3);
    for(int z=0;z<3;z++) for(int y=0;y<4;y++) for(int x=0;x<4;x++){
        char ch=LVL[z][y][x]; lia_world_set(w,x,y,z, ch=='#'?1:(ch=='M'?2:0));
    }
    LiaView v; v.robot.x=0; v.robot.y=0; v.robot.z=topz(w,0,0); v.yaw=0;
    float yaw_target=0; int yaw_step=0, won=0;

    if(shot){ v.yaw=0.65f; lia_render(&e,w,&v); lia_save_bmp(&e,"tower_of_eon.bmp");
        printf("Captura: tower_of_eon.bmp\n"); lia_shutdown(&e); lia_world_free(w); return 0; }

    lia_input_init(); printf("\x1b[2J");
    while(lia_should_run(&e)){
        lia_begin_frame(&e);
        int k; while((k=lia_input_poll())){
            if(k==LIA_K_X) e.running=false;
            else if(k==LIA_K_Q){ yaw_step=(yaw_step+3)&3; yaw_target-=(float)M_PI_2; }
            else if(k==LIA_K_E){ yaw_step=(yaw_step+1)&3; yaw_target+=(float)M_PI_2; }
            else if(k==LIA_K_R && won){ v.robot.x=0;v.robot.y=0;v.robot.z=topz(w,0,0); won=0; }
            else if(!won){
                int dx=0,dy=0;
                if(k==LIA_K_W) dy=-1; else if(k==LIA_K_S) dy=1;
                else if(k==LIA_K_A) dx=-1; else if(k==LIA_K_D) dx=1; else continue;
                int mx=dx,my=dy,t; for(int i=0;i<(yaw_step&3);i++){ t=mx; mx=my; my=-t; }
                int nx=v.robot.x+mx, ny=v.robot.y+my, nz=topz(w,nx,ny);
                if(nz>=0 && abs(nz-v.robot.z)<=1){
                    v.robot.x=nx; v.robot.y=ny; v.robot.z=nz;
                    if(lia_world_get(w,nx,ny,nz)==2) won=1;
                }
            }
        }
        v.yaw += (yaw_target-v.yaw)*(float)(e.delta_time*10);
        lia_render(&e,w,&v);
        printf("\x1b[H\x1b[38;2;0;229;255mLIA FORGE | %s\x1b[0m | WASD mover q/e rotar x salir\n", e.config.title);
        if(won) printf("\x1b[38;2;184;115;51m*** EON LLEGO A LA META *** R reinicia\n\x1b[0m");
        lia_present(&e);
        lia_end_frame(&e);
    }
    lia_input_shutdown(); lia_shutdown(&e); lia_world_free(w);
    printf("LIA FORGE: apagado limpio.\n");
    return 0;
}
