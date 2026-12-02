const fs = require('fs');
const path = require('path');

const androidDir = path.join(__dirname, 'android');
const resDir = path.join(androidDir, 'app/src/main/res');
const drawableDir = path.join(resDir, 'drawable');
const manifestPath = path.join(androidDir, 'app/src/main/AndroidManifest.xml');
const mainActivityPath = path.join(androidDir, 'app/src/main/java/com/skyslingers/tv/MainActivity.java');

fs.mkdirSync(drawableDir, { recursive: true });

// 1. Write crisp 320x180dp Android TV Leanback Banner XML
const tvBannerXml = `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item>
    <shape android:shape="rectangle">
      <gradient
        android:startColor="#0369A1"
        android:centerColor="#0284C7"
        android:endColor="#0F172A"
        android:angle="315" />
      <corners android:radius="12dp" />
      <stroke android:width="3dp" android:color="#FACC15" />
    </shape>
  </item>
  <item android:left="26dp" android:top="48dp" android:right="210dp" android:bottom="48dp">
    <shape android:shape="oval">
      <solid android:color="#EF4444" />
      <stroke android:width="4dp" android:color="#FECACA" />
    </shape>
  </item>
  <item android:left="78dp" android:top="74dp" android:right="204dp" android:bottom="74dp">
    <shape android:shape="oval">
      <solid android:color="#F59E0B" />
    </shape>
  </item>
  <item android:left="130dp" android:top="52dp" android:right="24dp" android:bottom="96dp">
    <shape android:shape="rectangle">
      <solid android:color="#FACC15" />
      <corners android:radius="6dp" />
    </shape>
  </item>
  <item android:left="130dp" android:top="102dp" android:right="56dp" android:bottom="62dp">
    <shape android:shape="rectangle">
      <solid android:color="#38BDF8" />
      <corners android:radius="6dp" />
    </shape>
  </item>
</layer-list>
`;
fs.writeFileSync(path.join(drawableDir, 'tv_banner.xml'), tvBannerXml, 'utf8');

// 2. Patch AndroidManifest.xml for Android TV / Mi TV Home Screen Visibility
let manifest = fs.readFileSync(manifestPath, 'utf8');

if (!manifest.includes('android.hardware.touchscreen')) {
  manifest = manifest.replace(
    '<application',
    `    <uses-feature android:name="android.hardware.touchscreen" android:required="false" />
    <uses-feature android:name="android.software.leanback" android:required="false" />

    <application`
  );
}

if (!manifest.includes('android:banner=')) {
  manifest = manifest.replace(
    '<application',
    '<application android:banner="@drawable/tv_banner"'
  );
}

if (!manifest.includes('android.intent.category.LEANBACK_LAUNCHER')) {
  manifest = manifest.replace(
    '<category android:name="android.intent.category.LAUNCHER" />',
    `<category android:name="android.intent.category.LAUNCHER" />
                <category android:name="android.intent.category.LEANBACK_LAUNCHER" />`
  );
}

fs.writeFileSync(manifestPath, manifest, 'utf8');

// 3. Upgrade MainActivity.java so Mi TV D-Pad, OK/Center, and Back keys forward directly into the WebView
fs.mkdirSync(path.dirname(mainActivityPath), { recursive: true });
const mainActivityJava = `package com.skyslingers.tv;

import android.os.Bundle;
import android.view.KeyEvent;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView wv = this.bridge.getWebView();
            wv.setFocusable(true);
            wv.setFocusableInTouchMode(true);
            wv.requestFocus();
        }
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int keyCode = event.getKeyCode();

        // Allow TV Volume Up/Down to work normally at the OS level
        if (keyCode == KeyEvent.KEYCODE_VOLUME_UP || keyCode == KeyEvent.KEYCODE_VOLUME_DOWN) {
            return super.dispatchKeyEvent(event);
        }

        if (event.getAction() == KeyEvent.ACTION_DOWN) {
            String keyName = "";
            switch (keyCode) {
                case KeyEvent.KEYCODE_DPAD_UP:
                    keyName = "ArrowUp";
                    break;
                case KeyEvent.KEYCODE_DPAD_DOWN:
                    keyName = "ArrowDown";
                    break;
                case KeyEvent.KEYCODE_DPAD_LEFT:
                    keyName = "ArrowLeft";
                    break;
                case KeyEvent.KEYCODE_DPAD_RIGHT:
                    keyName = "ArrowRight";
                    break;
                case KeyEvent.KEYCODE_DPAD_CENTER:
                case KeyEvent.KEYCODE_ENTER:
                case KeyEvent.KEYCODE_NUMPAD_ENTER:
                case KeyEvent.KEYCODE_BUTTON_A:
                case KeyEvent.KEYCODE_BUTTON_SELECT:
                    keyName = "Enter";
                    break;
                case KeyEvent.KEYCODE_BACK:
                case KeyEvent.KEYCODE_ESCAPE:
                case KeyEvent.KEYCODE_BUTTON_B:
                    keyName = "Escape";
                    break;
                case KeyEvent.KEYCODE_VOLUME_MUTE:
                case KeyEvent.KEYCODE_M:
                    keyName = "AudioVolumeMute";
                    break;
                default:
                    return super.dispatchKeyEvent(event);
            }

            if (this.bridge != null && this.bridge.getWebView() != null) {
                WebView wv = this.bridge.getWebView();
                wv.requestFocus();
                final String js = "if (window.__handleTVRemoteKey) { window.__handleTVRemoteKey(" + keyCode + ", '" + keyName + "'); }";
                wv.post(() -> wv.evaluateJavascript(js, null));
                return true;
            }
        } else if (event.getAction() == KeyEvent.ACTION_UP) {
            if (keyCode == KeyEvent.KEYCODE_DPAD_UP ||
                keyCode == KeyEvent.KEYCODE_DPAD_DOWN ||
                keyCode == KeyEvent.KEYCODE_DPAD_LEFT ||
                keyCode == KeyEvent.KEYCODE_DPAD_RIGHT ||
                keyCode == KeyEvent.KEYCODE_DPAD_CENTER ||
                keyCode == KeyEvent.KEYCODE_ENTER ||
                keyCode == KeyEvent.KEYCODE_BACK) {
                return true;
            }
        }

        return super.dispatchKeyEvent(event);
    }
}
`;
fs.writeFileSync(mainActivityPath, mainActivityJava, 'utf8');
console.log('Successfully configured Android TV Leanback Launcher, Banner, and Native Remote Key Bridge.');
