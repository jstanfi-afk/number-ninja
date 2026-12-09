package com.realenglish.alphabetninja;
import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.MediaRecorder;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONObject;
import java.io.*;
import java.util.zip.*;

public class MainActivity extends Activity {
 private WebView web;
 private MediaRecorder recorder;
 private String activeKey, pendingKey;
 private File temp;
 private File directory;
 private static final int MIC=21, EXPORT=22, IMPORT=23;
 private static final int MAX_BYTES=512*1024;
 void immersive(){getWindow().getDecorView().setSystemUiVisibility(5894);}
 @Override public void onCreate(Bundle b){
  super.onCreate(b);immersive();getWindow().addFlags(128);setVolumeControlStream(android.media.AudioManager.STREAM_MUSIC);
  directory=new File(getFilesDir(),"teacher-audio");directory.mkdirs();
  web=new WebView(this);web.getSettings().setJavaScriptEnabled(true);web.getSettings().setDomStorageEnabled(true);web.getSettings().setMediaPlaybackRequiresUserGesture(false);
  web.setWebViewClient(new WebViewClient(){@Override public boolean shouldOverrideUrlLoading(WebView v,String url){return !url.startsWith("file:///android_asset/");}});
  web.setWebChromeClient(new android.webkit.WebChromeClient());
  web.addJavascriptInterface(new Studio(),"TeacherAudio");setContentView(web);web.loadUrl("file:///android_asset/game.html");
 }
 private boolean valid(String key){return key!=null && key.matches("letter-[a-z]|(consonants|vowels|digraphs|lblends|rblends|sblends|triple|finalblends)-[0-9]{1,2}(-example)?");}
 private File file(String key,String kind){return new File(directory,key+"."+kind+".m4a");}
 private void event(String kind,String key,String message){if(web!=null)web.evaluateJavascript("if(window.studioEvent)studioEvent("+JSONObject.quote(kind)+","+JSONObject.quote(key==null?"":key)+","+JSONObject.quote(message)+")",null);}
 private void start(String key){
  if(!valid(key)||recorder!=null){event("error",key,"Recording already active or invalid sound.");return;}
  if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){pendingKey=key;requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},MIC);return;}
  try{
   activeKey=key;temp=File.createTempFile("take-",".m4a",directory);
   recorder=new MediaRecorder();recorder.setAudioSource(MediaRecorder.AudioSource.MIC);recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
   recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);recorder.setAudioChannels(1);recorder.setAudioSamplingRate(44100);recorder.setAudioEncodingBitRate(64000);
   recorder.setOutputFile(temp.getAbsolutePath());recorder.setMaxDuration(12000);
   recorder.setOnInfoListener((r,what,extra)->{if(what==MediaRecorder.MEDIA_RECORDER_INFO_MAX_DURATION_REACHED)finish(true);});
   recorder.prepare();recorder.start();event("recording",key,"Recording… speak now.");
  }catch(Exception e){finish(false);event("error",key,"Could not start the microphone.");}
 }
 private void finish(boolean keep){
  if(recorder==null)return;
  String key=activeKey;File take=temp;boolean ok=false;
  try{recorder.stop();ok=true;}catch(Exception ignored){}finally{recorder.release();recorder=null;activeKey=null;temp=null;}
  try{
   if(keep&&ok&&take!=null&&take.length()>500&&take.length()<=MAX_BYTES){
    replace(take,file(key,"draft"));event("draft",key,"Recording saved. Listen, then approve.");
   }else{if(keep)event("error",key,"Recording was too short or could not be saved.");else event("cancel",key,"Recording cancelled.");}
  }catch(Exception e){event("error",key,"Could not save this take.");}finally{if(take!=null)take.delete();}
 }
 private void replace(File source,File destination)throws IOException{
  // Same private directory: rename replaces atomically on Android's filesystem.
  if(!source.renameTo(destination))throw new IOException("Cannot replace file");
 }
 @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] grants){
  super.onRequestPermissionsResult(request,permissions,grants);
  if(request==MIC){String key=pendingKey;pendingKey=null;if(key!=null&&grants.length>0&&grants[0]==PackageManager.PERMISSION_GRANTED)start(key);else event("error",key,"Microphone permission was denied.");}
 }
 private class Studio{
  @JavascriptInterface public void record(String key){runOnUiThread(()->start(key));}
  @JavascriptInterface public void stop(){runOnUiThread(()->finish(true));}
  @JavascriptInterface public void cancel(){runOnUiThread(()->{pendingKey=null;finish(false);});}
  @JavascriptInterface public int status(String key){if(!valid(key))return 0;return (file(key,"approved").isFile()?1:0)|(file(key,"draft").isFile()?2:0);}
  @JavascriptInterface public String audio(String key,boolean draft){
   if(!valid(key))return "";File f=file(key,draft?"draft":"approved");if(!f.isFile()||f.length()>MAX_BYTES)return "";
   try(FileInputStream in=new FileInputStream(f);ByteArrayOutputStream bytes=new ByteArrayOutputStream()){byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1)bytes.write(buf,0,n);return "data:audio/mp4;base64,"+Base64.encodeToString(bytes.toByteArray(),Base64.NO_WRAP);}catch(Exception e){return "";}
  }
  @JavascriptInterface public void approve(String key){runOnUiThread(()->{try{if(!valid(key)||!file(key,"draft").isFile())throw new IOException();replace(file(key,"draft"),file(key,"approved"));event("approved",key,"Approved. Your voice will play in the game.");}catch(Exception e){event("error",key,"Could not approve this recording.");}});}
  @JavascriptInterface public void discard(String key){runOnUiThread(()->{if(valid(key)){file(key,"draft").delete();event("discard",key,"Draft removed.");}});}
  @JavascriptInterface public void remove(String key){runOnUiThread(()->{if(valid(key)){file(key,"approved").delete();event("removed",key,"Approved recording removed.");}});}
  @JavascriptInterface public void exportPack(){runOnUiThread(()->{Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("application/zip");i.putExtra(Intent.EXTRA_TITLE,"AlphabetNinja-VoicePack.zip");startActivityForResult(i,EXPORT);});}
  @JavascriptInterface public void importPack(){runOnUiThread(()->{Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("application/zip");startActivityForResult(i,IMPORT);});}
 }
 @Override protected void onActivityResult(int request,int result,Intent data){
  super.onActivityResult(request,result,data);if(result!=RESULT_OK||data==null||data.getData()==null)return;
  if(request==EXPORT){
   try(OutputStream stream=getContentResolver().openOutputStream(data.getData());ZipOutputStream zip=new ZipOutputStream(stream)){
    int count=0;File[] entries=directory.listFiles();if(entries!=null)for(File f:entries){String name=f.getName();if(!name.endsWith(".approved.m4a"))continue;String key=name.substring(0,name.length()-".approved.m4a".length());if(!valid(key)||f.length()>MAX_BYTES)continue;zip.putNextEntry(new ZipEntry(name));try(FileInputStream in=new FileInputStream(f)){byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1)zip.write(buf,0,n);}zip.closeEntry();count++;}zip.finish();event("backup","","Exported "+count+" approved recordings.");
   }catch(Exception e){event("error","","Export failed.");}
  }else if(request==IMPORT){
   java.util.Map<String,File> staged=new java.util.HashMap<>();
   try(InputStream stream=getContentResolver().openInputStream(data.getData());ZipInputStream zip=new ZipInputStream(stream)){
    ZipEntry e;int count=0;long total=0;while((e=zip.getNextEntry())!=null){
     String name=e.getName();if(e.isDirectory()||!name.endsWith(".approved.m4a"))throw new IOException("Invalid pack");
     String key=name.substring(0,name.length()-".approved.m4a".length());if(!valid(key)||staged.containsKey(key)||++count>200)throw new IOException("Invalid entry");
     File tmp=File.createTempFile("import-",".m4a",directory);staged.put(key,tmp);int size=0;try(FileOutputStream out=new FileOutputStream(tmp)){byte[] buf=new byte[8192];int n;while((n=zip.read(buf))!=-1){size+=n;total+=n;if(size>MAX_BYTES||total>50L*1024*1024)throw new IOException("Pack too large");out.write(buf,0,n);}}
     if(size<500)throw new IOException("Empty recording");android.media.MediaMetadataRetriever meta=new android.media.MediaMetadataRetriever();try{meta.setDataSource(tmp.getAbsolutePath());String has=meta.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO);if(!"yes".equals(has))throw new IOException("Not audio");}finally{meta.release();}zip.closeEntry();
    }
    if(staged.isEmpty())throw new IOException("Empty pack");
    for(java.util.Map.Entry<String,File> entry:staged.entrySet())replace(entry.getValue(),file(entry.getKey(),"approved"));
    event("backup","","Imported "+staged.size()+" approved recordings.");
   }catch(Exception e){event("error","","Could not import this voice pack.");}finally{for(File f:staged.values())f.delete();}
  }
 }
 @Override public void onWindowFocusChanged(boolean f){super.onWindowFocusChanged(f);if(f)immersive();}
 @Override protected void onPause(){super.onPause();if(recorder!=null)finish(false);if(web!=null){web.evaluateJavascript("stopVoice()",null);web.onPause();}}
 @Override protected void onResume(){super.onResume();if(web!=null)web.onResume();}
 @Override protected void onDestroy(){if(recorder!=null)finish(false);if(web!=null){web.removeJavascriptInterface("TeacherAudio");web.destroy();web=null;}super.onDestroy();}
}