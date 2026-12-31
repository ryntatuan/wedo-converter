package com.wedoconverter.app;

import android.content.ComponentCallbacks2;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Keep tablet screen awake while kids follow building instructions
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        // Pad left/right/bottom natively so tablet taskbars and nav bars never cover WebView UI
        // (Chromium WebView env(safe-area-inset-bottom) often reports 0 for tablet taskbars).
        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(Color.parseColor("#0f172a"));
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (v, insets) -> {
                Insets bars = insets.getInsets(
                    WindowInsetsCompat.Type.systemBars()
                        | WindowInsetsCompat.Type.displayCutout()
                        | WindowInsetsCompat.Type.tappableElement()
                );
                View decor = getWindow().getDecorView();
                int padLeft = Math.max(0, bars.left - decor.getPaddingLeft());
                int padRight = Math.max(0, bars.right - decor.getPaddingRight());
                int padBottom = Math.max(0, bars.bottom - decor.getPaddingBottom());
                v.setPadding(padLeft, 0, padRight, padBottom);

                Insets sysBars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
                Insets cutout = insets.getInsets(WindowInsetsCompat.Type.displayCutout());
                Insets tappable = insets.getInsets(WindowInsetsCompat.Type.tappableElement());

                return new WindowInsetsCompat.Builder(insets)
                    .setInsets(
                        WindowInsetsCompat.Type.systemBars(),
                        Insets.of(0, sysBars.top, 0, 0)
                    )
                    .setInsets(
                        WindowInsetsCompat.Type.displayCutout(),
                        Insets.of(0, cutout.top, 0, 0)
                    )
                    .setInsets(
                        WindowInsetsCompat.Type.tappableElement(),
                        Insets.of(0, tappable.top, 0, 0)
                    )
                    .build();
            });
            ViewCompat.requestApplyInsets(contentView);
        }
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) {
            WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            if (webView != null) {
                // Free in-memory WebView cache only; IndexedDB offline lessons stay intact
                webView.clearCache(false);
            }
        }
    }
}
