package com.lettersfortomorrow.app;
import android.content.Context;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.JavascriptInterface;
import com.getcapacitor.BridgeActivity;
public class MainActivity extends BridgeActivity {
 private boolean unlocked=false, authenticating=false;
 private final int AUTH=501;
 private boolean protectedDiary(){return getPreferences(MODE_PRIVATE).getBoolean("locked",false);}
 private void lockIfNeeded(){
  if(!protectedDiary()||unlocked||authenticating)return;
  getBridge().getWebView().setVisibility(android.view.View.INVISIBLE);
  android.app.KeyguardManager km=(android.app.KeyguardManager)getSystemService(KEYGUARD_SERVICE);
  android.content.Intent intent=km.createConfirmDeviceCredentialIntent("Letters for Tomorrow","Unlock your diaries");
  if(intent!=null){authenticating=true;startActivityForResult(intent,AUTH);}
 }
 @Override protected void onResume(){super.onResume();lockIfNeeded();}
 @Override protected void onStop(){super.onStop();if(!authenticating&&protectedDiary()){unlocked=false;getBridge().getWebView().setVisibility(android.view.View.INVISIBLE);}}
 @Override protected void onActivityResult(int request,int result,android.content.Intent data){
  super.onActivityResult(request,result,data);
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
 @Override public void onCreate(Bundle state) {
  super.onCreate(state);
  getBridge().getWebView().addJavascriptInterface(new DiaryPrint(), "AndroidPrint");
  getBridge().getWebView().addJavascriptInterface(new DiaryLock(), "AndroidLock");
  if(protectedDiary())getBridge().getWebView().setVisibility(android.view.View.INVISIBLE);
 }
 public class DiaryPrint {
  @JavascriptInterface public void printDiary() {
   runOnUiThread(() -> {
    PrintManager manager = (PrintManager)getSystemService(Context.PRINT_SERVICE);
    manager.print("Letters for Tomorrow", getBridge().getWebView().createPrintDocumentAdapter("Letters for Tomorrow"), new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
   });
  }
 }
}
