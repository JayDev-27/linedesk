package ai.linedesk.app;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;
import java.util.Collections;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Our own plugins (the npm ones register themselves).
        registerPlugin(LinedeskAuthPlugin.class);
        // Capacitor serves errorPath (https://localhost/offline.html) without window.Capacitor on Android, so hand it
        // the configured server origin here.
        bridgeBuilder.addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView webView) {
                injectErrorPageServerUrl(webView, webView.getUrl());
            }

            @Override
            public void onPageCommitVisible(WebView view, String url) {
                injectErrorPageServerUrl(view, url);
            }
        });
        super.onCreate(savedInstanceState);

        Bridge bridge = getBridge();
        if (bridge == null) return;
        String serverUrl = bridge.getServerUrl();
        String localUrl = bridge.getLocalUrl();
        if (serverUrl == null || localUrl == null) return;
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            try {
                WebViewCompat.addDocumentStartJavaScript(
                    bridge.getWebView(),
                    "window.__linedeskServer=" + JSONObject.quote(serverUrl) + ";",
                    Collections.singleton(localUrl)
                );
            } catch (IllegalArgumentException ignored) {}
        }
    }

    private void injectErrorPageServerUrl(WebView view, String url) {
        Bridge bridge = getBridge();
        if (bridge == null || url == null) return;
        String errorUrl = bridge.getErrorUrl();
        String serverUrl = bridge.getServerUrl();
        if (errorUrl != null && errorUrl.equals(url) && serverUrl != null) {
            view.evaluateJavascript("window.__linedeskServer=" + JSONObject.quote(serverUrl) + ";", null);
        }
    }
}
