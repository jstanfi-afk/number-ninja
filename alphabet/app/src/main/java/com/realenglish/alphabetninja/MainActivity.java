package com.realenglish.alphabetninja;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebView;
public class MainActivity extends Activity {
 private WebView web;
 void immersive(){getWindow().getDecorView().setSystemUiVisibility(5894);}
 @Override public void onCreate(Bundle b){super.onCreate(b);immersive();getWindow().addFlags(128);setVolumeControlStream(android.media.AudioManager.STREAM_MUSIC);web=new WebView(this);web.getSettings().setJavaScriptEnabled(true);web.getSettings().setDomStorageEnabled(true);web.getSettings().setMediaPlaybackRequiresUserGesture(false);setContentView(web);web.loadUrl("file:///android_asset/game.html");}
 @Override public void onWindowFocusChanged(boolean f){super.onWindowFocusChanged(f);if(f)immersive();}
 @Override protected void onPause(){super.onPause();if(web!=null){web.evaluateJavascript("stopVoice()",null);web.onPause();}}
 @Override protected void onResume(){super.onResume();if(web!=null)web.onResume();}
 @Override protected void onDestroy(){if(web!=null){web.destroy();web=null;}super.onDestroy();}
}