#include "game_tower.h"
#include <stdlib.h>
#include <math.h>
#ifndef M_PI_2
#define M_PI_2 1.5707963267948966f
#endif

static const char *LVL[3][4]={
  {"####","####","####","####"},
  {"##..",".#..",".#..","...."},
  {"....","....","..M.","...."}
};

static LiaWorld *w = NULL;
static LiaView v;
static float yaw_target = 0;
static int yaw_step = 0, won = 0;

static int topz(int x,int y){
    for(int z=w->d-1;z>=0;z--) if(lia_world_get(w,x,y,z)) return z;
    return -1;
}

void game_start(LiaEngine *e){
    (void)e;
    if(w) return;
    w=lia_world_new(4,4,3);
    for(int z=0;z<3;z++) for(int y=0;y<4;y++) for(int x=0;x<4;x++){
        char ch=LVL[z][y][x];
        lia_world_set(w,x,y,z, ch=='#'?1:(ch=='M'?2:0));
    }
    v.robot.x=0; v.robot.y=0; v.robot.z=topz(0,0); v.yaw=0;
    yaw_target=0; yaw_step=0; won=0;
}

void game_key(int k){
    if(!w) return;
    if(k==LIA_K_Q){ yaw_step=(yaw_step+3)&3; yaw_target-=(float)M_PI_2; }
    else if(k==LIA_K_E){ yaw_step=(yaw_step+1)&3; yaw_target+=(float)M_PI_2; }
    else if(k==LIA_K_R && won){ v.robot.x=0; v.robot.y=0; v.robot.z=topz(0,0); won=0; }
    else if(!won){
        int dx=0,dy=0;
        if(k==LIA_K_W) dy=-1;
        else if(k==LIA_K_S) dy=1;
        else if(k==LIA_K_A) dx=-1;
        else if(k==LIA_K_D) dx=1;
        else return;
        int mx=dx,my=dy,t;
        for(int i=0;i<(yaw_step&3);i++){ t=mx; mx=my; my=-t; }
        int nx=v.robot.x+mx, ny=v.robot.y+my, nz=topz(nx,ny);
        if(nz>=0 && abs(nz-v.robot.z)<=1){
            v.robot.x=nx; v.robot.y=ny; v.robot.z=nz;
            if(lia_world_get(w,nx,ny,nz)==2) won=1;
        }
    }
}

void game_update(float delta_time){
    v.yaw += (yaw_target-v.yaw)*(float)(delta_time*10);
}

int game_won(void){ return won; }

void game_render(LiaEngine *e){
    lia_render(e,w,&v);
}

void game_shutdown(void){
    if(w){ lia_world_free(w); w=NULL; }
}
