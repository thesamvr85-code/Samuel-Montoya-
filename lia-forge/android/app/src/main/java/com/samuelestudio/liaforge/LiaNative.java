package com.samuelestudio.liaforge;

public final class LiaNative {
    static {
        System.loadLibrary("liaeon");
    }

    public native boolean init(int w, int h);
    public native void key(int code);
    public native void step(float dt);
    public native int[] grab();
    public native boolean won();
    public native void shutdown();
}
