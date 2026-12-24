#include "lia_engine.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <time.h>
#include <termios.h>
#include <unistd.h>

#define MAXF 4096
typedef struct { float d, px[4], py[4]; uint8_t r, g, b, a; } Face;
static Face F[MAXF]; static int nf = 0;
static uint8_t *fb = NULL; static int W, H;
static float TILE, OX, OY, cur_yaw = 0;
static double t_last = 0;

static double now_sec(void){ struct timespec ts; clock_gettime(CLOCK_MONOTONIC,&ts); return ts.tv_sec + ts.tv_nsec/1e9; }

/* ---- Core ---- */
bool lia_init(LiaEngine *e, const LiaConfig *c){
    e->config = *c; e->running = true;
    e->delta_time = 0; e->total_time = 0; e->frame_count = 0; e->fps = 0;
    W = c->width; H = c->height;
    TILE = (W > 200) ? 44.0f : 6.6f;
    OX = W * 0.5f; OY = H * 0.60f;
    fb = malloc((size_t)W * H * 3);
    t_last = now_sec();
    return fb != NULL;
}
void lia_shutdown(LiaEngine *e){ free(fb); fb = NULL; e->running = false; }
bool lia_should_run(const LiaEngine *e){ return e->running; }
void lia_begin_frame(LiaEngine *e){
    double t = now_sec(); e->delta_time = t - t_last;
    if (e->delta_time > 0.25) e->delta_time = 0.25;
    t_last = t; e->total_time += e->delta_time;
}
void lia_end_frame(LiaEngine *e){
    e->frame_count++;
    if (e->delta_time > 0) e->fps = e->fps*0.9f + (float)(1.0/e->delta_time)*0.1f;
    double left = 1.0/e->config.target_fps - (now_sec() - t_last);
    if (left > 0){ struct timespec ts; ts.tv_sec=0; ts.tv_nsec=(long)(left*1e9); nanosleep(&ts,NULL); }
}

/* ---- Mundo ---- */
LiaWorld *lia_world_new(int w,int h,int d){
    LiaWorld *wld = malloc(sizeof(LiaWorld));
    wld->w=w; wld->h=h; wld->d=d; wld->b=calloc((size_t)w*h*d,1);
    return wld;
}
void lia_world_free(LiaWorld *w){ free(w->b); free(w); }
void lia_world_set(LiaWorld *w,int x,int y,int z,uint8_t v){
    if(x<0||y<0||z<0||x>=w->w||y>=w->h||z>=w->d) return;
    w->b[(z*w->h + y)*w->w + x] = v;
}
uint8_t lia_world_get(const LiaWorld *w,int x,int y,int z){
    if(x<0||y<0||z<0||x>=w->w||y>=w->h||z>=w->d) return 0;
    return w->b[(z*w->h + y)*w->w + x];
}

/* ---- Render interno ---- */
static void clear_fb(void){
    for(int y=0;y<H;y++){ float t=(float)y/H;
        uint8_t r=(uint8_t)(236-46*t), g=(uint8_t)(240-40*t), b=(uint8_t)(246-32*t);
        for(int x=0;x<W;x++){ uint8_t*o=&fb[(y*W+x)*3]; o[0]=r;o[1]=g;o[2]=b; } }
}
static void blend(int x,int y,uint8_t r,uint8_t g,uint8_t b,uint8_t a){
    if(x<0||y<0||x>=W||y>=H) return;
    uint8_t*o=&fb[(y*W+x)*3]; float al=a/255.0f;
    o[0]=(uint8_t)(o[0]*(1-al)+r*al); o[1]=(uint8_t)(o[1]*(1-al)+g*al); o[2]=(uint8_t)(o[2]*(1-al)+b*al);
}
static void fill_quad(float X[4],float Y[4],uint8_t r,uint8_t g,uint8_t b,uint8_t a){
    float yn=1e9,yx=-1e9; for(int i=0;i<4;i++){ if(Y[i]<yn)yn=Y[i]; if(Y[i]>yx)yx=Y[i]; }
    int y0=(int)floorf(yn), y1=(int)ceilf(yx); if(y0<0)y0=0; if(y1>H-1)y1=H-1;
    for(int y=y0;y<=y1;y++){ float yc=y+0.5f, xs[4]; int n=0;
        for(int e=0;e<4;e++){ float ax=X[e],ay=Y[e],bx=X[(e+1)&3],by=Y[(e+1)&3];
            if((ay<=yc&&by>yc)||(by<=yc&&ay>yc)){ float t=(yc-ay)/(by-ay); xs[n++]=ax+t*(bx-ax); } }
        if(n>=2){ for(int i=1;i<n;i++){ float v=xs[i]; int j=i-1; while(j>=0&&xs[j]>v){xs[j+1]=xs[j];j--;} xs[j+1]=v; }
            for(int i=0;i+1<n;i+=2){ int xa=(int)floorf(xs[i]), xb=(int)ceilf(xs[i+1]);
                for(int x=xa;x<xb;x++) blend(x,y,r,g,b,a); } } }
}
static void proj(float x,float y,float z,float*sx,float*sy){
    float c=cosf(cur_yaw), s=sinf(cur_yaw), rx=x*c-y*s, ry=x*s+y*c;
    *sx=OX+(rx-ry)*TILE*0.86f; *sy=OY+(rx+ry)*TILE*0.43f - z*TILE*0.92f;
}
static float depth(float x,float y,float z){
    float c=cosf(cur_yaw), s=sinf(cur_yaw); return (x*c-y*s)+(x*s+y*c)+z;
}
static void add_face(float p[4][3],uint8_t r,uint8_t g,uint8_t b,uint8_t a){
    if(nf>=MAXF) return; Face*f=&F[nf]; float cx=0,cy=0,cz=0;
    for(int i=0;i<4;i++){ proj(p[i][0],p[i][1],p[i][2],&f->px[i],&f->py[i]); cx+=p[i][0];cy+=p[i][1];cz+=p[i][2]; }
    f->d=depth(cx/4,cy/4,cz/4); f->r=r;f->g=g;f->b=b;f->a=a; nf++;
}
static uint8_t sh(uint8_t v,float f){ int r=(int)(v*f); if(r>255)r=255; return (uint8_t)r; }
static void draw_cube(float x,float y,float z,float s,uint8_t R,uint8_t G,uint8_t B){
    float x1=x+s,y1=y+s,z1=z+s;
    float t[4][3]={{x,y,z1},{x1,y,z1},{x1,y1,z1},{x,y1,z1}};
    float px[4][3]={{x1,y,z},{x1,y1,z},{x1,y1,z1},{x1,y,z1}};
    float py[4][3]={{x,y,z},{x,y1,z},{x,y1,z1},{x,y,z1}};
    float qy[4][3]={{x,y1,z},{x1,y1,z},{x1,y1,z1},{x,y1,z1}};
    float qn[4][3]={{x,y,z},{x1,y,z},{x1,y,z1},{x,y,z1}};
    float bt[4][3]={{x,y,z},{x1,y,z},{x1,y1,z},{x,y1,z}};
    add_face(t,sh(R,1.12f),sh(G,1.12f),sh(B,1.12f),255);
    add_face(px,sh(R,0.86f),sh(G,0.86f),sh(B,0.86f),255);
    add_face(py,sh(R,0.80f),sh(G,0.80f),sh(B,0.80f),255);
    add_face(qy,sh(R,0.70f),sh(G,0.70f),sh(B,0.70f),255);
    add_face(qn,sh(R,0.62f),sh(G,0.62f),sh(B,0.62f),255);
    add_face(bt,sh(R,0.45f),sh(G,0.45f),sh(B,0.45f),255);
}
static int cmpf(const void*a,const void*b){ float da=((const Face*)a)->d, db=((const Face*)b)->d; return da<db?-1:(da>db?1:0); }

void lia_render(LiaEngine *e, const LiaWorld *w, const LiaView *v){
    (void)e; nf=0; cur_yaw=v->yaw; clear_fb();
    for(int y=0;y<w->h;y++) for(int x=0;x<w->w;x++){
        int top=-1; for(int z=w->d-1;z>=0;z--) if(lia_world_get(w,x,y,z)){ top=z; break; }
        if(top<0) continue;
        float s[4][3]={{x+0.06f,y+0.06f,0.02f},{x+0.94f,y+0.06f,0.02f},{x+0.94f,y+0.94f,0.02f},{x+0.06f,y+0.94f,0.02f}};
        add_face(s,70,70,86,46); F[nf-1].d-=1000;
    }
    for(int z=0;z<w->d;z++) for(int y=0;y<w->h;y++) for(int x=0;x<w->w;x++){
        uint8_t c=lia_world_get(w,x,y,z); if(!c) continue;
        draw_cube(x,y,z,1.0f,206,204,210);
        if(c==2){
            float z1=z+1.0f, cx=x+0.5f, cy=y+0.5f;
            float tp[4][3]={{x+0.3f,y+0.3f,z1+0.01f},{x+0.7f,y+0.3f,z1+0.01f},{x+0.7f,y+0.7f,z1+0.01f},{x+0.3f,y+0.7f,z1+0.01f}};
            float b1[4][3]={{cx-0.06f,cy,z1},{cx+0.06f,cy,z1},{cx+0.06f,cy,z1+2.2f},{cx-0.06f,cy,z1+2.2f}};
            float b2[4][3]={{cx,cy-0.06f,z1},{cx,cy+0.06f,z1},{cx,cy+0.06f,z1+2.2f},{cx,cy-0.06f,z1+2.2f}};
            add_face(tp,225,45,55,255); add_face(b1,255,70,80,110); add_face(b2,255,70,80,110);
        }
    }
    {
        float bx=v->robot.x+0.25f, by=v->robot.y+0.25f, bz=v->robot.z+0.18f, bs=0.5f;
        draw_cube(bx,by,bz,bs,242,242,246);
        draw_cube(v->robot.x+0.30f,v->robot.y+0.30f,v->robot.z+0.02f,0.40f,235,180,60);
        float c=cosf(cur_yaw), s=sinf(cur_yaw);
        float nx[4][2]={{c,s},{-s,c},{-c,-s},{s,-c}}; int best=0; float bd=-1e9f;
        for(int i=0;i<4;i++){ float d=nx[i][0]+nx[i][1]; if(d>bd){bd=d;best=i;} }
        float x1=bx+bs,y1=by+bs,z0=bz+bs*0.42f,z1=bz+bs*0.78f; float vv[4][3];
        if(best==0){ vv[0][0]=x1+0.01f;vv[0][1]=by+bs*0.15f;vv[0][2]=z0; vv[1][0]=x1+0.01f;vv[1][1]=by+bs*0.85f;vv[1][2]=z0; vv[2][0]=x1+0.01f;vv[2][1]=by+bs*0.85f;vv[2][2]=z1; vv[3][0]=x1+0.01f;vv[3][1]=by+bs*0.15f;vv[3][2]=z1; }
        else if(best==1){ vv[0][0]=bx+bs*0.15f;vv[0][1]=y1+0.01f;vv[0][2]=z0; vv[1][0]=bx+bs*0.85f;vv[1][1]=y1+0.01f;vv[1][2]=z0; vv[2][0]=bx+bs*0.85f;vv[2][1]=y1+0.01f;vv[2][2]=z1; vv[3][0]=bx+bs*0.15f;vv[3][1]=y1+0.01f;vv[3][2]=z1; }
        else if(best==2){ vv[0][0]=bx-0.01f;vv[0][1]=by+bs*0.15f;vv[0][2]=z0; vv[1][0]=bx-0.01f;vv[1][1]=by+bs*0.85f;vv[1][2]=z0; vv[2][0]=bx-0.01f;vv[2][1]=by+bs*0.85f;vv[2][2]=z1; vv[3][0]=bx-0.01f;vv[3][1]=by+bs*0.15f;vv[3][2]=z1; }
        else { vv[0][0]=bx+bs*0.15f;vv[0][1]=by-0.01f;vv[0][2]=z0; vv[1][0]=bx+bs*0.85f;vv[1][1]=by-0.01f;vv[1][2]=z0; vv[2][0]=bx+bs*0.85f;vv[2][1]=by-0.01f;vv[2][2]=z1; vv[3][0]=bx+bs*0.15f;vv[3][1]=by-0.01f;vv[3][2]=z1; }
        add_face(vv,32,32,40,255);
    }
    qsort(F,nf,sizeof(Face),cmpf);
    for(int i=0;i<nf;i++) fill_quad(F[i].px,F[i].py,F[i].r,F[i].g,F[i].b,F[i].a);
}
void lia_present(LiaEngine *e){
    for(int cy=0;cy<H/2;cy++){
        for(int cx=0;cx<W;cx++){
            uint8_t *tp=&fb[(cy*2)*W*3+cx*3], *bp=&fb[(cy*2+1)*W*3+cx*3];
            printf("\x1b[38;2;%u;%u;%um\x1b[48;2;%u;%u;%um\xe2\x96\x80",tp[0],tp[1],tp[2],bp[0],bp[1],bp[2]);
        }
        printf("\x1b[0m\n");
    }
}
bool lia_save_bmp(LiaEngine *e,const char*p){
    (void)e; FILE*f=fopen(p,"wb"); if(!f) return false;
    int pad=(4-(W*3)%4)%4, sz=54+(W*3+pad)*H;
    uint8_t h[54]; memset(h,0,54);
    h[0]='B';h[1]='M'; h[2]=sz&255;h[3]=(sz>>8)&255; h[4]=(sz>>16)&255;h[5]=(sz>>24)&255;
    h[10]=54; h[14]=40; h[18]=W&255;h[19]=(W>>8)&255; h[22]=H&255;h[23]=(H>>8)&255;
    h[26]=1; h[28]=24; h[34]=(sz-54)&255;h[35]=((sz-54)>>8)&255;h[36]=((sz-54)>>16)&255;h[37]=((sz-54)>>24)&255;
    fwrite(h,1,54,f);
    uint8_t z[4]={0,0,0,0};
    for(int y=H-1;y>=0;y--){ for(int x=0;x<W;x++){ uint8_t*o=&fb[(y*W+x)*3]; uint8_t bgr[3]={o[2],o[1],o[0]}; fwrite(bgr,1,3,f); } fwrite(z,1,pad,f); }
    fclose(f); return true;
}
const uint8_t *lia_pixels(LiaEngine *e){ (void)e; return fb; }
const uint8_t *lia_framebuffer(const LiaEngine *e){ (void)e; return fb; }

/* ---- Input ---- */
static struct termios t_old; static unsigned char qb[64]; static int qn=0, qi=0;
bool lia_input_init(void){
    tcgetattr(0,&t_old); struct termios t=t_old; cfmakeraw(&t);
    t.c_cc[VMIN]=0; t.c_cc[VTIME]=0; tcsetattr(0,TCSANOW,&t);
    printf("\x1b[?25l"); return true;
}
void lia_input_shutdown(void){ tcsetattr(0,TCSANOW,&t_old); printf("\x1b[?25h\x1b[0m\n"); }
int lia_input_poll(void){
    for(;;){
        if(qi>=qn){ qn=read(0,qb,sizeof(qb)); qi=0; if(qn<=0) return 0; }
        unsigned char c=qb[qi++];
        switch(c){
            case 'w': case 'W': return LIA_K_W;
            case 'a': case 'A': return LIA_K_A;
            case 's': case 'S': return LIA_K_S;
            case 'd': case 'D': return LIA_K_D;
            case 'q': case 'Q': return LIA_K_Q;
            case 'e': case 'E': return LIA_K_E;
            case 'r': case 'R': return LIA_K_R;
            case 'x': case 'X': case 3: return LIA_K_X;
            default: continue;
        }
    }
}
