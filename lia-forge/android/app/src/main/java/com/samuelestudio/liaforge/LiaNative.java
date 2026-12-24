package com.samuelestudio.liaforge;

public final class LiaNative {
    static {
        System.loadLibrary("lia");
    }

    public static native boolean init(int w, int h);
    public static native void frame(float dt);
    public static native void key(int k);
    public static native boolean won();
    public static native void toBitmap(android.graphics.Bitmap bmp);
    public static native void shutdown();

    private LiaNative() {}
}
