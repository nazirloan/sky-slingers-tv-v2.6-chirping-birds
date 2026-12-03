const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const androidDir = path.join(__dirname, 'android');
const resDir = path.join(androidDir, 'app/src/main/res');
const bannerDir = path.join(resDir, 'drawable-xhdpi');
const anydpiDir = path.join(resDir, 'mipmap-anydpi-v26');
const manifestPath = path.join(androidDir, 'app/src/main/AndroidManifest.xml');
const mainActivityPath = path.join(androidDir, 'app/src/main/java/com/skyslingers/tv/MainActivity.java');

fs.mkdirSync(bannerDir, { recursive: true });
fs.mkdirSync(anydpiDir, { recursive: true });

// ---------------------------------------------------------------------------
// 1. Pure Node PNG Generator (RGBA) using built-in zlib (zero dependencies)
// ---------------------------------------------------------------------------
function makePng(width, height, pixelFn) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = pixelFn(x, y, width, height);
      const idx = rowStart + 1 + x * 4;
      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = a;
    }
  }

  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    crcTable[n] = c;
  }
  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }
  function chunk(type, data) {
    const typeBuf = Buffer.from(type, 'ascii');
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

// ---------------------------------------------------------------------------
// 2. Render Custom Sky Slingers App Icon (Square, Round & Adaptive Layers)
// ---------------------------------------------------------------------------
function renderAppIcon(x, y, w, h, roundMask = false, foregroundOnly = false) {
  const nx = x / w;
  const ny = y / h;
  const cx = 0.5;
  const cy = 0.5;
  const distCenter = Math.hypot(nx - cx, ny - cy);

  if (roundMask && distCenter > 0.48) {
    return [0, 0, 0, 0];
  }

  let r = 0, g = 0, b = 0, a = foregroundOnly ? 0 : 255;

  if (!foregroundOnly) {
    // Rich sky-to-ocean gradient background
    r = Math.round(3 * (1 - ny) + 15 * ny);
    g = Math.round(105 * (1 - ny) + 23 * ny);
    b = Math.round(161 * (1 - ny) + 42 * ny);

    // Sun glow in top-left
    const sunDist = Math.hypot(nx - 0.25, ny - 0.24);
    if (sunDist < 0.14) {
      r = 253; g = 224; b = 71;
    }

    // Sea wave band at bottom
    if (ny > 0.78 + Math.sin(nx * Math.PI * 3) * 0.025) {
      r = 2; g = 132; b = 199;
    }
    if (Math.abs(ny - (0.78 + Math.sin(nx * Math.PI * 3) * 0.025)) < 0.015) {
      r = 224; g = 242; b = 254;
    }

    // Golden frame border for square icon
    if (!roundMask && (nx < 0.04 || nx > 0.96 || ny < 0.04 || ny > 0.96)) {
      r = 250; g = 204; b = 21;
    }
  }

  // Wooden Slingshot Y-fork on bottom-left
  if (nx >= 0.22 && nx <= 0.29 && ny >= 0.52 && ny <= 0.82) {
    r = 146; g = 64; b = 14; a = 255;
  }
  if (ny >= 0.38 && ny <= 0.54) {
    const leftArmX = 0.255 - (0.54 - ny) * 0.42;
    const rightArmX = 0.255 + (0.54 - ny) * 0.42;
    if (Math.abs(nx - leftArmX) < 0.032 || Math.abs(nx - rightArmX) < 0.032) {
      r = 180; g = 83; b = 9; a = 255;
    }
  }

  // Red Hero Bird launching toward top-right
  const bx = 0.56;
  const by = 0.47;
  const br = 0.23;
  const birdDist = Math.hypot(nx - bx, ny - by);

  if (birdDist <= br) {
    a = 255;
    if (birdDist > br - 0.024) {
      // Soft pink/white outline rim
      r = 254; g = 202; b = 202;
    } else if (ny > by + 0.07) {
      // Lighter belly
      r = 248; g = 113; b = 113;
    } else {
      // Vibrant crimson plumage
      r = 239; g = 68; b = 68;
    }
  }

  // Crest feathers on top of bird
  if (Math.hypot(nx - (bx - 0.05), ny - (by - br - 0.02)) < 0.045 ||
      Math.hypot(nx - (bx - 0.10), ny - (by - br + 0.01)) < 0.038) {
    r = 220; g = 38; b = 38; a = 255;
  }

  // Bold angry eyebrow
  if (nx >= bx + 0.01 && nx <= bx + 0.14 && Math.abs(ny - (by - 0.09 + (nx - bx) * 0.25)) < 0.018) {
    r = 15; g = 23; b = 42; a = 255;
  }

  // Eye & pupil
  const eyeX = bx + 0.075;
  const eyeY = by - 0.035;
  if (Math.hypot(nx - eyeX, ny - eyeY) < 0.052) {
    r = 255; g = 255; b = 255; a = 255;
  }
  if (Math.hypot(nx - (eyeX + 0.015), ny - eyeY) < 0.024) {
    r = 15; g = 23; b = 42; a = 255;
  }

  // Golden-orange beak pointing right
  if (nx >= bx + 0.19 && nx <= bx + 0.31) {
    const beakHalfH = (bx + 0.31 - nx) * 0.55;
    if (Math.abs(ny - (by + 0.025)) <= beakHalfH) {
      r = 245; g = 158; b = 11; a = 255;
    }
  }

  return [r, g, b, a];
}

// Write mipmap icons for all standard Android densities
const densities = [
  { name: 'mipmap-mdpi',    size: 48 },
  { name: 'mipmap-hdpi',    size: 72 },
  { name: 'mipmap-xhdpi',   size: 96 },
  { name: 'mipmap-xxhdpi',  size: 144 },
  { name: 'mipmap-xxxhdpi', size: 192 }
];

densities.forEach(d => {
  const dir = path.join(resDir, d.name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'ic_launcher.png'),
    makePng(d.size, d.size, (x, y, w, h) => renderAppIcon(x, y, w, h, false, false))
  );
  fs.writeFileSync(
    path.join(dir, 'ic_launcher_round.png'),
    makePng(d.size, d.size, (x, y, w, h) => renderAppIcon(x, y, w, h, true, false))
  );
  fs.writeFileSync(
    path.join(dir, 'ic_launcher_foreground.png'),
    makePng(d.size * 2, d.size * 2, (x, y, w, h) => renderAppIcon(x, y, w, h, false, true))
  );
});

// Adaptive icon XML definitions (Android 8.0+ / Mi TV)
const adaptiveIconXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
fs.writeFileSync(path.join(anydpiDir, 'ic_launcher.xml'), adaptiveIconXml, 'utf8');
fs.writeFileSync(path.join(anydpiDir, 'ic_launcher_round.xml'), adaptiveIconXml, 'utf8');

const valuesDir = path.join(resDir, 'values');
fs.mkdirSync(valuesDir, { recursive: true });
fs.writeFileSync(
  path.join(valuesDir, 'ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#0369A1</color>
</resources>
`,
  'utf8'
);

// ---------------------------------------------------------------------------
// 3. Render 320x180 PNG Android TV Leanback Banner (res/drawable-xhdpi/tv_banner.png)
// ---------------------------------------------------------------------------
const bannerPng = makePng(320, 180, (x, y, w, h) => {
  if (x < 4 || x >= w - 4 || y < 4 || y >= h - 4) {
    return [250, 204, 21, 255];
  }
  const t = y / h;
  let r = Math.round(3 * (1 - t) + 15 * t);
  let g = Math.round(105 * (1 - t) + 23 * t);
  let b = Math.round(161 * (1 - t) + 42 * t);

  if (y > 136 + Math.sin(x * 0.06) * 3) {
    r = 2; g = 132; b = 199;
  }
  const dx = x - 86;
  const dy = y - 88;
  const dist = Math.hypot(dx, dy);
  if (dist < 34) {
    if (dist > 30) return [254, 202, 202, 255];
    return [239, 68, 68, 255];
  }
  if (Math.hypot(x - 98, y - 81) < 7) return [255, 255, 255, 255];
  if (Math.hypot(x - 100, y - 81) < 3.5) return [15, 23, 42, 255];
  if (x >= 116 && x <= 134 && Math.abs(y - 91) <= (134 - x) * 0.45) {
    return [245, 158, 11, 255];
  }
  if (x >= 152 && x <= 292 && y >= 56 && y <= 82) return [250, 204, 21, 255];
  if (x >= 152 && x <= 264 && y >= 94 && y <= 114) return [56, 189, 248, 255];

  return [r, g, b, 255];
});
fs.writeFileSync(path.join(bannerDir, 'tv_banner.png'), bannerPng);

// ---------------------------------------------------------------------------
// 4. Patch AndroidManifest.xml cleanly for Mi TV Icon, Banner & Landscape
// ---------------------------------------------------------------------------
let manifest = fs.readFileSync(manifestPath, 'utf8');

if (!manifest.includes('android.hardware.touchscreen')) {
  manifest = manifest.replace(
    /<application/,
    `    <uses-feature android:name="android.hardware.touchscreen" android:required="false" />
    <uses-feature android:name="android.software.leanback" android:required="false" />

    <application`
  );
}

if (!manifest.includes('android:banner=')) {
  manifest = manifest.replace(
    /<application([^>]*)>/,
    '<application$1 android:banner="@drawable/tv_banner">'
  );
}

if (!manifest.includes('android.intent.category.LEANBACK_LAUNCHER')) {
  manifest = manifest.replace(
    '<category android:name="android.intent.category.LAUNCHER" />',
    `<category android:name="android.intent.category.LAUNCHER" />
                <category android:name="android.intent.category.LEANBACK_LAUNCHER" />`
  );
}

if (!manifest.includes('android:screenOrientation=')) {
  manifest = manifest.replace(
    /<activity([^>]*)>/,
    '<activity$1 android:screenOrientation="landscape">'
  );
}

fs.writeFileSync(manifestPath, manifest, 'utf8');

// ---------------------------------------------------------------------------
// 5. Upgrade MainActivity.java so Mi TV D-Pad, OK & Back forward to WebView
// ---------------------------------------------------------------------------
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
console.log('Successfully generated custom App Icons (mdpi-xxxhdpi + adaptive), PNG TV banner, AndroidManifest.xml, and MainActivity.java');
