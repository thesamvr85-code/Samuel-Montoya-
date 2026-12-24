#include <jni.h>
#include <stddef.h>
#include <stdint.h>
#include "lia_engine.h"
#include "game_tower.h"

static LiaEngine E;
static int inited = 0;

JNIEXPORT jboolean JNICALL
Java_com_samuelestudio_liaforge_LiaNative_init(JNIEnv *env, jobject thiz, jint w, jint h){
    (void)env;
    (void)thiz;
    if(inited) return JNI_TRUE;
    if(w<=0 || h<=0) return JNI_FALSE;
    LiaConfig c = {(int)w, (int)h, 30, "Tower of Eon"};
    if(!lia_init(&E,&c)) return JNI_FALSE;
    game_start(&E);
    inited = 1;
    return JNI_TRUE;
}

JNIEXPORT void JNICALL
Java_com_samuelestudio_liaforge_LiaNative_key(JNIEnv *env, jobject thiz, jint k){
    (void)env;
    (void)thiz;
    if(inited) game_key((int)k);
}

JNIEXPORT void JNICALL
Java_com_samuelestudio_liaforge_LiaNative_step(JNIEnv *env, jobject thiz, jfloat dt){
    (void)env;
    (void)thiz;
    if(!inited) return;
    game_update(dt);
    game_render(&E);
}

JNIEXPORT jintArray JNICALL
Java_com_samuelestudio_liaforge_LiaNative_grab(JNIEnv *env, jobject thiz){
    (void)thiz;
    if(!inited) return NULL;
    int w = E.config.width;
    int h = E.config.height;
    const uint8_t *px = lia_pixels(&E);
    if(px==NULL || w<=0 || h<=0 || (size_t)w*(size_t)h>0x7fffffff) return NULL;
    jintArray out = (*env)->NewIntArray(env,(jsize)(w*h));
    if(out==NULL) return NULL;
    jint *buf = (*env)->GetIntArrayElements(env,out,NULL);
    if(buf==NULL) return NULL;
    for(int i=0;i<w*h;i++)
        buf[i]=(jint)(0xFF000000u|((uint32_t)px[i*3]<<16)|((uint32_t)px[i*3+1]<<8)|(uint32_t)px[i*3+2]);
    (*env)->ReleaseIntArrayElements(env,out,buf,0);
    return out;
}

JNIEXPORT jboolean JNICALL
Java_com_samuelestudio_liaforge_LiaNative_won(JNIEnv *env, jobject thiz){
    (void)env;
    (void)thiz;
    return inited && game_won() ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT void JNICALL
Java_com_samuelestudio_liaforge_LiaNative_shutdown(JNIEnv *env, jobject thiz){
    (void)env;
    (void)thiz;
    if(!inited) return;
    game_shutdown();
    lia_shutdown(&E);
    inited = 0;
}
