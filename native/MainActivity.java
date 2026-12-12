package com.lettersfortomorrow.app;
import android.content.Context;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.JavascriptInterface;
import com.getcapacitor.BridgeActivity;
public class MainActivity extends BridgeActivity {
 private boolean unlocked=false, authenticating=false;
 private final int AUTH=501, EXPORT=502;
 private String pendingBackup; private byte[] pendingPdf;
 private volatile String driveToken; private boolean driveBusy=false;
 private void driveEvent(String type,String value){runOnUiThread(()->getBridge().getWebView().evaluateJavascript("window.driveEvent&&window.driveEvent("+org.json.JSONObject.quote(type)+","+org.json.JSONObject.quote(value)+")",null));}
 private void authorized(com.google.android.gms.auth.api.identity.AuthorizationResult r){driveToken=r.getAccessToken();driveEvent("connected","");}
 private void authorizeDrive(){com.google.android.gms.auth.api.identity.AuthorizationRequest req=com.google.android.gms.auth.api.identity.AuthorizationRequest.builder().setRequestedScopes(java.util.Collections.singletonList(new com.google.android.gms.common.api.Scope("https://www.googleapis.com/auth/drive.file"))).build();com.google.android.gms.auth.api.identity.Identity.getAuthorizationClient(this).authorize(req).addOnSuccessListener(r->{if(r.hasResolution()){try{startIntentSenderForResult(r.getPendingIntent().getIntentSender(),503,null,0,0,0);}catch(Exception e){driveEvent("error","Authorization failed");}}else authorized(r);}).addOnFailureListener(e->driveEvent("error","Google authorization failed"));}
 private String freshDriveToken(boolean invalidate) throws Exception {
 String old=driveToken;
 if(invalidate && old!=null) com.google.android.gms.auth.GoogleAuthUtil.clearToken(this,old);
 com.google.android.gms.auth.api.identity.AuthorizationRequest req=com.google.android.gms.auth.api.identity.AuthorizationRequest.builder().setRequestedScopes(java.util.Collections.singletonList(new com.google.android.gms.common.api.Scope("https://www.googleapis.com/auth/drive.file"))).build();
 com.google.android.gms.auth.api.identity.AuthorizationResult result=com.google.android.gms.tasks.Tasks.await(com.google.android.gms.auth.api.identity.Identity.getAuthorizationClient(this).authorize(req),30,java.util.concurrent.TimeUnit.SECONDS);
 if(result.hasResolution()||result.getAccessToken()==null)throw new java.io.IOException("Reconnect Google Drive / Ricollega Google Drive");
 return driveToken=result.getAccessToken();
 }
 private String driveRequest(String url,String method,String body,String mime)throws Exception{
 try{return driveRequestOnce(url,method,body,mime);}catch(java.io.IOException e){if(!"Drive HTTP 401".equals(e.getMessage()))throw e;freshDriveToken(true);return driveRequestOnce(url,method,body,mime);}
 }
 private String driveRequestOnce(String url,String method,String body,String mime)throws Exception{java.net.HttpURLConnection c=(java.net.HttpURLConnection)new java.net.URL(url).openConnection();try{c.setConnectTimeout(20000);c.setReadTimeout(60000);c.setRequestMethod(method);c.setRequestProperty("Authorization","Bearer "+driveToken);if(body!=null){c.setDoOutput(true);c.setRequestProperty("Content-Type",mime);try(java.io.OutputStream o=c.getOutputStream()){o.write(body.getBytes(java.nio.charset.StandardCharsets.UTF_8));}}int status=c.getResponseCode();if(status<200||status>=300)throw new java.io.IOException("Drive HTTP "+status);try(java.io.InputStream in=c.getInputStream();java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream()){byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1)out.write(b,0,n);return out.toString("UTF-8");}}finally{c.disconnect();}}
 private javax.crypto.SecretKey backupKey() throws Exception {
 java.security.KeyStore ks=java.security.KeyStore.getInstance("AndroidKeyStore");ks.load(null);
 String alias="lft-drive-password-v1";
 if(!ks.containsAlias(alias)){javax.crypto.KeyGenerator g=javax.crypto.KeyGenerator.getInstance("AES","AndroidKeyStore");g.init(new android.security.keystore.KeyGenParameterSpec.Builder(alias,android.security.keystore.KeyProperties.PURPOSE_ENCRYPT|android.security.keystore.KeyProperties.PURPOSE_DECRYPT).setBlockModes("GCM").setEncryptionPaddings("NoPadding").setKeySize(256).build());g.generateKey();}
 return (javax.crypto.SecretKey)ks.getKey(alias,null);
 }
 public class DiaryDrive {
 @JavascriptInterface public boolean rememberPassword(String password){try{javax.crypto.Cipher c=javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");c.init(javax.crypto.Cipher.ENCRYPT_MODE,backupKey());String v=android.util.Base64.encodeToString(c.getIV(),2)+":"+android.util.Base64.encodeToString(c.doFinal(password.getBytes(java.nio.charset.StandardCharsets.UTF_8)),2);return getPreferences(MODE_PRIVATE).edit().putString("drivePassword",v).commit();}catch(Exception e){return false;}}
 @JavascriptInterface public String savedPassword(){try{if(protectedDiary()&&!unlocked)return "";String v=getPreferences(MODE_PRIVATE).getString("drivePassword","");if(v.isEmpty())return "";String[] a=v.split(":");javax.crypto.Cipher c=javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");c.init(javax.crypto.Cipher.DECRYPT_MODE,backupKey(),new javax.crypto.spec.GCMParameterSpec(128,android.util.Base64.decode(a[0],2)));return new String(c.doFinal(android.util.Base64.decode(a[1],2)),java.nio.charset.StandardCharsets.UTF_8);}catch(Exception e){return "";}}
 @JavascriptInterface public void forgetPassword(){getPreferences(MODE_PRIVATE).edit().remove("drivePassword").apply();}
 @JavascriptInterface public void reconnect(){runOnUiThread(()->{com.google.android.gms.auth.api.identity.AuthorizationRequest req=com.google.android.gms.auth.api.identity.AuthorizationRequest.builder().setRequestedScopes(java.util.Collections.singletonList(new com.google.android.gms.common.api.Scope("https://www.googleapis.com/auth/drive.file"))).build();com.google.android.gms.auth.api.identity.Identity.getAuthorizationClient(MainActivity.this).authorize(req).addOnSuccessListener(r->{if(!r.hasResolution())authorized(r);else driveEvent("error","Reconnect Google Drive");}).addOnFailureListener(e->driveEvent("error","Reconnect Google Drive"));});}

 @JavascriptInterface public void connect(){runOnUiThread(()->authorizeDrive());}
 @JavascriptInterface public void disconnect(){driveToken=null;driveEvent("disconnected","");}
 @JavascriptInterface public void upload(String payload){runOnUiThread(()->{if(driveBusy||driveToken==null){driveEvent("error","Drive not ready");return;}driveBusy=true;new Thread(()->{try{String boundary="lft_"+java.util.UUID.randomUUID();String name="Letters for Tomorrow backup "+System.currentTimeMillis()+".json";String meta=new org.json.JSONObject().put("name",name).put("appProperties",new org.json.JSONObject().put("lftBackup","1")).toString();String body="--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+meta+"\r\n--"+boundary+"\r\nContent-Type: application/json\r\n\r\n"+payload+"\r\n--"+boundary+"--\r\n";driveRequest("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart","POST",body,"multipart/related; boundary="+boundary);driveEvent("saved","");}catch(Exception e){driveEvent("error",e.getMessage());}finally{runOnUiThread(()->driveBusy=false);}}).start();});}
 @JavascriptInterface public void uploadPdf(String encoded,String name){runOnUiThread(()->{if(driveBusy||driveToken==null){android.widget.Toast.makeText(MainActivity.this,"Drive not ready / Drive non disponibile",1).show();return;}driveBusy=true;String token=driveToken;new Thread(()->{java.net.HttpURLConnection c=null;try{String boundary="lft_"+java.util.UUID.randomUUID();String meta=new org.json.JSONObject().put("name",name).put("mimeType","application/pdf").toString();c=(java.net.HttpURLConnection)new java.net.URL("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart").openConnection();c.setConnectTimeout(20000);c.setReadTimeout(60000);c.setRequestMethod("POST");c.setRequestProperty("Authorization","Bearer "+token);c.setRequestProperty("Content-Type","multipart/related; boundary="+boundary);c.setDoOutput(true);try(java.io.OutputStream out=c.getOutputStream()){out.write(("--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+meta+"\r\n--"+boundary+"\r\nContent-Type: application/pdf\r\n\r\n").getBytes(java.nio.charset.StandardCharsets.UTF_8));out.write(android.util.Base64.decode(encoded,2));out.write(("\r\n--"+boundary+"--\r\n").getBytes(java.nio.charset.StandardCharsets.UTF_8));}int status=c.getResponseCode();if(status<200||status>=300)throw new java.io.IOException("HTTP "+status);runOnUiThread(()->android.widget.Toast.makeText(MainActivity.this,"PDF salvato su Drive / PDF saved to Drive",1).show());}catch(Exception e){runOnUiThread(()->android.widget.Toast.makeText(MainActivity.this,"PDF Drive: "+e.getMessage(),1).show());}finally{if(c!=null)c.disconnect();runOnUiThread(()->driveBusy=false);}}).start();});}
 @JavascriptInterface public void restoreLatest(){runOnUiThread(()->{if(driveBusy||driveToken==null){driveEvent("error","Drive not ready");return;}driveBusy=true;new Thread(()->{try{String q=java.net.URLEncoder.encode("trashed = false and appProperties has { key='lftBackup' and value='1' }","UTF-8");org.json.JSONArray a=new org.json.JSONObject(driveRequest("https://www.googleapis.com/drive/v3/files?q="+q+"&orderBy=createdTime%20desc&pageSize=1&fields=files(id)","GET",null,null)).getJSONArray("files");if(a.length()==0)throw new java.io.IOException("No backup found");driveEvent("restore",driveRequest("https://www.googleapis.com/drive/v3/files/"+a.getJSONObject(0).getString("id")+"?alt=media","GET",null,null));}catch(Exception e){driveEvent("error",e.getMessage());}finally{runOnUiThread(()->driveBusy=false);}}).start();});}
 }
 private boolean protectedDiary(){return getPreferences(MODE_PRIVATE).getBoolean("locked",false);}
 private void lockIfNeeded(){
  if(!protectedDiary()||unlocked||authenticating)return;
  getBridge().getWebView().setVisibility(android.view.View.INVISIBLE);
  android.app.KeyguardManager km=(android.app.KeyguardManager)getSystemService(KEYGUARD_SERVICE);
  android.content.Intent intent=km.createConfirmDeviceCredentialIntent("Letters for Tomorrow","Unlock your diaries");
  if(intent!=null){authenticating=true;startActivityForResult(intent,AUTH);}
 }
 @Override public void onResume(){super.onResume();lockIfNeeded();}
 @Override public void onStop(){super.onStop();if(!authenticating&&protectedDiary()){unlocked=false;getBridge().getWebView().setVisibility(android.view.View.INVISIBLE);}}
 @Override public void onActivityResult(int request,int result,android.content.Intent data){
  super.onActivityResult(request,result,data);
  if(request==503){try{if(result==RESULT_OK)authorized(com.google.android.gms.auth.api.identity.Identity.getAuthorizationClient(this).getAuthorizationResultFromIntent(data));else driveEvent("error","Authorization cancelled");}catch(Exception e){driveEvent("error","Authorization failed");}}
  if(request==504){byte[] pdf=pendingPdf;pendingPdf=null;if(result==RESULT_OK&&data!=null&&data.getData()!=null&&pdf!=null){try(java.io.OutputStream out=getContentResolver().openOutputStream(data.getData(),"wt")){if(out==null)throw new java.io.IOException();out.write(pdf);android.widget.Toast.makeText(this,"PDF salvato / PDF saved",1).show();}catch(Exception e){android.widget.Toast.makeText(this,"PDF non salvato / PDF failed",1).show();}}}
  if(request==EXPORT){
   String payload=pendingBackup;pendingBackup=null;
   if(result==RESULT_OK&&data!=null&&data.getData()!=null&&payload!=null){
    try(java.io.OutputStream out=getContentResolver().openOutputStream(data.getData(),"wt")){
     if(out==null)throw new java.io.IOException("No output stream");
     out.write(payload.getBytes(java.nio.charset.StandardCharsets.UTF_8));
     android.widget.Toast.makeText(this,"Backup saved / Backup salvato",android.widget.Toast.LENGTH_LONG).show();
    }catch(Exception e){android.widget.Toast.makeText(this,"Backup failed / Backup non riuscito",android.widget.Toast.LENGTH_LONG).show();}
   }
  }
  if(request==AUTH){authenticating=false;unlocked=result==RESULT_OK;if(unlocked)getBridge().getWebView().setVisibility(android.view.View.VISIBLE);else finish();}
 }
 public class DiaryLock {
  @JavascriptInterface public boolean enabled(){return protectedDiary();}
  @JavascriptInterface public boolean setEnabled(boolean enabled){
   android.app.KeyguardManager km=(android.app.KeyguardManager)getSystemService(KEYGUARD_SERVICE);
   if(enabled&&!km.isDeviceSecure())return false;
   if(!enabled&&protectedDiary()&&!unlocked)return false;
   unlocked=true;return getPreferences(MODE_PRIVATE).edit().putBoolean("locked",enabled).commit();
  }
 }
 private void applySystemBarContrast(){
  android.view.Window w=getWindow();
  int cream=android.graphics.Color.parseColor("#F2EFE6");
  w.setStatusBarColor(cream);w.setNavigationBarColor(cream);
  if(android.os.Build.VERSION.SDK_INT>=30){
   android.view.WindowInsetsController controller=w.getInsetsController();
   if(controller!=null){int flags=android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;controller.setSystemBarsAppearance(flags,flags);}
  }else if(android.os.Build.VERSION.SDK_INT>=26){
   android.view.View decor=w.getDecorView();decor.setSystemUiVisibility(decor.getSystemUiVisibility()|android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
  }
 }
 @Override public void onWindowFocusChanged(boolean hasFocus){super.onWindowFocusChanged(hasFocus);if(hasFocus)applySystemBarContrast();}
 @Override public void onCreate(Bundle state) {
  super.onCreate(state);
  applySystemBarContrast();
  android.view.View root=getBridge().getWebView();
  if(android.os.Build.VERSION.SDK_INT>=30){
   root.setOnApplyWindowInsetsListener((v,insets)->{
    android.graphics.Insets bars=insets.getInsets(android.view.WindowInsets.Type.systemBars()|android.view.WindowInsets.Type.displayCutout());
    v.setPadding(bars.left,bars.top,bars.right,bars.bottom);
    return insets;
   });
   root.requestApplyInsets();
  }
  getBridge().getWebView().addJavascriptInterface(new DiaryPrint(), "AndroidPrint");
  getBridge().getWebView().addJavascriptInterface(new DiaryLock(), "AndroidLock");
  getBridge().getWebView().addJavascriptInterface(new DiaryDrive(), "AndroidDrive");
  if(protectedDiary())getBridge().getWebView().setVisibility(android.view.View.INVISIBLE);
 }
 public class DiaryPrint {
 @JavascriptInterface public void exportPdf(String encoded,String name){runOnUiThread(()->{try{if(pendingPdf!=null)return;pendingPdf=android.util.Base64.decode(encoded,2);android.content.Intent i=new android.content.Intent(android.content.Intent.ACTION_CREATE_DOCUMENT);i.addCategory(android.content.Intent.CATEGORY_OPENABLE);i.setType("application/pdf");i.putExtra(android.content.Intent.EXTRA_TITLE,name);startActivityForResult(i,504);}catch(Exception e){pendingPdf=null;android.widget.Toast.makeText(MainActivity.this,"PDF unavailable",1).show();}});}

  @JavascriptInterface public void exportBackup(String payload){
   runOnUiThread(()->{
    if(pendingBackup!=null)return;
    pendingBackup=payload;
    android.content.Intent i=new android.content.Intent(android.content.Intent.ACTION_CREATE_DOCUMENT);
    i.addCategory(android.content.Intent.CATEGORY_OPENABLE);
    i.setType("application/json");
    i.putExtra(android.content.Intent.EXTRA_TITLE,"letters-backup.json");
    try{startActivityForResult(i,EXPORT);}catch(Exception e){pendingBackup=null;android.widget.Toast.makeText(MainActivity.this,"Backup unavailable",android.widget.Toast.LENGTH_LONG).show();}
   });
  }
  @JavascriptInterface public void printDiary() {
   runOnUiThread(() -> {
    PrintManager manager = (PrintManager)getSystemService(Context.PRINT_SERVICE);
    manager.print("Letters for Tomorrow", getBridge().getWebView().createPrintDocumentAdapter("Letters for Tomorrow"), new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
   });
  }
 }
}
