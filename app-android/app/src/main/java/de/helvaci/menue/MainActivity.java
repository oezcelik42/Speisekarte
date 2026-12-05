package de.helvaci.menue;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.speech.RecognizerIntent;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Hülle um die Menü-App (app/ im Repository, veröffentlicht über GitHub Pages). Die ganze Logik steckt in der
 * Webseite; hier kommen nur dazu: Spracherkennung des Handys, Kamera und Dateiauswahl, Zurück-Taste,
 * fremde Links im Browser öffnen und eine Seite für „keine Verbindung“. Deren Texte folgen der Sprache, die die
 * Webseite zuletzt gemeldet hat (MenueApp.sprache), vorher der Sprache des Handys.
 */
public class MainActivity extends Activity {
    private static final String START = "https://oezcelik42.github.io/Speisekarte/app/";
    private static final String HOST = "oezcelik42.github.io";
    private static final String PFAD = "/Speisekarte/app";
    private static final int ANFRAGE_DATEI = 1;
    private static final int ANFRAGE_SPRACHE = 2;

    private WebView web;
    private ValueCallback<Uri[]> dateiRueckruf;
    private Uri kameraUri;
    private boolean offline;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle zustand) {
        super.onCreate(zustand);
        web = new WebView(this);
        web.setBackgroundColor(0xFF10241A);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setSupportZoom(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setAllowFileAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " HelvaciMenue/" + version());

        web.addJavascriptInterface(new Bruecke(), "MenueApp");
        web.setDownloadListener((url, agent, inhalt, typ, laenge) -> oeffneExtern(Uri.parse(url)));
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest anfrage) {
                Uri u = anfrage.getUrl();
                if (istApp(u)) return false;
                oeffneExtern(u);
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest anfrage, WebResourceError fehler) {
                if (anfrage.isForMainFrame()) zeigeOffline();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> rueckruf, FileChooserParams params) {
                waehleDatei(rueckruf, params);
                return true;
            }
        });

        if (zustand == null || web.restoreState(zustand) == null) web.loadUrl(START);
    }

    @Override
    protected void onSaveInstanceState(Bundle zustand) {
        super.onSaveInstanceState(zustand);
        web.saveState(zustand);
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    public void onBackPressed() {
        if (offline) {
            moveTaskToBack(true);
            return;
        }
        // Erst darf die Seite selbst zurückgehen (Dialog, Bild, Antwortfeld, vorige Ansicht).
        web.evaluateJavascript("window.menueZurueck ? window.menueZurueck() : false", wert -> {
            if ("true".equals(wert)) return;
            if (web.canGoBack()) web.goBack();
            else moveTaskToBack(true);
        });
    }

    private static boolean istApp(Uri u) {
        String pfad = u.getPath();
        return "https".equals(u.getScheme()) && HOST.equals(u.getHost()) && pfad != null && pfad.startsWith(PFAD);
    }

    private void oeffneExtern(Uri u) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u));
        } catch (ActivityNotFoundException e) {
            // kein Browser installiert
        }
    }

    private void zeigeOffline() {
        offline = true;
        String html = "<!doctype html><html lang=" + uiSprache() + "><meta charset=utf-8>"
                + "<meta name=viewport content='width=device-width,initial-scale=1'>"
                + "<body style='margin:0;min-height:100vh;display:grid;place-items:center;background:#10241A;"
                + "color:#F7EFDF;font:16px/1.5 sans-serif;text-align:center'><div style='padding:24px'>"
                + "<h1 style='font:600 26px Georgia,serif;color:#D9B46A;margin:0 0 12px'>"
                + text("Keine Verbindung", "Bağlantı yok") + "</h1>"
                + "<p>" + text("Die Menü-App braucht Internet. Prüft WLAN oder mobile Daten.",
                        "Menü uygulaması internet gerektirir. Wi-Fi'yi ya da mobil veriyi kontrol edin.") + "</p>"
                + "<button onclick='MenueApp.neuLaden()' style='margin-top:16px;font:700 16px sans-serif;"
                + "padding:15px 30px;border:0;border-radius:14px;background:#D9B46A;color:#16261C'>"
                + text("Nochmal versuchen", "Tekrar dene") + "</button></div>";
        web.loadDataWithBaseURL(START, html, "text/html", "utf-8", null);
    }

    // Sprache der Oberfläche: „de“ oder „tr“, gemeldet von der Webseite, sonst die des Handys
    private String uiSprache() {
        String s = getSharedPreferences("menue", MODE_PRIVATE).getString("sprache", null);
        if ("de".equals(s) || "tr".equals(s)) return s;
        return "tr".equals(Locale.getDefault().getLanguage()) ? "tr" : "de";
    }

    private String text(String de, String tr) {
        return "tr".equals(uiSprache()) ? tr : de;
    }

    private void js(String code) {
        web.post(() -> web.evaluateJavascript(code, null));
    }

    private String version() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "?";
        }
    }

    // ------------------------------------------------------------ Dateien, Fotos, Videos

    private void waehleDatei(ValueCallback<Uri[]> rueckruf, WebChromeClient.FileChooserParams params) {
        if (dateiRueckruf != null) dateiRueckruf.onReceiveValue(null);
        dateiRueckruf = rueckruf;
        loescheKameraPlatzhalter();

        StringBuilder alle = new StringBuilder();
        for (String t : params.getAcceptTypes()) alle.append(t).append(',');
        String typen = alle.toString().toLowerCase(Locale.ROOT);
        boolean bild = typen.contains("image/");
        boolean video = typen.contains("video/");

        Intent auswahl = new Intent(Intent.ACTION_GET_CONTENT);
        auswahl.addCategory(Intent.CATEGORY_OPENABLE);
        if (bild && video) {
            auswahl.setType("*/*");
            auswahl.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/*", "video/*"});
        } else {
            auswahl.setType(bild ? "image/*" : video ? "video/*" : "*/*");
        }
        if (params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) {
            auswahl.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        }

        List<Intent> kamera = new ArrayList<>();
        if (bild && Build.VERSION.SDK_INT >= 29) {
            // Das Foto landet in der Galerie (Bilder/Helvaci); ohne Speicherberechtigung erst ab Android 10 möglich.
            try {
                ContentValues werte = new ContentValues();
                werte.put(MediaStore.Images.Media.DISPLAY_NAME, "helvaci-" + System.currentTimeMillis() + ".jpg");
                werte.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                werte.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/Helvaci");
                kameraUri = getContentResolver().insert(
                        MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), werte);
            } catch (Exception e) {
                kameraUri = null;
            }
            if (kameraUri != null) {
                Intent foto = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                foto.putExtra(MediaStore.EXTRA_OUTPUT, kameraUri);
                foto.setClipData(ClipData.newRawUri("", kameraUri));
                foto.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                kamera.add(foto);
            }
        }
        if (video) kamera.add(new Intent(MediaStore.ACTION_VIDEO_CAPTURE));

        Intent waehler = Intent.createChooser(auswahl, bild && video ? text("Foto oder Video", "Fotoğraf veya video")
                : bild ? text("Foto", "Fotoğraf") : video ? "Video" : text("Datei", "Dosya"));
        if (!kamera.isEmpty()) waehler.putExtra(Intent.EXTRA_INITIAL_INTENTS, kamera.toArray(new Intent[0]));
        try {
            startActivityForResult(waehler, ANFRAGE_DATEI);
        } catch (ActivityNotFoundException e) {
            loescheKameraPlatzhalter();
            dateiRueckruf.onReceiveValue(null);
            dateiRueckruf = null;
        }
    }

    private void loescheKameraPlatzhalter() {
        if (kameraUri != null) {
            try {
                getContentResolver().delete(kameraUri, null, null);
            } catch (Exception e) {
                // schon weg
            }
            kameraUri = null;
        }
    }

    // ------------------------------------------------------------ Spracheingabe

    private void starteSprache(String sprache) {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, sprache);
        i.putExtra(RecognizerIntent.EXTRA_PROMPT, sprache.startsWith("tr") ? "Talebinizi söyleyin" : "Sprecht euren Auftrag");
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        try {
            startActivityForResult(i, ANFRAGE_SPRACHE);
        } catch (ActivityNotFoundException e) {
            js("window.sprachFehler && window.sprachFehler('fehlt')");
        }
    }

    @Override
    protected void onActivityResult(int anfrage, int ergebnis, Intent daten) {
        if (anfrage == ANFRAGE_DATEI) {
            Uri[] uris = null;
            if (ergebnis == RESULT_OK) {
                if (daten != null && daten.getClipData() != null && daten.getClipData().getItemCount() > 0) {
                    ClipData c = daten.getClipData();
                    uris = new Uri[c.getItemCount()];
                    for (int i = 0; i < uris.length; i++) uris[i] = c.getItemAt(i).getUri();
                } else if (daten != null && daten.getData() != null) {
                    uris = new Uri[]{daten.getData()};
                } else if (kameraUri != null) {
                    uris = new Uri[]{kameraUri};
                }
            }
            boolean kameraBenutzt = false;
            if (uris != null && kameraUri != null) {
                for (Uri u : uris) if (kameraUri.equals(u)) kameraBenutzt = true;
            }
            if (kameraBenutzt) kameraUri = null;  // Foto behalten
            else loescheKameraPlatzhalter();       // leeren Platzhalter wieder entfernen
            if (dateiRueckruf != null) dateiRueckruf.onReceiveValue(uris);
            dateiRueckruf = null;
            return;
        }
        if (anfrage == ANFRAGE_SPRACHE) {
            ArrayList<String> treffer = ergebnis == RESULT_OK && daten != null
                    ? daten.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS) : null;
            if (treffer != null && !treffer.isEmpty()) {
                js("window.sprachErgebnis && window.sprachErgebnis(" + JSONObject.quote(treffer.get(0)) + ")");
            } else {
                js("window.sprachFehler && window.sprachFehler('" + (ergebnis == RESULT_CANCELED ? "abgebrochen" : "leer") + "')");
            }
            return;
        }
        super.onActivityResult(anfrage, ergebnis, daten);
    }

    // ------------------------------------------------------------ Brücke für die Webseite (window.MenueApp)

    private class Bruecke {
        @JavascriptInterface
        public void sprich(String sprache) {
            runOnUiThread(() -> starteSprache(sprache == null || sprache.isEmpty() ? "de-DE" : sprache));
        }

        @JavascriptInterface
        public void neuLaden() {
            runOnUiThread(() -> {
                offline = false;
                web.loadUrl(START);
            });
        }

        @JavascriptInterface
        public String version() {
            return MainActivity.this.version();
        }

        @JavascriptInterface
        public void sprache(String s) {
            if ("de".equals(s) || "tr".equals(s)) {
                getSharedPreferences("menue", MODE_PRIVATE).edit().putString("sprache", s).apply();
            }
        }
    }
}
