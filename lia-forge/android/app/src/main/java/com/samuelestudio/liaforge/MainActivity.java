package com.samuelestudio.liaforge;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

public class MainActivity extends Activity {

    private static final int K_W = 1, K_A = 2, K_S = 3, K_D = 4, K_Q = 5, K_E = 6, K_R = 7;
    private static final int SIZE = 480;

    private ImageView canvas;
    private Bitmap bmp;
    private volatile boolean running = false;
    private Thread gameThread;
    private TextView hud, winText, errText;
    private LinearLayout winPanel;
    private LiaNative liaNative;
    private boolean nativeReady = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        bmp = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(18, 20, 26));

        LinearLayout main = new LinearLayout(this);
        main.setOrientation(LinearLayout.HORIZONTAL);
        root.addView(main, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        LinearLayout left = new LinearLayout(this);
        left.setOrientation(LinearLayout.VERTICAL);
        left.setGravity(Gravity.CENTER);
        main.addView(left, new LinearLayout.LayoutParams(0,
                LinearLayout.LayoutParams.MATCH_PARENT, 1f));

        canvas = new ImageView(this);
        canvas.setScaleType(ImageView.ScaleType.FIT_CENTER);
        left.addView(canvas, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.MATCH_PARENT, 1f));

        LinearLayout right = new LinearLayout(this);
        right.setOrientation(LinearLayout.VERTICAL);
        right.setGravity(Gravity.CENTER);
        right.setPadding(dp(6), dp(6), dp(6), dp(6));
        main.addView(right, new LinearLayout.LayoutParams(dp(150),
                LinearLayout.LayoutParams.MATCH_PARENT));

        TextView title = new TextView(this);
        title.setText("LIA FORGE | Tower of Eon");
        title.setTextColor(Color.rgb(0, 229, 255));
        title.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        title.setTextSize(13);
        title.setGravity(Gravity.CENTER);
        right.addView(title);

        hud = new TextView(this);
        hud.setText("WASD mover · Q/E girar");
        hud.setTextColor(Color.WHITE);
        hud.setTypeface(Typeface.MONOSPACE);
        hud.setTextSize(10);
        hud.setGravity(Gravity.CENTER);
        right.addView(hud);

        LinearLayout rotRow = new LinearLayout(this);
        rotRow.setGravity(Gravity.CENTER);
        rotRow.addView(makeBtn("⟲ Q", K_Q));
        rotRow.addView(makeBtn("⟳ E", K_E));
        right.addView(rotRow);

        LinearLayout rowUp = new LinearLayout(this);
        rowUp.setGravity(Gravity.CENTER);
        rowUp.addView(makeBtn("▲", K_W));
        right.addView(rowUp);

        LinearLayout rowMid = new LinearLayout(this);
        rowMid.setGravity(Gravity.CENTER);
        rowMid.addView(makeBtn("◀", K_A));
        rowMid.addView(makeBtn("▼", K_S));
        rowMid.addView(makeBtn("▶", K_D));
        right.addView(rowMid);

        Button reset = makeBtn("↺ R", K_R);
        right.addView(reset);

        winText = new TextView(this);
        winText.setText("*** EON LLEGÓ A LA META ***");
        winText.setTextColor(Color.rgb(184, 115, 51));
        winText.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        winText.setTextSize(15);
        winText.setGravity(Gravity.CENTER);

        winPanel = new LinearLayout(this);
        winPanel.setOrientation(LinearLayout.VERTICAL);
        winPanel.setGravity(Gravity.CENTER);
        winPanel.setBackgroundColor(0xB012141A);
        winPanel.addView(winText);
        winPanel.addView(makeBtn("Reiniciar (R)", K_R));
        winPanel.setVisibility(View.GONE);

        root.addView(winPanel, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        errText = new TextView(this);
        errText.setTextColor(Color.rgb(255, 80, 80));
        errText.setTypeface(Typeface.MONOSPACE);
        errText.setTextSize(12);
        errText.setPadding(dp(10), dp(10), dp(10), dp(10));
        errText.setVisibility(View.GONE);
        root.addView(errText, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER));

        setContentView(root);

        try {
            liaNative = new LiaNative();
            if (!liaNative.init(SIZE, SIZE)) {
                showError("El motor C no pudo iniciar (lia_init fallo)");
                return;
            }
            nativeReady = true;
        } catch (Throwable t) {
            showError("Error al cargar la libreria nativa: " + t);
            return;
        }
        running = true;
        gameThread = new Thread(this::loop);
        gameThread.start();
    }

    private void showError(String msg) {
        errText.setText("LIA FORGE error:\n" + msg);
        errText.setVisibility(View.VISIBLE);
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private Button makeBtn(String label, final int key) {
        Button b = new Button(this);
        b.setText(label);
        b.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        b.setTextSize(14);
        b.setAllCaps(false);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(52), dp(52));
        lp.setMargins(dp(3), dp(3), dp(3), dp(3));
        b.setLayoutParams(lp);
        b.setOnClickListener(v -> sendKey(key));
        return b;
    }

    private void sendKey(int key) {
        if (nativeReady && liaNative != null) liaNative.key(key);
    }

    private void loop() {
        long last = System.nanoTime();
        while (running) {
            long now = System.nanoTime();
            float dt = (now - last) / 1_000_000_000f;
            last = now;
            if (dt > 0.25f) dt = 0.25f;

            try {
                liaNative.step(dt);
                int[] pixels = liaNative.grab();
                if (pixels == null || pixels.length != SIZE * SIZE) {
                    throw new IllegalStateException("Framebuffer nativo incompleto");
                }
                bmp.setPixels(pixels, 0, SIZE, 0, 0, SIZE, SIZE);
            } catch (Throwable t) {
                running = false;
                runOnUiThread(() -> showError("Error en el bucle del motor: " + t));
                return;
            }
            final boolean won = liaNative.won();

            runOnUiThread(() -> {
                canvas.setImageBitmap(bmp);
                winPanel.setVisibility(won ? View.VISIBLE : View.GONE);
            });

            long sleep = 42 - (System.nanoTime() - now) / 1_000_000L;
            if (sleep > 0) {
                try {
                    Thread.sleep(sleep);
                } catch (InterruptedException e) {
                    break;
                }
            }
        }
    }

    @Override
    protected void onDestroy() {
        running = false;
        if (gameThread != null) {
            try {
                gameThread.join(1000);
            } catch (InterruptedException ignored) {
            }
        }
        if (nativeReady && liaNative != null) {
            nativeReady = false;
            try {
                liaNative.shutdown();
            } catch (Throwable ignored) {
            }
        }
        super.onDestroy();
    }
}
