#include <jni.h>
#include <android/bitmap.h>
#include <android/log.h>
#include <stdlib.h>
#include <string.h>
#include "lia_engine.h"
#include "game_tower.h"

static LiaEngine eng;
static int inited = 0;

JNIEXPORT jboolean JNICALL
Java_com_samuelestudio_liaforge_LiaNative_nativeInit(JNIEnv *env, jclass cls, jint w, jint h){
    (void)env; (void)cls;
    if(inited) return JNI_TRUE;
    LiaConfig c = { (int)w, (int)h, 24, "Tower of Eon" };
    if(!lia_init(&eng,&c)) return JNI_FALSE;
    game_start(&eng);
    inited = 1;
    return JNI_TRUE;
}

JNIEXPORT void JNICALL
Java_com_samuelestudio_liaforge_LiaNative_nativeFrame(JNIEnv *env, jclass cls, jfloat dt){
    (void)env; (void)cls;
    if(!inited) return;
    game_update(dt);
    game_render(&eng);
}

JNIEXPORT void JNICALL
Java_com_samuelestudio_liaforge_LiaNative_nativeKey(JNIEnv *env, jclass cls, jint k){
    (void)env; (void)cls;
    game_key((int)k);
}

JNIEXPORT jboolean JNICALL
Java_com_samuelestudio_liaforge_LiaNative_nativeWon(JNIEnv *env, jclass cls){
    (void)env; (void)cls;
    return game_won() ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT void JNICALL
Java_com_samuelestudio_liaforge_LiaNative_nativeToBitmap(JNIEnv *env, jclass cls, jobject bitmap){
    (void)cls;
    if(!inited) return;
    AndroidBitmapInfo info;
    if(AndroidBitmap_getInfo(env,bitmap,&info) != ANDROID_BITMAP_RESULT_SUCCESS) return;
    if(info.format != ANDROID_BITMAP_FORMAT_RGBA_8888) return;
    void *dst;
    if(AndroidBitmap_lockPixels(env,bitmap,&dst) != ANDROID_BITMAP_RESULT_SUCCESS) return;
    const uint8_t *src = lia_framebuffer(&eng);
    int W = info.width, H = info.height;
    uint32_t *out = (uint32_t*)dst;
    for(int y=0;y<H;y++){
        const uint8_t *row = src + ((size_t)y*W)*3;
        uint32_t *orow = out + (size_t)y*W;
        for(int x=0;x<W;x++){
            uint8_t r=row[x*3], g=row[x*3+1], b=row[x*3+2];
            orow[x] = 0xFF000000u | ((uint32_t)r<<16) | ((uint32_t)g<<8) | (uint32_t)b;
        }
    }
    AndroidBitmap_unlockPixels(env,bitmap);
}

JNIEXPORT void JNICALL
Java_com_samuelestudio_liaforge_LiaNative_nativeShutdown(JNIEnv *env, jclass cls){
    (void)env; (void)cls;
    if(!inited) return;
    game_shutdown();
    lia_shutdown(&eng);
    inited = 0;
}
