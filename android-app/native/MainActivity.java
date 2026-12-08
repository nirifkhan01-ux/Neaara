package com.neaara.app;

import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebView;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    // Held true once the remote page has rendered. The system splash screen
    // is kept on screen until then, so a slow first load shows the white
    // branded splash instead of an empty (previously black) window.
    private volatile boolean pageLoaded = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Must run before super.onCreate(). Shows the Android 12+ splash
        // (white background + N logo, from the launch theme).
        SplashScreen splashScreen = SplashScreen.installSplashScreen(this);
        splashScreen.setKeepOnScreenCondition(() -> !pageLoaded);
        // Safety net: never hold the splash longer than 15s even if the
        // page load hangs (e.g. no network). After that the white window
        // background + offline page take over.
        new Handler(Looper.getMainLooper()).postDelayed(() -> pageLoaded = true, 15000);
        registerPlugin(ScreenGuardPlugin.class);
        registerPlugin(AppUpdatePlugin.class);
        super.onCreate(savedInstanceState);
        // Bridge is created inside super.onCreate(); hook the page-loaded
        // event (fires from BridgeWebViewClient.onPageFinished at 100%).
        if (getBridge() != null) {
            getBridge().addWebViewListener(new WebViewListener() {
                @Override
                public void onPageLoaded(WebView webView) {
                    pageLoaded = true;
                }
            });
        }
    }
}
