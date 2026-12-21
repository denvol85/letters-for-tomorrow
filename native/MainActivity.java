package com.lettersfortomorrow.app;
import android.content.Context;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.JavascriptInterface;
import com.getcapacitor.BridgeActivity;
public class MainActivity extends BridgeActivity {
 private boolean unlocked=false, authenticating=false;
 private com.android.billingclient.api.BillingClient billingClient;
 private com.android.billingclient.api.ProductDetails premiumProduct;
 private volatile boolean billingReady=false;
 private volatile boolean productReady=false;
 private volatile String premiumPrice="";
 private volatile String billingDiagnostic="Google Play: connecting";
 private String premiumOfferToken="";
 private boolean billingConnecting=false,productQueryBusy=false,purchasesQueryBusy=false,purchasesQueryAgain=false,restoreRequested=false;
 private void billingStatus(String value){billingDiagnostic=value;commerceEvent("billingStatus",value);}
 private String billingResult(com.android.billingclient.api.BillingResult r){return "Google Play "+r.getResponseCode()+": "+r.getDebugMessage();}
 private static final String PREMIUM_ID="premium_lifetime";
 private void commerceEvent(String type,String value){runOnUiThread(()->getBridge().getWebView().evaluateJavascript("window.commerceEvent&&window.commerceEvent("+org.json.JSONObject.quote(type)+","+org.json.JSONObject.quote(value)+")",null));}
 private void failPendingRestore(){
  if(restoreRequested){restoreRequested=false;commerceEvent("restoreResult","error");}
 }
 private void checkPremium(){
  if(adDestroyed||billingClient==null||!billingReady)return;
  if(purchasesQueryBusy){purchasesQueryAgain=true;return;}
  purchasesQueryBusy=true;
  final boolean restoring=restoreRequested;restoreRequested=false;
  billingClient.queryPurchasesAsync(com.android.billingclient.api.QueryPurchasesParams.newBuilder().setProductType(com.android.billingclient.api.BillingClient.ProductType.INAPP).build(),(result,purchases)->runOnUiThread(()->{
   purchasesQueryBusy=false;if(adDestroyed)return;
   if(result.getResponseCode()!=com.android.billingclient.api.BillingClient.BillingResponseCode.OK||purchases==null){
    billingStatus(billingResult(result));
    if(restoring)commerceEvent("restoreResult","error");
   }else{
    boolean owned=false,pending=false;
    for(com.android.billingclient.api.Purchase purchase:purchases){
     if(!purchase.getProducts().contains(PREMIUM_ID))continue;
     if(purchase.getPurchaseState()==com.android.billingclient.api.Purchase.PurchaseState.PENDING)pending=true;
     if(purchase.getPurchaseState()==com.android.billingclient.api.Purchase.PurchaseState.PURCHASED){
      owned=true;
      if(!purchase.isAcknowledged())billingClient.acknowledgePurchase(com.android.billingclient.api.AcknowledgePurchaseParams.newBuilder().setPurchaseToken(purchase.getPurchaseToken()).build(),(ack)->{if(ack.getResponseCode()!=com.android.billingclient.api.BillingClient.BillingResponseCode.OK)commerceEvent("error","Purchase acknowledgement failed");});
     }
    }
    getPreferences(MODE_PRIVATE).edit().putBoolean("premiumVerifiedOwned",owned).apply();
    commerceEvent("entitlement",owned?"true":"false");
    adEntitlementKnown=true;refreshBanner();
    if(restoring)commerceEvent("restoreResult",owned?"owned":pending?"pending":"none");
   }
   if(purchasesQueryAgain||restoreRequested){purchasesQueryAgain=false;if(billingReady)checkPremium();else failPendingRestore();}
  }));
 }
 private void queryPremiumProduct(){
  if(!billingReady||billingClient==null||productQueryBusy)return;
  productQueryBusy=true;billingStatus("Checking premium_lifetime");
  java.util.List<com.android.billingclient.api.QueryProductDetailsParams.Product> list=java.util.Collections.singletonList(com.android.billingclient.api.QueryProductDetailsParams.Product.newBuilder().setProductId(PREMIUM_ID).setProductType(com.android.billingclient.api.BillingClient.ProductType.INAPP).build());
  billingClient.queryProductDetailsAsync(com.android.billingclient.api.QueryProductDetailsParams.newBuilder().setProductList(list).build(),(r,queryResult)->runOnUiThread(()->{
   productQueryBusy=false;if(adDestroyed)return;
   java.util.List<com.android.billingclient.api.ProductDetails> details=queryResult.getProductDetailsList();
   premiumProduct=null;productReady=false;premiumPrice="";premiumOfferToken="";
   if(r.getResponseCode()==com.android.billingclient.api.BillingClient.BillingResponseCode.OK&&details!=null&&!details.isEmpty()){
    com.android.billingclient.api.ProductDetails p=details.get(0);
    com.android.billingclient.api.ProductDetails.OneTimePurchaseOfferDetails offer=p.getOneTimePurchaseOfferDetails();
    if(offer!=null){premiumProduct=p;premiumPrice=offer.getFormattedPrice();premiumOfferToken=offer.getOfferToken();productReady=true;billingStatus("OK");}
    else billingStatus("premium_lifetime: no compatible purchase option");
   }else{
    String message=billingResult(r);
    for(com.android.billingclient.api.UnfetchedProduct missing:queryResult.getUnfetchedProductList())message+=" | "+missing.getProductId()+" status "+missing.getStatusCode();
    billingStatus(message);
   }
   commerceEvent("price",premiumPrice);commerceEvent("ready",productReady?"true":"false");checkPremium();
  }));
 }
 private void connectBilling(){
  if(adDestroyed||billingConnecting)return;
  if(billingClient==null)billingClient=com.android.billingclient.api.BillingClient.newBuilder(this).setListener((result,purchases)->runOnUiThread(()->{
   if(result.getResponseCode()==com.android.billingclient.api.BillingClient.BillingResponseCode.OK&&purchases!=null)checkPremium();
   else if(result.getResponseCode()!=com.android.billingclient.api.BillingClient.BillingResponseCode.USER_CANCELED){billingStatus(billingResult(result));commerceEvent("purchaseResult","error");}
  })).enablePendingPurchases(com.android.billingclient.api.PendingPurchasesParams.newBuilder().enableOneTimeProducts().build()).enableAutoServiceReconnection().build();
  if(billingClient.isReady()){billingReady=true;queryPremiumProduct();if(restoreRequested)checkPremium();return;}
  billingConnecting=true;billingReady=false;
  billingClient.startConnection(new com.android.billingclient.api.BillingClientStateListener(){
   @Override public void onBillingSetupFinished(com.android.billingclient.api.BillingResult result){runOnUiThread(()->{
    billingConnecting=false;if(adDestroyed)return;
    billingReady=result.getResponseCode()==com.android.billingclient.api.BillingClient.BillingResponseCode.OK;
    if(billingReady){queryPremiumProduct();if(restoreRequested)checkPremium();}else{productReady=false;commerceEvent("ready","false");billingStatus(billingResult(result));failPendingRestore();}
   });}
   @Override public void onBillingServiceDisconnected(){runOnUiThread(()->{billingConnecting=false;billingReady=false;productReady=false;commerceEvent("ready","false");billingStatus("Google Play disconnected");failPendingRestore();});}
  });
 }
 public class DiaryCommerce {
  @JavascriptInterface public void purchase(){runOnUiThread(()->{
   if(!billingReady||premiumProduct==null||!productReady){commerceEvent("purchaseResult","error");return;}
   com.android.billingclient.api.BillingFlowParams.ProductDetailsParams.Builder productBuilder=com.android.billingclient.api.BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(premiumProduct);
   if(premiumOfferToken!=null&&!premiumOfferToken.isEmpty())productBuilder.setOfferToken(premiumOfferToken);
   com.android.billingclient.api.BillingFlowParams.ProductDetailsParams product=productBuilder.build();
   com.android.billingclient.api.BillingResult launched=billingClient.launchBillingFlow(MainActivity.this,com.android.billingclient.api.BillingFlowParams.newBuilder().setProductDetailsParamsList(java.util.Collections.singletonList(product)).build());if(launched.getResponseCode()==com.android.billingclient.api.BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED)checkPremium();else if(launched.getResponseCode()!=com.android.billingclient.api.BillingClient.BillingResponseCode.OK&&launched.getResponseCode()!=com.android.billingclient.api.BillingClient.BillingResponseCode.USER_CANCELED){billingStatus(billingResult(launched));commerceEvent("purchaseResult","error");}
  });}
  @JavascriptInterface public void refreshBilling(){runOnUiThread(()->connectBilling());}
  @JavascriptInterface public boolean cachedPremium(){return getPreferences(MODE_PRIVATE).getBoolean("premiumVerifiedOwned",false);}
  @JavascriptInterface public boolean productAvailable(){return productReady;}
  @JavascriptInterface public String formattedPrice(){return premiumPrice;}
  @JavascriptInterface public void restore(){runOnUiThread(()->{if(adDestroyed)return;restoreRequested=true;if(billingReady&&billingClient!=null&&billingClient.isReady())checkPremium();else connectBilling();});}
  @JavascriptInterface public void setLibraryVisible(boolean visible){runOnUiThread(()->{if(adLibraryVisible!=visible){adLibraryVisible=visible;refreshBanner();}});}
  @JavascriptInterface public boolean adPrivacyRequired(){return adPrivacyRequired;}
  @JavascriptInterface public void adPrivacyOptions(){runOnUiThread(()->openAdPrivacyOptions());}

 }

 // AdMob: development builds use Google's demo unit exclusively. Never use live ads for testing.
 private static final String HOME_BANNER_TEST="ca-app-pub-3940256099942544/9214589741";
 private static final String HOME_BANNER_LIVE="ca-app-pub-9384231748185528/5194001673";
 private static final boolean ADS_TEST_ONLY=true;
 private boolean adLibraryVisible=false,adForeground=false,adEntitlementKnown=false,adConsentStarted=false,adConsentUpdated=false,adConsentComplete=false,adConsentBusy=false,adsInitializing=false,adsInitialized=false,adDestroyed=false;
 private volatile boolean adPrivacyRequired=false;
 private boolean adPrivacyRequested=false;
 private com.google.android.ump.ConsentInformation adConsent;
 private com.google.android.gms.ads.AdView homeBanner;
 private android.view.View bannerReservedView;
 private int bannerOriginalBottom=0;
 private long nextBannerAttempt=0;
 private boolean mayShowBanner(){
  return !adDestroyed&&adForeground&&adLibraryVisible&&hasWindowFocus()&&adEntitlementKnown&&!getPreferences(MODE_PRIVATE).getBoolean("premiumVerifiedOwned",false)&&(!protectedDiary()||unlocked)&&!authenticating;
 }
 private void updateAdPrivacy(){
  adPrivacyRequired=adConsent!=null&&adConsent.getPrivacyOptionsRequirementStatus()==com.google.android.ump.ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
  commerceEvent("adPrivacy",adPrivacyRequired?"true":"false");
 }
 private boolean consentUiReady(){
  return !adDestroyed&&adForeground&&hasWindowFocus()&&(!protectedDiary()||unlocked)&&!authenticating;
 }
 private void requestAdConsent(){
  if(adConsentStarted||adConsentBusy||!consentUiReady())return;
  adConsentStarted=true;adConsentBusy=true;
  adConsent=com.google.android.ump.UserMessagingPlatform.getConsentInformation(this);
  com.google.android.ump.ConsentRequestParameters params=new com.google.android.ump.ConsentRequestParameters.Builder().build();
  adConsent.requestConsentInfoUpdate(this,params,()->{
   if(adDestroyed)return;adConsentUpdated=true;adConsentBusy=false;updateAdPrivacy();
   refreshBanner();
  },error->{if(adDestroyed)return;adConsentBusy=false;adConsentUpdated=false;adConsentComplete=false;updateAdPrivacy();commerceEvent("adStatus","UMP "+error.getErrorCode()+": "+error.getMessage());if(adPrivacyRequested){adPrivacyRequested=false;commerceEvent("adPrivacyError","Unable to update consent.");}});
 }
 private void showRequiredConsent(){
  if(adConsentBusy||adConsentComplete||!mayShowBanner())return;
  adConsentBusy=true;
  com.google.android.ump.UserMessagingPlatform.loadAndShowConsentFormIfRequired(this,error->{
   adConsentBusy=false;if(adDestroyed)return;updateAdPrivacy();
   adConsentComplete=error==null;
   if(adConsentComplete)refreshBanner();else{adConsentUpdated=false;commerceEvent("adStatus","UMP "+error.getErrorCode()+": "+error.getMessage());if(adPrivacyRequested){adPrivacyRequested=false;commerceEvent("adPrivacyError","Unable to load consent.");}}
  });
 }
 private void openAdPrivacyOptions(){
  if(adDestroyed||adPrivacyRequested)return;
  adPrivacyRequested=true;
  commerceEvent("adPrivacyProgress","loading");
  if(!adConsentBusy&&!adConsentUpdated)adConsentStarted=false;
  refreshBanner();
 }
 private void showRequestedAdPrivacyOptions(){
  if(!adPrivacyRequested||adConsentBusy||!adConsentUpdated||!consentUiReady())return;
  adPrivacyRequested=false;
  if(adConsent==null||!adPrivacyRequired){commerceEvent("adPrivacyUnavailable","not_required");return;}
  removeHomeBanner();adConsentBusy=true;
  com.google.android.ump.UserMessagingPlatform.showPrivacyOptionsForm(this,error->{
   adConsentBusy=false;if(adDestroyed)return;updateAdPrivacy();
   if(error!=null){
    adConsentComplete=false;adConsentUpdated=false;
    commerceEvent("adPrivacyError","UMP "+error.getErrorCode()+": "+error.getMessage());
    return;
   }
   adConsentComplete=true;commerceEvent("adPrivacyDone","ok");refreshBanner();
  });
 }
 private void removeHomeBanner(){
  if(homeBanner!=null){com.google.android.gms.ads.AdView old=homeBanner;homeBanner=null;
   if(old.getParent() instanceof android.view.ViewGroup)((android.view.ViewGroup)old.getParent()).removeView(old);
   old.destroy();}
  if(bannerReservedView!=null){
   android.view.ViewGroup.LayoutParams lp=bannerReservedView.getLayoutParams();
   if(lp instanceof android.view.ViewGroup.MarginLayoutParams){((android.view.ViewGroup.MarginLayoutParams)lp).bottomMargin=bannerOriginalBottom;bannerReservedView.setLayoutParams(lp);}
   bannerReservedView=null;
  }
 }
 private void refreshBanner(){
  // Consent status and explicit privacy choices are independent of serving ads.
  // Premium never shows a banner or an unsolicited consent form.
  if(!adConsentStarted&&!adConsentBusy&&consentUiReady()&&(adEntitlementKnown||adPrivacyRequested))requestAdConsent();
  if(adPrivacyRequested&&!adConsentBusy&&adConsentUpdated&&consentUiReady())showRequestedAdPrivacyOptions();
  if(!mayShowBanner()||adConsentBusy){removeHomeBanner();return;}
  if(!adConsentStarted)return;
  if(!adConsentComplete){if(adConsentUpdated&&adConsent!=null)showRequiredConsent();return;}
  if(adConsent==null||!adConsent.canRequestAds()){removeHomeBanner();return;}
  if(!adsInitialized){
   if(!adsInitializing){adsInitializing=true;com.google.android.gms.ads.MobileAds.initialize(this,status->runOnUiThread(()->{adsInitializing=false;adsInitialized=true;refreshBanner();}));}
   return;
  }
  if(homeBanner!=null||android.os.SystemClock.elapsedRealtime()<nextBannerAttempt)return;
  android.view.View root=findViewById(android.R.id.content);
  if(!(root instanceof android.widget.FrameLayout)||root.getWidth()<=0)return;
  android.widget.FrameLayout container=(android.widget.FrameLayout)root;
  android.view.View content=getBridge().getWebView();
  while(content.getParent() instanceof android.view.View&&content.getParent()!=container)content=(android.view.View)content.getParent();
  if(content.getParent()!=container||!(content.getLayoutParams() instanceof android.widget.FrameLayout.LayoutParams))return;
  int width=(int)((container.getWidth()-container.getPaddingLeft()-container.getPaddingRight())/getResources().getDisplayMetrics().density);
  if(width<320)return;
  // Fixed standard height prevents the ad covering content or moving editor controls.
  com.google.android.gms.ads.AdSize size=com.google.android.gms.ads.AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(this,width);
  int height=size.getHeightInPixels(this);if(height<=0)return;
  com.google.android.gms.ads.AdView ad=new com.google.android.gms.ads.AdView(this);
  ad.setAdUnitId(ADS_TEST_ONLY?HOME_BANNER_TEST:HOME_BANNER_LIVE);ad.setAdSize(size);
  final android.view.View reserved=content;
  homeBanner=ad;
  ad.setAdListener(new com.google.android.gms.ads.AdListener(){
   @Override public void onAdLoaded(){
    if(homeBanner!=ad)return;
    if(!mayShowBanner()||adConsentBusy||!adConsent.canRequestAds()){removeHomeBanner();return;}
    android.widget.FrameLayout.LayoutParams contentParams=(android.widget.FrameLayout.LayoutParams)reserved.getLayoutParams();
    if(bannerReservedView==null){bannerOriginalBottom=contentParams.bottomMargin;bannerReservedView=reserved;contentParams.bottomMargin=bannerOriginalBottom+height;reserved.setLayoutParams(contentParams);}
    ad.setVisibility(android.view.View.VISIBLE);
   }
   @Override public void onAdFailedToLoad(com.google.android.gms.ads.LoadAdError error){
    if(homeBanner!=ad)return;nextBannerAttempt=android.os.SystemClock.elapsedRealtime()+60000;removeHomeBanner();
   }
  });
  android.widget.FrameLayout.LayoutParams lp=new android.widget.FrameLayout.LayoutParams(android.view.ViewGroup.LayoutParams.MATCH_PARENT,height,android.view.Gravity.BOTTOM|android.view.Gravity.CENTER_HORIZONTAL);
  ad.setVisibility(android.view.View.INVISIBLE);container.addView(ad,lp);
  ad.loadAd(new com.google.android.gms.ads.AdRequest.Builder().build());
 }

 private final int AUTH=501, EXPORT=502;
 private String pendingBackup; private byte[] pendingPdf;
 private static final int EXPORT_ZIP=692;
 private java.io.File pendingZip; private java.io.OutputStream zipStream; private boolean zipPicker=false;
 private synchronized void clearZip(){if(zipStream!=null){try{zipStream.close();}catch(Exception ignored){}zipStream=null;}if(pendingZip!=null){pendingZip.delete();pendingZip=null;}zipPicker=false;}
 private volatile String driveToken; private volatile boolean driveBusy=false;
 private void driveEvent(String type,String value){runOnUiThread(()->getBridge().getWebView().evaluateJavascript("window.driveEvent&&window.driveEvent("+org.json.JSONObject.quote(type)+","+org.json.JSONObject.quote(value)+")",null));}
 private String pendingDriveAccount=null;
 private String selectedDriveAccount(){return getPreferences(MODE_PRIVATE).getString("driveAccount","");}
 private com.google.android.gms.auth.api.identity.AuthorizationRequest driveAuthorizationRequest(String account){
  com.google.android.gms.auth.api.identity.AuthorizationRequest.Builder b=com.google.android.gms.auth.api.identity.AuthorizationRequest.builder().setRequestedScopes(java.util.Arrays.asList(new com.google.android.gms.common.api.Scope("https://www.googleapis.com/auth/drive.file"),new com.google.android.gms.common.api.Scope("https://www.googleapis.com/auth/drive.appdata")));
  if(account!=null&&!account.isEmpty())b.setAccount(new android.accounts.Account(account,"com.google"));
  return b.build();
 }
 private void authorized(com.google.android.gms.auth.api.identity.AuthorizationResult r){
  if(r.getAccessToken()==null){pendingDriveAccount=null;driveEvent("error","Google authorization failed");return;}
  if(pendingDriveAccount!=null){getPreferences(MODE_PRIVATE).edit().putString("driveAccount",pendingDriveAccount).apply();pendingDriveAccount=null;}
  driveToken=r.getAccessToken();driveEvent("connected",selectedDriveAccount());
 }
 private void authorizeDrive(String account){
  pendingDriveAccount=account;
  com.google.android.gms.auth.api.identity.Identity.getAuthorizationClient(this).authorize(driveAuthorizationRequest(account)).addOnSuccessListener(r->{if(r.hasResolution()){try{startIntentSenderForResult(r.getPendingIntent().getIntentSender(),503,null,0,0,0);}catch(Exception e){pendingDriveAccount=null;driveEvent("error","Authorization failed");}}else authorized(r);}).addOnFailureListener(e->{pendingDriveAccount=null;driveEvent("error","Google authorization failed");});
 }
 private void chooseDriveAccount(){
  if(driveBusy||pendingDriveAccount!=null){driveEvent("error","Drive busy");return;}
  if(driveToken!=null){driveEvent("error","Disconnect Google Drive first / Scollega prima Google Drive");return;}
  try{startActivityForResult(com.google.android.gms.common.AccountPicker.newChooseAccountIntent(null,null,new String[]{"com.google"},true,null,null,null,null),513);}
  catch(Exception e){driveEvent("error","Google account picker unavailable / Selezione account Google non disponibile");}
 }
 private String freshDriveToken(boolean invalidate) throws Exception {
 String old=driveToken;
 if(invalidate && old!=null) com.google.android.gms.auth.GoogleAuthUtil.clearToken(this,old);
 com.google.android.gms.auth.api.identity.AuthorizationRequest req=driveAuthorizationRequest(selectedDriveAccount());
 com.google.android.gms.auth.api.identity.AuthorizationResult result=com.google.android.gms.tasks.Tasks.await(com.google.android.gms.auth.api.identity.Identity.getAuthorizationClient(this).authorize(req),30,java.util.concurrent.TimeUnit.SECONDS);
 if(result.hasResolution()||result.getAccessToken()==null)throw new java.io.IOException("Reconnect Google Drive / Ricollega Google Drive");
 return driveToken=result.getAccessToken();
 }
 private String driveRequest(String url,String method,String body,String mime)throws Exception{
 try{return driveRequestOnce(url,method,body,mime);}catch(java.io.IOException e){if(!"Drive HTTP 401".equals(e.getMessage()))throw e;freshDriveToken(true);return driveRequestOnce(url,method,body,mime);}
 }
 private String driveRequestOnce(String url,String method,String body,String mime)throws Exception{java.net.HttpURLConnection c=(java.net.HttpURLConnection)new java.net.URL(url).openConnection();try{c.setConnectTimeout(20000);c.setReadTimeout(60000);c.setRequestMethod(method);c.setRequestProperty("Authorization","Bearer "+driveToken);if(body!=null){c.setDoOutput(true);c.setRequestProperty("Content-Type",mime);try(java.io.OutputStream o=c.getOutputStream()){o.write(body.getBytes(java.nio.charset.StandardCharsets.UTF_8));}}int status=c.getResponseCode();if(status<200||status>=300)throw new java.io.IOException("Drive HTTP "+status);try(java.io.InputStream in=c.getInputStream();java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream()){byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1)out.write(b,0,n);return out.toString("UTF-8");}}finally{c.disconnect();}}
 private String driveFolder(String name,String parent,String tag)throws Exception{
 String q="trashed = false and mimeType = 'application/vnd.google-apps.folder' and appProperties has { key='lftFolder' and value='"+tag+"' }"+(parent==null?"":" and '"+parent+"' in parents");
 String url="https://www.googleapis.com/drive/v3/files";
 org.json.JSONArray files=new org.json.JSONObject(driveRequest(url+"?q="+java.net.URLEncoder.encode(q,"UTF-8")+"&fields=files(id)&pageSize=100","GET",null,null)).getJSONArray("files");
 if(files.length()>0)return files.getJSONObject(0).getString("id");
 org.json.JSONObject meta=new org.json.JSONObject().put("name",name).put("mimeType","application/vnd.google-apps.folder").put("appProperties",new org.json.JSONObject().put("lftFolder",tag));
 if(parent!=null)meta.put("parents",new org.json.JSONArray().put(parent));
 return new org.json.JSONObject(driveRequest(url+"?fields=id","POST",meta.toString(),"application/json")).getString("id");
 }
 private String backupFolder()throws Exception{return driveFolder("Backup",driveFolder("Letters for Tomorrow",null,"root"),"backup");}
 private String pdfFolder()throws Exception{return driveFolder("PDF",driveFolder("Letters for Tomorrow",null,"root"),"pdf");}
 private void pruneBackups(String folder,String newest)throws Exception{
 String q="trashed = false and '"+folder+"' in parents and appProperties has { key='lftBackup' and value='1' }";
 String base="https://www.googleapis.com/drive/v3/files",next=null;
 java.util.ArrayList<String> ids=new java.util.ArrayList<>();
 do{org.json.JSONObject result=new org.json.JSONObject(driveRequest(base+"?q="+java.net.URLEncoder.encode(q,"UTF-8")+"&orderBy=createdTime%20desc&pageSize=100&fields=nextPageToken,files(id)"+(next==null?"":"&pageToken="+java.net.URLEncoder.encode(next,"UTF-8")),"GET",null,null));org.json.JSONArray a=result.getJSONArray("files");for(int j=0;j<a.length();j++)ids.add(a.getJSONObject(j).getString("id"));next=result.optString("nextPageToken",null);}while(next!=null&&!next.isEmpty());
 if(!ids.contains(newest))return;
 ids.remove(newest);for(int j=4;j<ids.size();j++)driveRequest(base+"/"+ids.get(j),"PATCH","{\"trashed\":true}","application/json");
 }
 private javax.crypto.SecretKey backupKey() throws Exception {
 java.security.KeyStore ks=java.security.KeyStore.getInstance("AndroidKeyStore");ks.load(null);
 String alias="lft-drive-password-v1";
 if(!ks.containsAlias(alias)){javax.crypto.KeyGenerator g=javax.crypto.KeyGenerator.getInstance("AES","AndroidKeyStore");g.init(new android.security.keystore.KeyGenParameterSpec.Builder(alias,android.security.keystore.KeyProperties.PURPOSE_ENCRYPT|android.security.keystore.KeyProperties.PURPOSE_DECRYPT).setBlockModes("GCM").setEncryptionPaddings("NoPadding").setKeySize(256).build());g.generateKey();}
 return (javax.crypto.SecretKey)ks.getKey(alias,null);
 }
// Complete encrypted snapshots use separate tags, invisible to legacy backup pruning.
 private String completeQuery(String tag,String owner){
  if(!tag.equals("lftCompleteBackup")&&!tag.equals("lftCompleteSync")&&!tag.equals("lftBackup")&&!tag.equals("lftSync"))throw new IllegalArgumentException("Invalid snapshot type");
  if(owner!=null&&!owner.matches("[A-Za-z0-9_-]{1,100}"))throw new IllegalArgumentException("Invalid device");
  return "trashed = false and appProperties has { key='"+tag+"' and value='1' }"+(owner==null?"":" and appProperties has { key='device' and value='"+owner+"' }");
 }
 private org.json.JSONArray completeList(String tag,String owner)throws Exception{
  String base="https://www.googleapis.com/drive/v3/files",next=null;org.json.JSONArray all=new org.json.JSONArray();
  do{org.json.JSONObject result=new org.json.JSONObject(driveRequest(base+"?q="+java.net.URLEncoder.encode(completeQuery(tag,owner),"UTF-8")+"&orderBy=createdTime%20desc&pageSize=100&fields=nextPageToken,files(id,appProperties)"+(next==null?"":"&pageToken="+java.net.URLEncoder.encode(next,"UTF-8")),"GET",null,null));org.json.JSONArray a=result.getJSONArray("files");for(int i=0;i<a.length();i++)all.put(a.getJSONObject(i));next=result.optString("nextPageToken",null);}while(next!=null&&!next.isEmpty());return all;
 }
 private String completeDownload(String id)throws Exception{return driveRequest("https://www.googleapis.com/drive/v3/files/"+id+"?alt=media","GET",null,null);}
 private void completeUpload(String tag,String device,String payload)throws Exception{
  completeQuery(tag,device);if(payload.length()==0)throw new IllegalArgumentException("Empty snapshot");
  boolean sync=tag.equals("lftCompleteSync");String folder=driveFolder(sync?"Sync completo":"Backup completo",driveFolder("Letters for Tomorrow",null,"root"),sync?"complete-sync-v1":"complete-backup-v1");
  String boundary="lft_"+java.util.UUID.randomUUID();String name=(sync?"Sync_complete_":"Backup_complete_")+device+"_"+System.currentTimeMillis()+".json";
  String meta=new org.json.JSONObject().put("name",name).put("parents",new org.json.JSONArray().put(folder)).put("appProperties",new org.json.JSONObject().put(tag,"1").put("device",device)).toString();
  String body="--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+meta+"\r\n--"+boundary+"\r\nContent-Type: application/json\r\n\r\n"+payload+"\r\n--"+boundary+"--\r\n";
  String uploaded=driveRequest("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id","POST",body,"multipart/related; boundary="+boundary);
  // Retain only recent complete sync snapshots for the uploading device.
  // Never prune complete backups, legacy sync, PDF or QR exports here.
  if(sync){try{pruneCompleteSync(device,new org.json.JSONObject(uploaded).getString("id"));}catch(Exception cleanup){android.util.Log.w("LettersDrive","Sync retention failed",cleanup);}}
 }
 private void pruneCompleteSync(String device,String uploadedId)throws Exception{
  if(uploadedId==null||uploadedId.isEmpty())return;
  org.json.JSONArray files=completeList("lftCompleteSync",device);
  // Drive listing must confirm this successful upload before any cleanup.
  // Protect the most recent five copies of this device, including this upload.
  java.util.LinkedHashSet<String> ids=new java.util.LinkedHashSet<>();
  for(int i=0;i<files.length();i++){
   org.json.JSONObject f=files.getJSONObject(i),props=f.optJSONObject("appProperties");
   if(props==null||!"1".equals(props.optString("lftCompleteSync"))||!device.equals(props.optString("device")))return;
   String id=f.optString("id");if(id.isEmpty())return;ids.add(id);
  }
  java.util.ArrayList<String> ordered=new java.util.ArrayList<>(ids);
  int uploadedPosition=ordered.indexOf(uploadedId);
  if(uploadedPosition<0||uploadedPosition>=5)return;
  String base="https://www.googleapis.com/drive/v3/files/";
  for(int i=5;i<ordered.size();i++)driveRequest(base+ordered.get(i),"PATCH","{\"trashed\":true}","application/json");
 }
 private void completeEvent(String type,String value){
  runOnUiThread(()->{
   driveBusy=false;
   android.webkit.WebView web=getBridge().getWebView();String token=java.util.UUID.randomUUID().toString();
   web.evaluateJavascript("window.lftCloudStart&&window.lftCloudStart("+org.json.JSONObject.quote(token)+")",null);
   for(int i=0;i<value.length();i+=65536){String part=value.substring(i,Math.min(value.length(),i+65536));web.evaluateJavascript("window.lftCloudChunk&&window.lftCloudChunk("+org.json.JSONObject.quote(token)+","+org.json.JSONObject.quote(part)+")",null);}
   web.evaluateJavascript("window.lftCloudEnd&&window.lftCloudEnd("+org.json.JSONObject.quote(token)+","+org.json.JSONObject.quote(type)+")",null);
  });
 }

 // Export-only QR copies. Never share original backups or their parent folders.
 private java.io.File qrTemp; private java.io.OutputStream qrStream; private long qrLength; private String qrName,qrMime,qrRequest;private boolean qrProtected,qrUploading;private String qrRecoveryCode="",qrRecoveryTitle="",qrReplaceId="",qrShareKey="";private java.io.File qrRecoveryReadFile;private String qrRecoveryReadRequest="",qrRecoveryReadTarget="";
 private static final long QR_MAX=64L*1024*1024+2048;
 private synchronized void clearQr(){if(qrStream!=null){try{qrStream.close();}catch(Exception ignored){}qrStream=null;}if(qrTemp!=null){qrTemp.delete();qrTemp=null;}qrRequest=null;qrUploading=false;qrRecoveryCode="";qrRecoveryTitle="";qrReplaceId="";qrShareKey="";}
 private void qrEvent(String id,String url,String error){runOnUiThread(()->getBridge().getWebView().evaluateJavascript("window.lftQrUploadResult&&window.lftQrUploadResult("+org.json.JSONObject.quote(id)+","+org.json.JSONObject.quote(url)+","+org.json.JSONObject.quote(error)+")",null));}
 private boolean validQrShareKey(String key){return key!=null&&key.matches("[a-f0-9]{64}");}
 private String qrFileLink(org.json.JSONObject result)throws Exception{
  String id=result.getString("id"),link=result.optString("webViewLink","");
  if(link.isEmpty()){link="https://drive.google.com/file/d/"+id+"/view";String key=result.optString("resourceKey","");if(!key.isEmpty())link+="?resourcekey="+java.net.URLEncoder.encode(key,"UTF-8");}
  return link;
 }
 private boolean reusableQr(org.json.JSONObject f,String key,boolean protect,boolean recover){
  org.json.JSONObject props=f.optJSONObject("appProperties");org.json.JSONArray perms=f.optJSONArray("permissions");
  String mime=f.optString("mimeType");
  if(!validQrId(f.optString("id"))||f.optBoolean("trashed")||!f.optBoolean("ownedByMe")||props==null||!"1".equals(props.optString("lftQrCopy"))||!(recover?"1":"0").equals(props.optString("lftQrRecovery"))||!key.equals(props.optString("lftQrShareKey"))||!(protect?"application/octet-stream".equals(mime):mime.startsWith("audio/"))||perms==null)return false;
  String expected=props.optString("lftQrContentSha"),actual=f.optString("sha256Checksum");
  if(!expected.isEmpty()&&!actual.isEmpty()&&!expected.equalsIgnoreCase(actual))return false;
  for(int i=0;i<perms.length();i++){org.json.JSONObject perm=perms.optJSONObject(i);if(perm!=null&&"anyone".equals(perm.optString("type"))&&"reader".equals(perm.optString("role")))return true;}
  return false;
 }
 private String qrShareCacheKey(String key)throws Exception{
  // Account-scoped local hint only; always revalidate ownership and permissions in Drive.
  byte[] hash=java.security.MessageDigest.getInstance("SHA-256").digest(selectedDriveAccount().getBytes(java.nio.charset.StandardCharsets.UTF_8));
  return "qrShare_"+android.util.Base64.encodeToString(hash,android.util.Base64.NO_WRAP|android.util.Base64.URL_SAFE)+"_"+key;
 }
 private static final String QR_REUSE_FIELDS="id,ownedByMe,trashed,mimeType,appProperties,permissions(type,role),webViewLink,resourceKey,sha256Checksum";
 private String qrSha256(java.io.File file)throws Exception{
  java.security.MessageDigest digest=java.security.MessageDigest.getInstance("SHA-256");
  try(java.io.InputStream in=new java.io.FileInputStream(file)){byte[] bytes=new byte[65536];int n;while((n=in.read(bytes))!=-1)digest.update(bytes,0,n);}
  StringBuilder out=new StringBuilder();for(byte b:digest.digest())out.append(String.format(java.util.Locale.US,"%02x",b&255));return out.toString();
 }
 // Older plain export copies have no stable identity. Adopt only an exact
 // byte-for-byte match already shared by this account; never delete other copies.
 private String findLegacyPlainQr(String mime,String key,String sha)throws Exception{
  if(!validQrShareKey(key)||!mime.startsWith("audio/"))return "";
  String base="https://www.googleapis.com/drive/v3/files",q="trashed = false and 'me' in owners and appProperties has { key='lftQrCopy' and value='1' }",next="";
  do{
   String url=base+"?q="+java.net.URLEncoder.encode(q,"UTF-8")+"&fields=nextPageToken,files("+QR_REUSE_FIELDS+")&orderBy=createdTime&pageSize=100"+(next.isEmpty()?"":"&pageToken="+java.net.URLEncoder.encode(next,"UTF-8"));
   org.json.JSONObject response=new org.json.JSONObject(driveRequest(url,"GET",null,null));org.json.JSONArray files=response.getJSONArray("files");
   for(int i=0;i<files.length();i++){
    org.json.JSONObject f=files.getJSONObject(i),props=f.optJSONObject("appProperties");
    if(props==null||!props.optString("lftQrShareKey").isEmpty()||!mime.equals(f.optString("mimeType"))||!sha.equalsIgnoreCase(f.optString("sha256Checksum")))continue;
    props.put("lftQrShareKey",key).put("lftQrContentSha",sha);
    if(!reusableQr(f,key,false,false))continue;
    String id=f.getString("id");
    try{driveRequest(base+"/"+id,"PATCH",new org.json.JSONObject().put("appProperties",new org.json.JSONObject().put("lftQrShareKey",key).put("lftQrContentSha",sha)).toString(),"application/json");
     getPreferences(MODE_PRIVATE).edit().putString(qrShareCacheKey(key),id).apply();
    }catch(java.io.IOException e){android.util.Log.w("LettersDrive","QR legacy tag unavailable; using exact existing audio",e);}
    return qrFileLink(f);
   }
   next=response.optString("nextPageToken","");
  }while(!next.isEmpty());
  return "";
 }
 private String findReusableQr(String key,boolean protect,boolean recover)throws Exception{
  if(!validQrShareKey(key))return "";
  String base="https://www.googleapis.com/drive/v3/files",cacheKey=qrShareCacheKey(key);
  String cached=getPreferences(MODE_PRIVATE).getString(cacheKey,"");
  if(validQrId(cached)){
   try{org.json.JSONObject f=new org.json.JSONObject(driveRequest(base+"/"+cached+"?fields="+QR_REUSE_FIELDS,"GET",null,null));
    if(reusableQr(f,key,protect,recover))return qrFileLink(f);
   }catch(java.io.IOException e){if(!"Drive HTTP 404".equals(e.getMessage())&&!"Drive HTTP 410".equals(e.getMessage()))throw e;}
   getPreferences(MODE_PRIVATE).edit().remove(cacheKey).apply();
  }
  String q="trashed = false and 'me' in owners and appProperties has { key='lftQrShareKey' and value='"+key+"' }",next="";
  do{
   String url=base+"?q="+java.net.URLEncoder.encode(q,"UTF-8")+"&fields=nextPageToken,files("+QR_REUSE_FIELDS+")&orderBy=createdTime&pageSize=100"+(next.isEmpty()?"":"&pageToken="+java.net.URLEncoder.encode(next,"UTF-8"));
   org.json.JSONObject result=new org.json.JSONObject(driveRequest(url,"GET",null,null));org.json.JSONArray files=result.getJSONArray("files");
   for(int i=0;i<files.length();i++){org.json.JSONObject f=files.getJSONObject(i);if(reusableQr(f,key,protect,recover)){getPreferences(MODE_PRIVATE).edit().putString(cacheKey,f.getString("id")).apply();return qrFileLink(f);}}
   next=result.optString("nextPageToken","");
  }while(!next.isEmpty());
  return "";
 }
 private String qrUploadBytes(java.io.File file,String name,String mime,String folder,boolean recoverable,String shareKey,String shareSha)throws Exception{
  String boundary="lft_"+java.util.UUID.randomUUID();
  org.json.JSONObject props=new org.json.JSONObject().put("lftQrCopy","1").put("lftQrRecovery",recoverable?"1":"0");
  if(validQrShareKey(shareKey))props.put("lftQrShareKey",shareKey).put("lftQrContentSha",shareSha);
  String meta=new org.json.JSONObject().put("name",name).put("mimeType",mime).put("parents",new org.json.JSONArray().put(folder)).put("appProperties",props).toString();
  byte[] head=("--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+meta+"\r\n--"+boundary+"\r\nContent-Type: "+mime+"\r\n\r\n").getBytes(java.nio.charset.StandardCharsets.UTF_8);
  byte[] tail=("\r\n--"+boundary+"--\r\n").getBytes(java.nio.charset.StandardCharsets.UTF_8);
  java.net.HttpURLConnection c=(java.net.HttpURLConnection)new java.net.URL("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id").openConnection();
  try{c.setConnectTimeout(20000);c.setReadTimeout(120000);c.setRequestMethod("POST");c.setRequestProperty("Authorization","Bearer "+driveToken);c.setRequestProperty("Content-Type","multipart/related; boundary="+boundary);c.setDoOutput(true);c.setFixedLengthStreamingMode(head.length+file.length()+tail.length);
   try(java.io.OutputStream out=c.getOutputStream();java.io.InputStream in=new java.io.FileInputStream(file)){out.write(head);byte[] bytes=new byte[65536];int n;while((n=in.read(bytes))!=-1)out.write(bytes,0,n);out.write(tail);}
   int status=c.getResponseCode();if(status<200||status>=300)throw new java.io.IOException("Drive HTTP "+status);
   try(java.io.InputStream in=c.getInputStream();java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream()){byte[] bytes=new byte[8192];int n;while((n=in.read(bytes))!=-1)out.write(bytes,0,n);return new org.json.JSONObject(out.toString("UTF-8")).getString("id");}
  }finally{c.disconnect();}
 }
 private String qrUpload(java.io.File file,String name,String mime,boolean protect,String code,String title,String shareKey)throws Exception{
  // Check again just before uploading, including exports from a second device.
  if(validQrShareKey(shareKey)){String existing=findReusableQr(shareKey,protect,!code.isEmpty());if(!existing.isEmpty())return existing;}
  if(protect){byte[] prefix=new byte[9];try(java.io.DataInputStream in=new java.io.DataInputStream(new java.io.FileInputStream(file))){in.readFully(prefix);}String magic=new String(prefix,java.nio.charset.StandardCharsets.US_ASCII);if(!magic.equals("LFTVOICE1")&&!magic.equals("LFTVOICE2"))throw new java.io.IOException("Expected encrypted voice file");}
  String shareSha=validQrShareKey(shareKey)?qrSha256(file):"";
  if(!protect&&validQrShareKey(shareKey)){String old=findLegacyPlainQr(mime,shareKey,shareSha);if(!old.isEmpty())return old;}
  String folder=driveFolder("Ricordi vocali QR",driveFolder("Letters for Tomorrow",null,"root"),"qrCopies");
  String id=null,base="https://www.googleapis.com/drive/v3/files/";
  try{
   try{id=qrUploadBytes(file,name,mime,folder,!code.isEmpty(),shareKey,shareSha);}catch(java.io.IOException e){if(!"Drive HTTP 401".equals(e.getMessage()))throw e;freshDriveToken(true);id=qrUploadBytes(file,name,mime,folder,!code.isEmpty(),shareKey,shareSha);}
   if(!id.matches("[A-Za-z0-9_-]+"))throw new java.io.IOException("Invalid Drive file ID");
   if(!code.isEmpty())saveQrRecovery(id,code,title);
   driveRequest(base+id+"/permissions","POST",new org.json.JSONObject().put("type","anyone").put("role","reader").put("allowFileDiscovery",false).toString(),"application/json");
   org.json.JSONObject result=new org.json.JSONObject(driveRequest(base+id+"?fields=id,webViewLink,resourceKey","GET",null,null));
   if(validQrShareKey(shareKey))getPreferences(MODE_PRIVATE).edit().putString(qrShareCacheKey(shareKey),id).apply();
   return qrFileLink(result);
  }catch(Exception e){if(id!=null&&id.matches("[A-Za-z0-9_-]+"))try{driveRequest(base+id,"DELETE",null,null);}catch(Exception ignored){}throw e;}
 }
 // Recovery keys live only in the authenticated account's hidden appDataFolder.
 // No password or journal is saved in this vault. Existing keys are immutable.
 private String recoveryKeyRead(String id)throws Exception{
  if(!id.matches("[A-Za-z0-9_-]{10,150}"))throw new java.io.IOException("Invalid recovery key ID");
  String base="https://www.googleapis.com/drive/v3/files/"+id;
  org.json.JSONObject meta=new org.json.JSONObject(driveRequest(base+"?fields=id,spaces,appProperties,trashed","GET",null,null));
  if(meta.optBoolean("trashed")||!meta.optJSONArray("spaces").toString().contains("\"appDataFolder\"")||!"1".equals(meta.getJSONObject("appProperties").optString("lftRecoveryKey")))throw new java.io.IOException("Recovery key not available in this account");
  org.json.JSONObject data=new org.json.JSONObject(driveRequest(base+"?alt=media","GET",null,null));
  String raw=data.getString("key");
  if(data.optInt("version")!=1||android.util.Base64.decode(raw,android.util.Base64.NO_WRAP).length!=32)throw new java.io.IOException("Invalid recovery key");
  return new org.json.JSONObject().put("id",id).put("key",raw).toString();
 }
 private String recoveryKeyForDevice(String device)throws Exception{
  if(!device.matches("[A-Za-z0-9_-]{1,100}"))throw new java.io.IOException("Invalid device");
  String query="trashed = false and appProperties has { key='lftRecoveryKey' and value='1' } and appProperties has { key='device' and value='"+device+"' }";
  String base="https://www.googleapis.com/drive/v3/files";
  org.json.JSONArray files=new org.json.JSONObject(driveRequest(base+"?spaces=appDataFolder&q="+java.net.URLEncoder.encode(query,"UTF-8")+"&fields=files(id)&pageSize=100","GET",null,null)).getJSONArray("files");
  if(files.length()>0)return recoveryKeyRead(files.getJSONObject(0).getString("id"));
  byte[] bytes=new byte[32];new java.security.SecureRandom().nextBytes(bytes);
  String raw=android.util.Base64.encodeToString(bytes,android.util.Base64.NO_WRAP);java.util.Arrays.fill(bytes,(byte)0);
  String boundary="lft_"+java.util.UUID.randomUUID();
  String meta=new org.json.JSONObject().put("name","lft-recovery-key-"+device+".json").put("parents",new org.json.JSONArray().put("appDataFolder")).put("appProperties",new org.json.JSONObject().put("lftRecoveryKey","1").put("device",device)).toString();
  String data=new org.json.JSONObject().put("version",1).put("key",raw).toString();
  String body="--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+meta+"\r\n--"+boundary+"\r\nContent-Type: application/json\r\n\r\n"+data+"\r\n--"+boundary+"--\r\n";
  String id=new org.json.JSONObject(driveRequest("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id","POST",body,"multipart/related; boundary="+boundary)).getString("id");
  return recoveryKeyRead(id);
 }
 private void recoveryEvent(String request,String value,String error){runOnUiThread(()->getBridge().getWebView().evaluateJavascript("window.lftRecoveryResult&&window.lftRecoveryResult("+org.json.JSONObject.quote(request)+","+org.json.JSONObject.quote(value)+","+org.json.JSONObject.quote(error)+")",null));}

 // QR recovery secrets are stored only in the authenticated appDataFolder.
 private boolean validQrId(String id){return id!=null&&id.matches("[A-Za-z0-9_-]{10,150}");}
 private boolean validQrCode(String code){return code!=null&&code.matches("(?i)[a-f0-9]{32}");}
 private void saveQrRecovery(String fileId,String code,String title)throws Exception{
  if(!validQrId(fileId)||!validQrCode(code))throw new java.io.IOException("Invalid QR recovery data");
  String boundary="lft_"+java.util.UUID.randomUUID();
  String safeTitle=title==null?"Voice memory":title.replaceAll("[\\p{Cntrl}]"," ").trim();
  if(safeTitle.length()>160)safeTitle=safeTitle.substring(0,160);
  if(safeTitle.isEmpty())safeTitle="Voice memory";
  String meta=new org.json.JSONObject().put("name",safeTitle).put("parents",new org.json.JSONArray().put("appDataFolder")).put("appProperties",new org.json.JSONObject().put("lftQrRecovery","1").put("fileId",fileId)).toString();
  String data=new org.json.JSONObject().put("version",1).put("fileId",fileId).put("code",code).toString();
  String body="--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+meta+"\r\n--"+boundary+"\r\nContent-Type: application/json\r\n\r\n"+data+"\r\n--"+boundary+"--\r\n";
  driveRequest("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id","POST",body,"multipart/related; boundary="+boundary);
 }
 private org.json.JSONObject qrOwnerMeta(String id)throws Exception{
  if(!validQrId(id))throw new java.io.IOException("Invalid file ID");
  org.json.JSONObject m=new org.json.JSONObject(driveRequest("https://www.googleapis.com/drive/v3/files/"+id+"?fields=id,ownedByMe,trashed,mimeType,appProperties,capabilities(canEdit),size","GET",null,null));
  org.json.JSONObject p=m.optJSONObject("appProperties"),c=m.optJSONObject("capabilities");
  if(m.optBoolean("trashed")||!m.optBoolean("ownedByMe")||c==null||!c.optBoolean("canEdit")||p==null||!"1".equals(p.optString("lftQrCopy"))||!"1".equals(p.optString("lftQrRecovery"))||!"application/octet-stream".equals(m.optString("mimeType")))throw new java.io.IOException("Recoverable QR not owned by this Google account");
  return m;
 }
 private org.json.JSONObject readQrRecovery(String id)throws Exception{
  if(!validQrId(id))throw new java.io.IOException("Invalid recovery entry");
  String base="https://www.googleapis.com/drive/v3/files/"+id;
  org.json.JSONObject m=new org.json.JSONObject(driveRequest(base+"?fields=id,spaces,trashed,appProperties","GET",null,null));
  org.json.JSONObject p=m.optJSONObject("appProperties");
  if(m.optBoolean("trashed")||m.optJSONArray("spaces")==null||!m.optJSONArray("spaces").toString().contains("\"appDataFolder\"")||p==null||!"1".equals(p.optString("lftQrRecovery")))throw new java.io.IOException("Private recovery entry unavailable");
  org.json.JSONObject data=new org.json.JSONObject(driveRequest(base+"?alt=media","GET",null,null));
  String target=data.optString("fileId"),code=data.optString("code");
  if(data.optInt("version")!=1||!validQrId(target)||!target.equals(p.optString("fileId"))||!validQrCode(code))throw new java.io.IOException("Invalid recovery entry");
  qrOwnerMeta(target);return data;
 }
 private String listQrRecovery()throws Exception{
  String base="https://www.googleapis.com/drive/v3/files",query="trashed = false and appProperties has { key='lftQrRecovery' and value='1' }",next="";
  org.json.JSONArray result=new org.json.JSONArray();
  do{
   String url=base+"?spaces=appDataFolder&q="+java.net.URLEncoder.encode(query,"UTF-8")+"&fields=nextPageToken,files(id,name,createdTime,appProperties)&orderBy=createdTime%20desc&pageSize=100"+(next.isEmpty()?"":"&pageToken="+java.net.URLEncoder.encode(next,"UTF-8"));
   org.json.JSONObject response=new org.json.JSONObject(driveRequest(url,"GET",null,null));org.json.JSONArray files=response.getJSONArray("files");
   for(int i=0;i<files.length();i++){org.json.JSONObject f=files.getJSONObject(i),p=f.optJSONObject("appProperties");if(p!=null&&validQrId(f.optString("id"))&&validQrId(p.optString("fileId")))result.put(new org.json.JSONObject().put("id",f.getString("id")).put("fileId",p.getString("fileId")).put("title",f.optString("name")).put("created",f.optString("createdTime")));}
   next=response.optString("nextPageToken","");
  }while(!next.isEmpty());
  return result.toString();
 }
 private synchronized void clearQrRecoveryRead(){if(qrRecoveryReadFile!=null){qrRecoveryReadFile.delete();qrRecoveryReadFile=null;}qrRecoveryReadRequest="";qrRecoveryReadTarget="";}
 private void downloadQrCipher(String id,java.io.File file)throws Exception{
  for(int attempt=0;attempt<2;attempt++){
   java.net.HttpURLConnection c=(java.net.HttpURLConnection)new java.net.URL("https://www.googleapis.com/drive/v3/files/"+id+"?alt=media").openConnection();
   try{c.setConnectTimeout(20000);c.setReadTimeout(120000);c.setRequestProperty("Authorization","Bearer "+driveToken);int status=c.getResponseCode();if(status==401&&attempt==0){freshDriveToken(true);continue;}if(status!=200)throw new java.io.IOException("Drive HTTP "+status);
    try(java.io.InputStream in=c.getInputStream();java.io.OutputStream out=new java.io.FileOutputStream(file)){byte[] b=new byte[65536];long total=0;int n;while((n=in.read(b))!=-1){total+=n;if(total>QR_MAX)throw new java.io.IOException("QR file too large");out.write(b,0,n);}}return;
   }finally{c.disconnect();}
  }throw new java.io.IOException("Drive download failed");
 }
 private String replaceQrCipher(java.io.File file,String id)throws Exception{
  qrOwnerMeta(id);
  byte[] prefix=new byte[9];try(java.io.DataInputStream in=new java.io.DataInputStream(new java.io.FileInputStream(file))){in.readFully(prefix);}
  if(!"LFTVOICE2".equals(new String(prefix,java.nio.charset.StandardCharsets.US_ASCII)))throw new java.io.IOException("Expected recoverable encrypted audio");
  driveRequest("https://www.googleapis.com/drive/v3/files/"+id,"PATCH",new org.json.JSONObject().put("appProperties",new org.json.JSONObject().put("lftQrShareKey",org.json.JSONObject.NULL).put("lftQrContentSha",org.json.JSONObject.NULL)).toString(),"application/json");
  for(int attempt=0;attempt<2;attempt++){
   java.net.HttpURLConnection c=(java.net.HttpURLConnection)new java.net.URL("https://www.googleapis.com/upload/drive/v3/files/"+id+"?uploadType=media&fields=id").openConnection();
   try{c.setConnectTimeout(20000);c.setReadTimeout(120000);c.setRequestMethod("PATCH");c.setRequestProperty("Authorization","Bearer "+driveToken);c.setRequestProperty("Content-Type","application/octet-stream");c.setDoOutput(true);c.setFixedLengthStreamingMode(file.length());
    try(java.io.OutputStream out=c.getOutputStream();java.io.InputStream in=new java.io.FileInputStream(file)){byte[] b=new byte[65536];int n;while((n=in.read(b))!=-1)out.write(b,0,n);}
    int status=c.getResponseCode();if(status==401&&attempt==0){freshDriveToken(true);continue;}if(status<200||status>=300)throw new java.io.IOException("Drive HTTP "+status);return id;
   }finally{c.disconnect();}
  }throw new java.io.IOException("Drive update failed");
 }
 private void qrRecoveryEvent(String request,String value,String error){runOnUiThread(()->getBridge().getWebView().evaluateJavascript("window.lftQrRecoveryResult&&window.lftQrRecoveryResult("+org.json.JSONObject.quote(request)+","+org.json.JSONObject.quote(value)+","+org.json.JSONObject.quote(error)+")",null));}
 public class DiaryDrive {
 @JavascriptInterface public boolean isDriveBusy(){return driveBusy;}
 @JavascriptInterface public boolean supportsRecovery(){return true;}
 @JavascriptInterface public void recoveryKey(String request,String id,boolean create){runOnUiThread(()->{
  if(!request.matches("[A-Za-z0-9_-]{1,80}")||!shareUnlocked()||driveBusy||driveToken==null){recoveryEvent(request,"","Google Drive not ready");return;}
  driveBusy=true;new Thread(()->{
   String value="",error="";try{value=create?recoveryKeyForDevice(id):recoveryKeyRead(id);}catch(Exception e){error="Recovery key unavailable. Check the original Google account and reconnect Drive.";}
   final String v=value,msg=error;runOnUiThread(()->{driveBusy=false;if(!shareUnlocked())recoveryEvent(request,"","Unlock the app");else recoveryEvent(request,v,msg);});
  },"lft-recovery-key").start();
 });}


 @JavascriptInterface public boolean supportsQrRecovery(){return true;}
 @JavascriptInterface public boolean beginRecoverableVoiceQr(String request,String name,long size,String code,String title){synchronized(MainActivity.this){
  if(!validQrCode(code)||!beginVoiceQr(request,name,"application/octet-stream",size,true))return false;
  qrRecoveryCode=code;qrRecoveryTitle=title;return true;
 }}
 @JavascriptInterface public void listRecoverableVoiceQr(String request){runOnUiThread(()->{
  if(!request.matches("[A-Za-z0-9_-]{1,80}")||!shareUnlocked()||driveBusy||driveToken==null){qrRecoveryEvent(request,"","Drive not ready");return;}
  driveBusy=true;new Thread(()->{String value="",error="";try{value=listQrRecovery();}catch(Exception e){error="Cannot list QR recovery entries: "+e.getMessage();}final String v=value,msg=error;runOnUiThread(()->{driveBusy=false;qrRecoveryEvent(request,shareUnlocked()?v:"",shareUnlocked()?msg:"Unlock the app");});},"lft-qr-list").start();
 });}
 @JavascriptInterface public void readRecoverableVoiceQr(String request,String registryId){runOnUiThread(()->{
  if(!request.matches("[A-Za-z0-9_-]{1,80}")||!shareUnlocked()||driveBusy||driveToken==null){qrRecoveryEvent(request,"","Drive not ready");return;}
  clearQrRecoveryRead();driveBusy=true;new Thread(()->{String value="",error="";java.io.File file=null;
   try{org.json.JSONObject data=readQrRecovery(registryId);String id=data.getString("fileId");file=java.io.File.createTempFile("lft-qr-read-",".tmp",getCacheDir());downloadQrCipher(id,file);byte[] prefix=new byte[9];try(java.io.DataInputStream in=new java.io.DataInputStream(new java.io.FileInputStream(file))){in.readFully(prefix);}if(!"LFTVOICE2".equals(new String(prefix,java.nio.charset.StandardCharsets.US_ASCII)))throw new java.io.IOException("Not a recoverable QR file");
    synchronized(MainActivity.this){qrRecoveryReadFile=file;qrRecoveryReadRequest=request;qrRecoveryReadTarget=id;}value=new org.json.JSONObject().put("code",data.getString("code")).put("size",file.length()).put("fileId",id).toString();file=null;
   }catch(Exception e){error="QR recovery unavailable: "+e.getMessage();}finally{if(file!=null)file.delete();}
   final String v=value,msg=error;runOnUiThread(()->{driveBusy=false;if(!shareUnlocked()){clearQrRecoveryRead();qrRecoveryEvent(request,"","Unlock the app");}else qrRecoveryEvent(request,v,msg);});
  },"lft-qr-read").start();
 });}
 @JavascriptInterface public String readQrRecoveryChunk(String request,long offset,int count){synchronized(MainActivity.this){
  if(!shareUnlocked()||qrRecoveryReadFile==null||!request.equals(qrRecoveryReadRequest)||offset<0||count<1||count>196608||offset+count>qrRecoveryReadFile.length())return "";
  try(java.io.RandomAccessFile f=new java.io.RandomAccessFile(qrRecoveryReadFile,"r")){byte[] b=new byte[count];f.seek(offset);f.readFully(b);return android.util.Base64.encodeToString(b,android.util.Base64.NO_WRAP);}catch(Exception e){return "";}
 }}
 @JavascriptInterface public boolean beginQrRecoveryReplace(String request,String readRequest,long size){synchronized(MainActivity.this){
  if(qrRecoveryReadFile==null||!readRequest.equals(qrRecoveryReadRequest)||!validQrId(qrRecoveryReadTarget)||!beginVoiceQr(request,"Ricordo-protetto.lftaudio","application/octet-stream",size,true))return false;
  qrReplaceId=qrRecoveryReadTarget;return true;
 }}
 @JavascriptInterface public void closeQrRecoveryRead(String request){synchronized(MainActivity.this){if(request.equals(qrRecoveryReadRequest))clearQrRecoveryRead();}}

 @JavascriptInterface public boolean supportsVoiceQr(){return true;}
 @JavascriptInterface public boolean tagVoiceQr(String request,String key){synchronized(MainActivity.this){
  if(qrTemp==null||qrUploading||!request.equals(qrRequest)||!validQrShareKey(key))return false;
  qrShareKey=key;return true;
 }}
 @JavascriptInterface public boolean lookupVoiceQr(String request,String key,boolean protect,boolean recover){
  if(!request.matches("[A-Za-z0-9_-]{1,80}")||!validQrShareKey(key)||recover&&!protect)return false;
  runOnUiThread(()->{
   if(driveBusy||driveToken==null||!shareUnlocked()){qrEvent(request,"","Drive not ready");return;}
   driveBusy=true;new Thread(()->{
    String link="",error="";try{link=findReusableQr(key,protect,recover);}catch(Exception e){error=String.valueOf(e.getMessage());}
    final String v=link,msg=error;runOnUiThread(()->{driveBusy=false;qrEvent(request,shareUnlocked()?v:"",shareUnlocked()?msg:"Unlock the app");});
   },"lft-qr-lookup").start();
  });return true;
 }
 @JavascriptInterface public boolean beginVoiceQr(String request,String name,String mime,long size,boolean protect){synchronized(MainActivity.this){
  if(qrTemp!=null||qrUploading||driveToken==null||!shareUnlocked()||!request.matches("[A-Za-z0-9_-]{1,80}")||size<1||size>QR_MAX)return false;
  if(protect){if(!mime.equals("application/octet-stream")||!name.endsWith(".lftaudio"))return false;}else if(!mime.matches("audio/[A-Za-z0-9.+-]{1,80}"))return false;
  try{qrTemp=java.io.File.createTempFile("lft-qr-",".tmp",getCacheDir());qrStream=new java.io.BufferedOutputStream(new java.io.FileOutputStream(qrTemp));qrRequest=request;qrName=name.replaceAll("[\\p{Cntrl}/\\\\]","_");if(qrName.length()>180)qrName=qrName.substring(qrName.length()-180);qrMime=mime;qrLength=size;qrProtected=protect;return true;}catch(Exception e){clearQr();return false;}
 }}
 @JavascriptInterface public boolean appendVoiceQr(String id,String encoded){synchronized(MainActivity.this){
  if(qrStream==null||!id.equals(qrRequest)||encoded.length()>300000)return false;
  try{qrStream.write(android.util.Base64.decode(encoded,android.util.Base64.NO_WRAP));qrStream.flush();if(qrTemp.length()>qrLength){clearQr();return false;}return true;}catch(Exception e){clearQr();return false;}
 }}
 @JavascriptInterface public void cancelVoiceQr(String id){synchronized(MainActivity.this){if(!qrUploading&&id.equals(qrRequest))clearQr();}}
 @JavascriptInterface public boolean finishVoiceQr(String id){synchronized(MainActivity.this){
  if(qrStream==null||!id.equals(qrRequest))return false;
  try{qrStream.close();qrStream=null;if(qrTemp.length()!=qrLength){clearQr();return false;}qrUploading=true;}catch(Exception e){clearQr();return false;}
 }
 runOnUiThread(()->{
  if(driveBusy||driveToken==null||!shareUnlocked()){clearQr();qrEvent(id,"","Drive not ready");return;}
  driveBusy=true;new Thread(()->{String url="",error="";try{url=qrReplaceId.isEmpty()?qrUpload(qrTemp,qrName,qrMime,qrProtected,qrRecoveryCode,qrRecoveryTitle,qrShareKey):replaceQrCipher(qrTemp,qrReplaceId);}catch(Exception e){error=String.valueOf(e.getMessage());}finally{clearQr();final String result=url,message=error;runOnUiThread(()->{driveBusy=false;qrEvent(id,result,message);});}},"lft-qr-upload").start();
 });return true;}

 @JavascriptInterface public boolean rememberPassword(String password){try{javax.crypto.Cipher c=javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");c.init(javax.crypto.Cipher.ENCRYPT_MODE,backupKey());String v=android.util.Base64.encodeToString(c.getIV(),2)+":"+android.util.Base64.encodeToString(c.doFinal(password.getBytes(java.nio.charset.StandardCharsets.UTF_8)),2);return getPreferences(MODE_PRIVATE).edit().putString("drivePassword",v).commit();}catch(Exception e){return false;}}
 @JavascriptInterface public String savedPassword(){try{if(protectedDiary()&&!unlocked)return "";String v=getPreferences(MODE_PRIVATE).getString("drivePassword","");if(v.isEmpty())return "";String[] a=v.split(":");javax.crypto.Cipher c=javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");c.init(javax.crypto.Cipher.DECRYPT_MODE,backupKey(),new javax.crypto.spec.GCMParameterSpec(128,android.util.Base64.decode(a[0],2)));return new String(c.doFinal(android.util.Base64.decode(a[1],2)),java.nio.charset.StandardCharsets.UTF_8);}catch(Exception e){return "";}}
 @JavascriptInterface public void forgetPassword(){getPreferences(MODE_PRIVATE).edit().remove("drivePassword").apply();}
 @JavascriptInterface public void reconnect(){runOnUiThread(()->{com.google.android.gms.auth.api.identity.AuthorizationRequest req=driveAuthorizationRequest(selectedDriveAccount());com.google.android.gms.auth.api.identity.Identity.getAuthorizationClient(MainActivity.this).authorize(req).addOnSuccessListener(r->{if(!r.hasResolution())authorized(r);else driveEvent("error","Reconnect Google Drive");}).addOnFailureListener(e->driveEvent("error","Reconnect Google Drive"));});}

 @JavascriptInterface public void connect(){runOnUiThread(()->chooseDriveAccount());}
 @JavascriptInterface public void disconnect(){runOnUiThread(()->{if(driveBusy||pendingDriveAccount!=null){driveEvent("error","Drive busy / Operazione Drive in corso");return;}driveToken=null;getPreferences(MODE_PRIVATE).edit().remove("driveAccount").apply();driveEvent("disconnected","");});}
 @JavascriptInterface public boolean supportsComplete(){return true;}
 @JavascriptInterface public void uploadComplete(String device,String payload){runOnUiThread(()->{
  if(driveBusy||driveToken==null){driveEvent("error","Drive not ready");return;}
  driveBusy=true;new Thread(()->{try{completeUpload("lftCompleteBackup",device,payload);completeEvent("saved","");}catch(Exception e){completeEvent("error",String.valueOf(e.getMessage()));}}).start();
 });}
 @JavascriptInterface public void readComplete(boolean merge){runOnUiThread(()->{
  if(driveBusy||driveToken==null){driveEvent(merge?"syncError":"error","Drive not ready");return;}
  driveBusy=true;new Thread(()->{try{org.json.JSONArray files=completeList("lftCompleteBackup",null);if(files.length()==0)files=completeList("lftBackup",null);if(files.length()==0)throw new java.io.IOException("No backup found");completeEvent(merge?"syncRead":"restore",completeDownload(files.getJSONObject(0).getString("id")));}catch(Exception e){completeEvent(merge?"syncError":"error",String.valueOf(e.getMessage()));}}).start();
 });}
 @JavascriptInterface public void syncComplete(String device,String payload,String known){runOnUiThread(()->{
  if(driveBusy||driveToken==null){driveEvent("autoSyncError","Drive not ready");return;}
  driveBusy=true;new Thread(()->{try{
   completeQuery("lftCompleteSync",device);org.json.JSONObject previous=new org.json.JSONObject(known),received=new org.json.JSONObject();org.json.JSONArray snapshots=new org.json.JSONArray(),owners=new org.json.JSONArray();
   java.util.HashSet<String> seen=new java.util.HashSet<>();
   for(String tag:new String[]{"lftCompleteSync","lftSync"}){
    org.json.JSONArray files=completeList(tag,null);
    for(int i=0;i<files.length();i++){org.json.JSONObject f=files.getJSONObject(i);String owner=f.getJSONObject("appProperties").getString("device"),id=f.getString("id");if(owner.equals(device)||!seen.add(owner))continue;received.put(owner,id);if(!id.equals(previous.optString(owner))){snapshots.put(completeDownload(id));owners.put(owner);}}
   }
   if(!payload.isEmpty())completeUpload("lftCompleteSync",device,payload);
   completeEvent("autoSyncResult",new org.json.JSONObject().put("snapshots",snapshots).put("owners",owners).put("received",received).toString());
  }catch(Exception e){String msg=e.getMessage();completeEvent("autoSyncError",msg==null||msg.trim().isEmpty()?e.getClass().getSimpleName():msg);}}).start();
 });}
 @JavascriptInterface public void upload(String payload){runOnUiThread(()->{if(driveBusy||driveToken==null){driveEvent("error","Drive not ready");return;}driveBusy=true;new Thread(()->{try{String boundary="lft_"+java.util.UUID.randomUUID();String folder=backupFolder();String name="Backup_"+new java.text.SimpleDateFormat("yyyy-MM-dd_HH-mm-ss-SSS",java.util.Locale.US).format(new java.util.Date())+".json";String meta=new org.json.JSONObject().put("name",name).put("parents",new org.json.JSONArray().put(folder)).put("appProperties",new org.json.JSONObject().put("lftBackup","1")).toString();String body="--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+meta+"\r\n--"+boundary+"\r\nContent-Type: application/json\r\n\r\n"+payload+"\r\n--"+boundary+"--\r\n";String uploaded=driveRequest("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id","POST",body,"multipart/related; boundary="+boundary);String newest=new org.json.JSONObject(uploaded).getString("id");try{pruneBackups(folder,newest);}catch(Exception cleanup){android.util.Log.w("LettersDrive","Backup retention failed",cleanup);}driveEvent("saved","");}catch(Exception e){driveEvent("error",e.getMessage());}finally{runOnUiThread(()->driveBusy=false);}}).start();});}
 @JavascriptInterface public void uploadPdf(String encoded,String name){runOnUiThread(()->{if(driveBusy||driveToken==null){android.widget.Toast.makeText(MainActivity.this,"Drive not ready / Drive non disponibile",1).show();return;}driveBusy=true;new Thread(()->{java.net.HttpURLConnection c=null;try{String boundary="lft_"+java.util.UUID.randomUUID();String meta=new org.json.JSONObject().put("name",name).put("parents",new org.json.JSONArray().put(pdfFolder())).put("mimeType","application/pdf").toString();c=(java.net.HttpURLConnection)new java.net.URL("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart").openConnection();c.setConnectTimeout(20000);c.setReadTimeout(60000);c.setRequestMethod("POST");c.setRequestProperty("Authorization","Bearer "+driveToken);c.setRequestProperty("Content-Type","multipart/related; boundary="+boundary);c.setDoOutput(true);try(java.io.OutputStream out=c.getOutputStream()){out.write(("--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+meta+"\r\n--"+boundary+"\r\nContent-Type: application/pdf\r\n\r\n").getBytes(java.nio.charset.StandardCharsets.UTF_8));out.write(android.util.Base64.decode(encoded,2));out.write(("\r\n--"+boundary+"--\r\n").getBytes(java.nio.charset.StandardCharsets.UTF_8));}int status=c.getResponseCode();if(status<200||status>=300)throw new java.io.IOException("HTTP "+status);runOnUiThread(()->android.widget.Toast.makeText(MainActivity.this,"PDF salvato su Drive / PDF saved to Drive",1).show());}catch(Exception e){runOnUiThread(()->android.widget.Toast.makeText(MainActivity.this,"PDF Drive: "+e.getMessage(),1).show());}finally{if(c!=null)c.disconnect();runOnUiThread(()->driveBusy=false);}}).start();});}
 @JavascriptInterface public void syncExchange(String device,String payload){runOnUiThread(()->{if(driveBusy||driveToken==null){driveEvent("autoSyncError","Drive not ready");return;}driveBusy=true;new Thread(()->{String value="",error=null;try{
 String base="https://www.googleapis.com/drive/v3/files",q=java.net.URLEncoder.encode("trashed = false and appProperties has { key='lftSync' and value='1' }","UTF-8"),next=null;
 org.json.JSONArray snapshots=new org.json.JSONArray();java.util.HashSet<String> seen=new java.util.HashSet<>();
 do{org.json.JSONObject list=new org.json.JSONObject(driveRequest(base+"?q="+q+"&orderBy=createdTime%20desc&pageSize=100&fields=nextPageToken,files(id,appProperties)"+(next==null?"":"&pageToken="+java.net.URLEncoder.encode(next,"UTF-8")),"GET",null,null));org.json.JSONArray files=list.getJSONArray("files");for(int i=0;i<files.length();i++){org.json.JSONObject file=files.getJSONObject(i);String owner=file.getJSONObject("appProperties").getString("device");if(seen.add(owner)&&!owner.equals(device))snapshots.put(driveRequest(base+"/"+file.getString("id")+"?alt=media","GET",null,null));}next=list.optString("nextPageToken",null);}while(next!=null&&!next.isEmpty());
 if(!payload.isEmpty()){String folder=driveFolder("Sync",driveFolder("Letters for Tomorrow",null,"root"),"sync");String boundary="lft_"+java.util.UUID.randomUUID();String meta=new org.json.JSONObject().put("name","Sync_"+device+"_"+System.currentTimeMillis()+".json").put("parents",new org.json.JSONArray().put(folder)).put("appProperties",new org.json.JSONObject().put("lftSync","1").put("device",device)).toString();String body="--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+meta+"\r\n--"+boundary+"\r\nContent-Type: application/json\r\n\r\n"+payload+"\r\n--"+boundary+"--\r\n";driveRequest("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id","POST",body,"multipart/related; boundary="+boundary);}
 value=snapshots.toString();}catch(Exception e){error=e.getMessage();}finally{String v=value,err=error;runOnUiThread(()->{driveBusy=false;driveEvent(err==null?"autoSyncResult":"autoSyncError",err==null?v:err);});}}).start();});}
 @JavascriptInterface public void syncRead(){runOnUiThread(()->{if(driveBusy||driveToken==null){driveEvent("syncError","Drive not ready");return;}driveBusy=true;new Thread(()->{String value="";String error=null;try{String q=java.net.URLEncoder.encode("trashed = false and appProperties has { key='lftBackup' and value='1' }","UTF-8");org.json.JSONArray a=new org.json.JSONObject(driveRequest("https://www.googleapis.com/drive/v3/files?q="+q+"&orderBy=createdTime%20desc&pageSize=1&fields=files(id)","GET",null,null)).getJSONArray("files");if(a.length()>0)value=driveRequest("https://www.googleapis.com/drive/v3/files/"+a.getJSONObject(0).getString("id")+"?alt=media","GET",null,null);}catch(Exception e){error=e.getMessage();}finally{String v=value,err=error;runOnUiThread(()->{driveBusy=false;driveEvent(err==null?"syncRead":"syncError",err==null?v:err);});}}).start();});}
 @JavascriptInterface public void restoreLatest(){runOnUiThread(()->{if(driveBusy||driveToken==null){driveEvent("error","Drive not ready");return;}driveBusy=true;new Thread(()->{try{String q=java.net.URLEncoder.encode("trashed = false and appProperties has { key='lftBackup' and value='1' }","UTF-8");org.json.JSONArray a=new org.json.JSONObject(driveRequest("https://www.googleapis.com/drive/v3/files?q="+q+"&orderBy=createdTime%20desc&pageSize=1&fields=files(id)","GET",null,null)).getJSONArray("files");if(a.length()==0)throw new java.io.IOException("No backup found");driveEvent("restore",driveRequest("https://www.googleapis.com/drive/v3/files/"+a.getJSONObject(0).getString("id")+"?alt=media","GET",null,null));}catch(Exception e){driveEvent("error",e.getMessage());}finally{runOnUiThread(()->driveBusy=false);}}).start();});}
 }
 // Speech-to-text is separate from the voice memories recorder. Only recognized text is sent to the editor.
 private static final int DICTATION_PERMISSION=691;
 private android.speech.SpeechRecognizer dictationRecognizer;
 private String dictationId=null,dictationLanguage="it-IT";
 private boolean dictationStopping=false;
 private int dictationRetries=0;
 private void dictationEvent(String id,String type,String value){
  getBridge().getWebView().evaluateJavascript("window.lftDictationEvent&&window.lftDictationEvent("+org.json.JSONObject.quote(id)+","+org.json.JSONObject.quote(type)+","+org.json.JSONObject.quote(value)+")",null);
 }
 private void clearDictation(){
  dictationId=null;dictationStopping=false;dictationRetries=0;
  android.speech.SpeechRecognizer old=dictationRecognizer;dictationRecognizer=null;
  if(old!=null){try{old.cancel();}catch(Exception ignored){}try{old.destroy();}catch(Exception ignored){}}
 }
 private void endDictation(String id,String type,String value){
  if(!id.equals(dictationId))return;clearDictation();dictationEvent(id,type,value);
 }
 private String recognized(android.os.Bundle results){
  java.util.ArrayList<String> values=results.getStringArrayList(android.speech.SpeechRecognizer.RESULTS_RECOGNITION);
  return values==null||values.isEmpty()?"":values.get(0);
 }
 private String speechError(int e){
  switch(e){case android.speech.SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:return "not-allowed";case android.speech.SpeechRecognizer.ERROR_AUDIO:return "audio-capture";case android.speech.SpeechRecognizer.ERROR_NO_MATCH:case android.speech.SpeechRecognizer.ERROR_SPEECH_TIMEOUT:return "no-speech";case android.speech.SpeechRecognizer.ERROR_NETWORK:case android.speech.SpeechRecognizer.ERROR_NETWORK_TIMEOUT:return "network";case android.speech.SpeechRecognizer.ERROR_SERVER_DISCONNECTED:return "disconnected";case android.speech.SpeechRecognizer.ERROR_RECOGNIZER_BUSY:return "busy";default:return "Android "+e;}
 }
 private void nextDictationCycle(final String id,final android.speech.SpeechRecognizer recognizer,long delay){
  if(!id.equals(dictationId)||dictationRecognizer!=recognizer)return;
  dictationRecognizer=null;try{recognizer.destroy();}catch(Exception ignored){}
  new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(()->{if(id.equals(dictationId)&&!dictationStopping&&dictationRecognizer==null)startDictationCycle(id);},delay);
 }
 private void startDictationCycle(final String id){
  if(!id.equals(dictationId)||dictationStopping)return;
  try{
   if(!android.speech.SpeechRecognizer.isRecognitionAvailable(this)){endDictation(id,"error","service-not-allowed");return;}
   if(dictationRecognizer!=null){dictationRecognizer.destroy();dictationRecognizer=null;}
   final android.speech.SpeechRecognizer recognizer=android.speech.SpeechRecognizer.createSpeechRecognizer(this);dictationRecognizer=recognizer;
   recognizer.setRecognitionListener(new android.speech.RecognitionListener(){
    private boolean current(){return id.equals(dictationId)&&dictationRecognizer==recognizer;}
    @Override public void onReadyForSpeech(Bundle p){if(current())dictationEvent(id,"ready","");}
    @Override public void onBeginningOfSpeech(){}
    @Override public void onRmsChanged(float rms){}
    @Override public void onBufferReceived(byte[] buffer){}
    @Override public void onEndOfSpeech(){}
    @Override public void onError(int error){
     if(!current())return;
     if(dictationStopping){endDictation(id,"end","");return;}
     if((error==android.speech.SpeechRecognizer.ERROR_SERVER_DISCONNECTED||error==android.speech.SpeechRecognizer.ERROR_RECOGNIZER_BUSY)&&dictationRetries<2){
      dictationRetries++;dictationEvent(id,"retry","");nextDictationCycle(id,recognizer,700L*dictationRetries);return;
     }
     endDictation(id,"error",speechError(error));
    }
    @Override public void onResults(Bundle b){if(!current())return;String text=recognized(b);if(!text.isEmpty())dictationEvent(id,"final",text);if(dictationStopping||text.isEmpty()){endDictation(id,"end","");return;}dictationRetries=0;nextDictationCycle(id,recognizer,450);}
    @Override public void onPartialResults(Bundle b){if(current())dictationEvent(id,"partial",recognized(b));}
    @Override public void onEvent(int type,Bundle b){}
   });
   android.content.Intent intent=new android.content.Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
   intent.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL,android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
   intent.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE,dictationLanguage);
   intent.putExtra(android.speech.RecognizerIntent.EXTRA_PARTIAL_RESULTS,true);
   intent.putExtra(android.speech.RecognizerIntent.EXTRA_MAX_RESULTS,1);
   recognizer.startListening(intent);
  }catch(Exception e){endDictation(id,"error","service-not-allowed");}
 }
 @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] grants){
  super.onRequestPermissionsResult(request,permissions,grants);
  if(request==DICTATION_PERMISSION&&dictationId!=null){String id=dictationId;if(grants.length>0&&grants[0]==android.content.pm.PackageManager.PERMISSION_GRANTED)startDictationCycle(id);else endDictation(id,"error","not-allowed");}
 }
 public class DiaryDictation {
  @JavascriptInterface public void start(String id,String lang){runOnUiThread(()->{
   clearDictation();dictationId=id;dictationLanguage="en-GB".equals(lang)?"en-GB":"it-IT";
   if(checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)!=android.content.pm.PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO},DICTATION_PERMISSION);return;}
   startDictationCycle(id);
  });}
  @JavascriptInterface public void stop(String id){runOnUiThread(()->{if(!id.equals(dictationId))return;dictationStopping=true;if(dictationRecognizer==null){endDictation(id,"end","");return;}try{dictationRecognizer.stopListening();}catch(Exception e){endDictation(id,"end","");}});}
  @JavascriptInterface public void cancel(String id){runOnUiThread(()->{if(id.equals(dictationId))clearDictation();});}
 }

 private boolean protectedDiary(){return getPreferences(MODE_PRIVATE).getBoolean("locked",false);}
 private void lockIfNeeded(){
  if(!protectedDiary()||unlocked||authenticating)return;
  getBridge().getWebView().setVisibility(android.view.View.INVISIBLE);
  android.app.KeyguardManager km=(android.app.KeyguardManager)getSystemService(KEYGUARD_SERVICE);
  android.content.Intent intent=km.createConfirmDeviceCredentialIntent("Letters for Tomorrow","Unlock your diaries");
  if(intent!=null){authenticating=true;startActivityForResult(intent,AUTH);}
 }
 @Override public void onResume(){super.onResume();adForeground=true;lockIfNeeded();checkPremium();refreshBanner();}
 @Override public void onStop(){adForeground=false;removeHomeBanner();if(dictationId!=null)endDictation(dictationId,"end","");super.onStop();if(!authenticating&&protectedDiary()){unlocked=false;getBridge().getWebView().setVisibility(android.view.View.INVISIBLE);}}
 @Override public void onActivityResult(int request,int result,android.content.Intent data){
  super.onActivityResult(request,result,data);
  if(request==513){if(result==RESULT_OK&&data!=null){String account=data.getStringExtra(android.accounts.AccountManager.KEY_ACCOUNT_NAME);if(account!=null&&!account.isEmpty())authorizeDrive(account);else driveEvent("error","Google account not selected");}else driveEvent("error","Account selection cancelled");}
  if(request==503){try{if(result==RESULT_OK)authorized(com.google.android.gms.auth.api.identity.Identity.getAuthorizationClient(this).getAuthorizationResultFromIntent(data));else{pendingDriveAccount=null;driveEvent("error","Authorization cancelled");}}catch(Exception e){pendingDriveAccount=null;driveEvent("error","Authorization failed");}}
  if(request==504){byte[] pdf=pendingPdf;pendingPdf=null;if(result==RESULT_OK&&data!=null&&data.getData()!=null&&pdf!=null){try(java.io.OutputStream out=getContentResolver().openOutputStream(data.getData(),"wt")){if(out==null)throw new java.io.IOException();out.write(pdf);android.widget.Toast.makeText(this,"PDF salvato / PDF saved",1).show();}catch(Exception e){android.widget.Toast.makeText(this,"PDF non salvato / PDF failed",1).show();}}}
  if(request==EXPORT_ZIP){final java.io.File source; synchronized(this){source=pendingZip;pendingZip=null;zipPicker=false;}if(source!=null){if(result==RESULT_OK&&data!=null&&data.getData()!=null){final android.net.Uri uri=data.getData();new Thread(()->{try(java.io.InputStream in=new java.io.FileInputStream(source);java.io.OutputStream out=getContentResolver().openOutputStream(uri,"wt")){if(out==null)throw new java.io.IOException();byte[] buffer=new byte[65536];int n;while((n=in.read(buffer))!=-1)out.write(buffer,0,n);out.flush();runOnUiThread(()->android.widget.Toast.makeText(this,"ZIP salvato / ZIP saved",1).show());}catch(Exception e){runOnUiThread(()->android.widget.Toast.makeText(this,"ZIP non salvato / ZIP failed",1).show());}finally{source.delete();}}).start();}else source.delete();}}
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
  if(request==AUTH){authenticating=false;unlocked=result==RESULT_OK;if(unlocked){getBridge().getWebView().setVisibility(android.view.View.VISIBLE);refreshBanner();}else finish();}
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
 // Play eligibility is checked for the installed account and testing track, with no automatic install.
 private void appUpdateResult(int request,String result){
  runOnUiThread(()->{if(!isFinishing()&&!isDestroyed()&&getBridge()!=null)getBridge().getWebView().evaluateJavascript("window.lftAppUpdateResult&&window.lftAppUpdateResult("+request+","+org.json.JSONObject.quote(result)+")",null);});
 }
 public class DiaryUpdates {
  @JavascriptInterface public String installedVersion(){
   try{return getPackageManager().getPackageInfo(getPackageName(),0).versionName;}catch(Exception e){return "";}
  }
  @JavascriptInterface public void check(int request){
   runOnUiThread(()->{try{
    com.google.android.play.core.appupdate.AppUpdateManager manager=com.google.android.play.core.appupdate.AppUpdateManagerFactory.create(MainActivity.this);
    manager.getAppUpdateInfo().addOnSuccessListener(info->{
     int availability=info.updateAvailability();
     if(availability==com.google.android.play.core.install.model.UpdateAvailability.UPDATE_AVAILABLE||availability==com.google.android.play.core.install.model.UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS)appUpdateResult(request,"available");
     else if(availability==com.google.android.play.core.install.model.UpdateAvailability.UPDATE_NOT_AVAILABLE)appUpdateResult(request,"latest");
     else appUpdateResult(request,"unavailable");
    }).addOnFailureListener(error->appUpdateResult(request,"unavailable"));
   }catch(Exception e){appUpdateResult(request,"unavailable");}});
  }
  @JavascriptInterface public void openStore(){
   runOnUiThread(()->{String id=getPackageName();try{
    android.content.Intent intent=new android.content.Intent(android.content.Intent.ACTION_VIEW,android.net.Uri.parse("market://details?id="+id));intent.setPackage("com.android.vending");startActivity(intent);
   }catch(Exception e){try{startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW,android.net.Uri.parse("https://play.google.com/store/apps/details?id="+id)));}catch(Exception failure){if(getBridge()!=null)getBridge().getWebView().evaluateJavascript("window.lftAppUpdateStoreError&&window.lftAppUpdateStoreError()",null);}}});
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
 @Override public void onWindowFocusChanged(boolean hasFocus){super.onWindowFocusChanged(hasFocus);if(hasFocus)applySystemBarContrast();refreshBanner();}
 @Override public void onCreate(Bundle state) {
  super.onCreate(state);
  getOnBackPressedDispatcher().addCallback(this,new androidx.activity.OnBackPressedCallback(true){
   @Override public void handleOnBackPressed(){
    if(authenticating)return;
    getBridge().getWebView().evaluateJavascript("window.handleDeviceBack&&window.handleDeviceBack()",null);
   }
  });
  applySystemBarContrast();
  android.view.View root=getBridge().getWebView();
  if(android.os.Build.VERSION.SDK_INT>=30){
   getWindow().setDecorFitsSystemWindows(false);
   android.view.View content=findViewById(android.R.id.content);
   content.setBackgroundColor(android.graphics.Color.parseColor("#F2EFE6"));
   content.setOnApplyWindowInsetsListener((v,insets)->{
    android.graphics.Insets bars=insets.getInsets(android.view.WindowInsets.Type.systemBars()|android.view.WindowInsets.Type.displayCutout());
    android.graphics.Insets ime=insets.getInsets(android.view.WindowInsets.Type.ime());
    v.setPadding(bars.left,bars.top,bars.right,Math.max(bars.bottom,ime.bottom));
    return android.view.WindowInsets.CONSUMED;
   });
   content.requestApplyInsets();
  }
  getBridge().getWebView().addJavascriptInterface(new NativeInk(), "AndroidInk");
  getBridge().getWebView().addJavascriptInterface(new DiaryDictation(), "AndroidDictation");
  getBridge().getWebView().addJavascriptInterface(new DiaryPrint(), "AndroidPrint");
  getBridge().getWebView().addJavascriptInterface(new DiaryLock(), "AndroidLock");
  getBridge().getWebView().addJavascriptInterface(new DiaryDrive(), "AndroidDrive");
  getBridge().getWebView().addJavascriptInterface(new DiaryCommerce(), "AndroidCommerce");
  getBridge().getWebView().addJavascriptInterface(new DiaryUpdates(), "AndroidUpdates");
  getBridge().getWebView().addJavascriptInterface(new DiarySharedAudio(), "AndroidSharedAudio");
  connectBilling();
  if(protectedDiary())getBridge().getWebView().setVisibility(android.view.View.INVISIBLE);
  receiveSharedAudio(getIntent());
 }
 // Receive one explicitly shared audio file. Keep a private temporary copy until the user confirms.
 private static final long SHARE_AUDIO_LIMIT=64L*1024*1024;
 private final Object shareLock=new Object();
 private java.io.File sharedAudioFile;
 private String sharedAudioId,sharedAudioName,sharedAudioMime;
 private boolean sharedAudioLoading=false,shareDestroyed=false;
 private void shareToast(String message){runOnUiThread(()->android.widget.Toast.makeText(this,message,android.widget.Toast.LENGTH_LONG).show());}
 private String sharedMime(String name,String mime){
  String n=name.toLowerCase(java.util.Locale.ROOT);
  if(n.endsWith(".opus")||n.endsWith(".ogg")||n.endsWith(".oga"))return "audio/ogg";
  if(n.endsWith(".m4a")||n.endsWith(".mp4"))return "audio/mp4";
  if(n.endsWith(".mp3"))return "audio/mpeg";
  if(n.endsWith(".wav"))return "audio/wav";
  if(n.endsWith(".webm"))return "audio/webm";
  if(n.endsWith(".aac"))return "audio/aac";
  if(n.endsWith(".amr"))return "audio/amr";
  if(n.endsWith(".flac"))return "audio/flac";
  if(n.endsWith(".3gp"))return "audio/3gpp";
  if("application/ogg".equals(mime))return "audio/ogg";
  return mime!=null&&mime.matches("audio/[A-Za-z0-9.+-]{1,80}")?mime:null;
 }
 @SuppressWarnings("deprecation") private void receiveSharedAudio(android.content.Intent intent){
  if(intent==null||!android.content.Intent.ACTION_SEND.equals(intent.getAction()))return;
  android.net.Uri uri=null;
  try{
   Object extra=intent.getParcelableExtra(android.content.Intent.EXTRA_STREAM);
   if(extra instanceof android.net.Uri)uri=(android.net.Uri)extra;
   if(uri==null&&intent.getClipData()!=null&&intent.getClipData().getItemCount()==1)uri=intent.getClipData().getItemAt(0).getUri();
  }catch(Exception ignored){}
  // Consume the intent so that rotating or returning to the app does not import it again.
  setIntent(new android.content.Intent(this,MainActivity.class).setAction(android.content.Intent.ACTION_MAIN));
  if(uri==null||!"content".equals(uri.getScheme())||uri.getAuthority()==null||uri.getAuthority().startsWith(getPackageName())){shareToast("Audio condiviso non valido / Invalid shared audio");return;}
  if(checkUriPermission(uri,android.os.Process.myPid(),android.os.Process.myUid(),android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION)!=android.content.pm.PackageManager.PERMISSION_GRANTED){shareToast("Accesso al file non autorizzato / File access denied");return;}
  synchronized(shareLock){if(sharedAudioLoading||sharedAudioFile!=null){shareToast("Completa prima l’importazione in corso / Finish the current import first");return;}sharedAudioLoading=true;}
  final android.net.Uri source=uri;final String hintedMime=intent.getType();
  new Thread(()->{
   java.io.File temp=null;
   try{
    String name="Audio",mime=getContentResolver().getType(source);
    try(android.database.Cursor cursor=getContentResolver().query(source,new String[]{android.provider.OpenableColumns.DISPLAY_NAME,android.provider.OpenableColumns.SIZE},null,null,null)){
     if(cursor!=null&&cursor.moveToFirst()){int ni=cursor.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME),si=cursor.getColumnIndex(android.provider.OpenableColumns.SIZE);if(ni>=0&&!cursor.isNull(ni))name=cursor.getString(ni);if(si>=0&&!cursor.isNull(si)&&cursor.getLong(si)>SHARE_AUDIO_LIMIT)throw new java.io.IOException("Audio exceeds 64 MB");}
    }
    name=name.replaceAll("[\\p{Cntrl}/\\\\]","_");if(name.length()>180)name=name.substring(name.length()-180);
    mime=sharedMime(name,mime==null?hintedMime:mime);if(mime==null)throw new java.io.IOException("Unsupported audio type");
    temp=java.io.File.createTempFile("lft-shared-",".audio",getCacheDir());
    try(java.io.InputStream in=getContentResolver().openInputStream(source);java.io.OutputStream out=new java.io.BufferedOutputStream(new java.io.FileOutputStream(temp))){
     if(in==null)throw new java.io.IOException("Cannot read audio");byte[] bytes=new byte[65536];long total=0;int n;while((n=in.read(bytes))!=-1){total+=n;if(total>SHARE_AUDIO_LIMIT)throw new java.io.IOException("Audio exceeds 64 MB");out.write(bytes,0,n);}if(total==0)throw new java.io.IOException("Empty audio");
    }
    synchronized(shareLock){if(shareDestroyed)return;sharedAudioFile=temp;temp=null;sharedAudioId=java.util.UUID.randomUUID().toString();sharedAudioName=name;sharedAudioMime=mime;}
    runOnUiThread(()->getBridge().getWebView().evaluateJavascript("window.LFTSharedAudioReady&&window.LFTSharedAudioReady()",null));
   }catch(Exception e){shareToast("Audio non importato (max 64 MB) / Audio not imported (max 64 MB)");}
   finally{if(temp!=null)temp.delete();synchronized(shareLock){sharedAudioLoading=false;}}
  },"lft-share-audio").start();
 }
 private boolean shareUnlocked(){return !protectedDiary()||unlocked;}
 public class DiarySharedAudio {
  @JavascriptInterface public String pending(){synchronized(shareLock){if(!shareUnlocked()||sharedAudioFile==null)return "";try{return new org.json.JSONObject().put("id",sharedAudioId).put("name",sharedAudioName).put("mime",sharedAudioMime).put("size",sharedAudioFile.length()).toString();}catch(Exception e){return "";}}}
  @JavascriptInterface public String read(String id,long offset,int length){synchronized(shareLock){if(!shareUnlocked()||sharedAudioFile==null||!sharedAudioId.equals(id)||offset<0||length<1||length>196608||offset>sharedAudioFile.length()||length>sharedAudioFile.length()-offset)return "";try(java.io.RandomAccessFile file=new java.io.RandomAccessFile(sharedAudioFile,"r")){byte[] bytes=new byte[length];file.seek(offset);file.readFully(bytes);return android.util.Base64.encodeToString(bytes,android.util.Base64.NO_WRAP);}catch(Exception e){return "";}}}
  @JavascriptInterface public void discard(String id){synchronized(shareLock){if(sharedAudioFile!=null&&sharedAudioId.equals(id)){sharedAudioFile.delete();sharedAudioFile=null;sharedAudioId=sharedAudioName=sharedAudioMime=null;}}}
 }
 @Override public void onNewIntent(android.content.Intent intent){super.onNewIntent(intent);receiveSharedAudio(intent);}
 @Override public void onDestroy(){synchronized(shareLock){shareDestroyed=true;if(sharedAudioFile!=null){sharedAudioFile.delete();sharedAudioFile=null;}}adDestroyed=true;removeHomeBanner();if(billingClient!=null)billingClient.endConnection();super.onDestroy();}
 private android.view.View inkOverlay;
 private final android.graphics.Path liveInk=new android.graphics.Path();
 private final android.graphics.Paint livePaint=new android.graphics.Paint(3);
 private final android.graphics.RectF inkBounds=new android.graphics.RectF();
 private float inkToolbarBottom=-Float.MAX_VALUE;
 private boolean inkEnabled=false,inkPenOnly=false,inkPending=false,inkPressureEnabled=false;
 private volatile boolean inkActive=false, inkUncommitted=false;
 private int inkPointer=-1,inkGeneration=0,inkSequence=0;
 private final java.util.LinkedHashMap<Integer,InkPreview> pendingInk=new java.util.LinkedHashMap<>();
 private final java.util.HashSet<Integer> uncommittedSequences=new java.util.HashSet<>();
 private final android.graphics.Path liveDots=new android.graphics.Path();
 private final android.graphics.Paint previewPaint=new android.graphics.Paint(3);
 private static class InkPreview {
  final int generation,color;final float width;final android.graphics.Path lines,dots;final android.graphics.Bitmap bitmap;
  InkPreview(int g,int c,float w,android.graphics.Path l,android.graphics.Path d,android.graphics.Bitmap b){generation=g;color=c;width=w;lines=l;dots=d;bitmap=b;}
 }
 private void drawInkPreview(android.graphics.Canvas canvas,android.graphics.Path lines,android.graphics.Path dots,int color,float width){
  previewPaint.setColor(color);previewPaint.setStrokeWidth(width);previewPaint.setStrokeCap(android.graphics.Paint.Cap.ROUND);previewPaint.setStrokeJoin(android.graphics.Paint.Join.ROUND);
  previewPaint.setStyle(android.graphics.Paint.Style.STROKE);canvas.drawPath(lines,previewPaint);
  previewPaint.setStyle(android.graphics.Paint.Style.FILL);canvas.drawPath(dots,previewPaint);
 }
 private float inkWidth=3; private float inkLastX,inkLastY; private final android.graphics.Path pressureInk=new android.graphics.Path();
 private final android.graphics.Bitmap liveBitmap=android.graphics.Bitmap.createBitmap(1000,700,android.graphics.Bitmap.Config.ARGB_8888);
 private final android.graphics.Canvas liveCanvas=new android.graphics.Canvas(liveBitmap);
 private final android.graphics.Paint bitmapPaint=new android.graphics.Paint(3);
 private org.json.JSONArray inkPoints=new org.json.JSONArray();
 private org.json.JSONArray inkBatch=new org.json.JSONArray();
 private final android.os.Handler inkHandler=new android.os.Handler(android.os.Looper.getMainLooper());
 private final Runnable inkFlush=()->flushInkBatch();
 private void flushInkBatch(){if(inkActive||inkBatch.length()==0)return;inkHandler.removeCallbacks(inkFlush);int sequence=++inkSequence;uncommittedSequences.add(sequence);pendingInk.put(sequence,new InkPreview(inkGeneration,livePaint.getColor(),inkWidth,new android.graphics.Path(liveInk),new android.graphics.Path(liveDots),inkPressureEnabled?liveBitmap.copy(android.graphics.Bitmap.Config.ARGB_8888,false):null));inkPending=true;String batch=inkBatch.toString();String color=String.format(java.util.Locale.US,"#%06x",livePaint.getColor()&0xffffff);inkBatch=new org.json.JSONArray();liveInk.reset();liveDots.reset();if(inkPressureEnabled)liveBitmap.eraseColor(android.graphics.Color.TRANSPARENT);getBridge().getWebView().evaluateJavascript("window.commitNativeBatch&&window.commitNativeBatch("+inkGeneration+","+batch+","+sequence+","+org.json.JSONObject.quote(color)+")",null);if(inkOverlay!=null)inkOverlay.invalidate();}
 private void ensureInkOverlay(){
 if(inkOverlay!=null)return;
 android.view.ViewGroup decor=(android.view.ViewGroup)getWindow().getDecorView();
 inkOverlay=new android.view.View(this){
 @Override protected void onDraw(android.graphics.Canvas canvas){super.onDraw(canvas);if(!inkActive&&pendingInk.isEmpty()&&inkBatch.length()==0)return;canvas.save();canvas.clipRect(inkBounds.left,Math.max(inkBounds.top,inkToolbarBottom),inkBounds.right,inkBounds.bottom);canvas.translate(inkBounds.left,inkBounds.top);canvas.scale(inkBounds.width()/1000f,inkBounds.height()/700f);for(InkPreview preview:pendingInk.values()){if(preview.generation!=inkGeneration)continue;if(preview.bitmap!=null)canvas.drawBitmap(preview.bitmap,0,0,bitmapPaint);else drawInkPreview(canvas,preview.lines,preview.dots,preview.color,preview.width);}if(inkActive||inkBatch.length()>0){if(inkPressureEnabled)canvas.drawBitmap(liveBitmap,0,0,bitmapPaint);else drawInkPreview(canvas,liveInk,liveDots,livePaint.getColor(),inkWidth);}canvas.restore();}
 };
 inkOverlay.setClickable(false);inkOverlay.setFocusable(false);inkOverlay.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_NO);
 decor.addView(inkOverlay,new android.view.ViewGroup.LayoutParams(-1,-1));
 }
 private void inkPoint(float x,float y,float pressure,boolean first){
 y=Math.max(y,inkToolbarBottom);
 float a=(x-inkBounds.left)*1000f/inkBounds.width(),b=(y-inkBounds.top)*700f/inkBounds.height();
 float width=inkWidth*(inkPressureEnabled?Math.max(.65f,Math.min(1.35f,.45f+pressure)):1f);float rad=width/2;
 if(inkPressureEnabled){
 livePaint.setStrokeWidth(width);livePaint.setStyle(android.graphics.Paint.Style.STROKE);
 if(!first)liveCanvas.drawLine(inkLastX,inkLastY,a,b,livePaint);
 livePaint.setStyle(android.graphics.Paint.Style.FILL);liveCanvas.drawCircle(a,b,rad,livePaint);
 }else if(first){liveInk.moveTo(a,b);liveDots.addCircle(a,b,rad,android.graphics.Path.Direction.CW);}else liveInk.lineTo(a,b);
 inkLastX=a;inkLastY=b;
 try{inkPoints.put(new org.json.JSONArray().put((double)a).put((double)b).put((double)width));}catch(Exception ignored){}
 }
 @Override public boolean dispatchTouchEvent(android.view.MotionEvent e){
 int action=e.getActionMasked(),idx=e.getActionIndex();
 if(inkActive){
 int k=e.findPointerIndex(inkPointer);
 if(action==android.view.MotionEvent.ACTION_MOVE&&k>=0){for(int h=0;h<e.getHistorySize();h++)inkPoint(e.getHistoricalX(k,h),e.getHistoricalY(k,h),e.getToolType(k)==2?e.getHistoricalPressure(k,h):.55f,false);inkPoint(e.getX(k),e.getY(k),e.getToolType(k)==2?e.getPressure(k):.55f,false);inkOverlay.postInvalidateOnAnimation();}
 if(action==android.view.MotionEvent.ACTION_CANCEL||((action==1||action==6)&&e.getPointerId(idx)==inkPointer)){
 if(action!=3&&k>=0)inkPoint(e.getX(k),e.getY(k),e.getToolType(k)==2?e.getPressure(k):.55f,false);
 inkActive=false;inkPointer=-1;inkBatch.put(inkPoints);inkHandler.removeCallbacks(inkFlush);inkHandler.postDelayed(inkFlush,180);inkOverlay.postInvalidateOnAnimation();
 }
 return true;
 }
 if(inkEnabled&&action==0&&e.getY()>=inkToolbarBottom&&inkBounds.contains(e.getX(),e.getY())&&(!inkPenOnly||e.getToolType(0)==android.view.MotionEvent.TOOL_TYPE_STYLUS)){
 ensureInkOverlay();inkHandler.removeCallbacks(inkFlush);inkActive=true;inkUncommitted=true;inkPointer=e.getPointerId(0);if(inkBatch.length()==0){liveInk.reset();liveDots.reset();if(inkPressureEnabled)liveBitmap.eraseColor(android.graphics.Color.TRANSPARENT);}inkPoints=new org.json.JSONArray();inkPoint(e.getX(),e.getY(),e.getToolType(0)==2?e.getPressure(0):.55f,true);inkOverlay.invalidate();return true;
 }
 if(action==0)flushInkBatch();return super.dispatchTouchEvent(e);
 }
 public class NativeInk {
 @JavascriptInterface public void exitApp(){runOnUiThread(()->{if(!authenticating)moveTaskToBack(true);});}
 @JavascriptInterface public void configure(boolean enabled,double x,double y,double w,double h,double viewport,String color,float width,boolean penOnly,int generation){configureWithToolbar(enabled,x,y,w,h,viewport,color,width,penOnly,generation,-100000);}
 @JavascriptInterface public void configureWithToolbar(boolean enabled,double x,double y,double w,double h,double viewport,String color,float width,boolean penOnly,int generation,double toolbarBottom){configureWithPressure(enabled,x,y,w,h,viewport,color,width,penOnly,generation,toolbarBottom,true);}
 @JavascriptInterface public void configureWithPressure(boolean enabled,double x,double y,double w,double h,double viewport,String color,float width,boolean penOnly,int generation,double toolbarBottom,boolean pressureEnabled){runOnUiThread(()->{
 if(viewport>0){android.view.View toolbarWeb=getBridge().getWebView();int[] toolbarLoc=new int[2];toolbarWeb.getLocationInWindow(toolbarLoc);inkToolbarBottom=toolbarLoc[1]+(float)(toolbarBottom*toolbarWeb.getWidth()/viewport);if(inkOverlay!=null)inkOverlay.invalidate();}
 // Stop intercepting stylus input immediately when another editor tool is selected.
 if(!enabled)inkEnabled=false;if(inkActive)return;if(inkBatch.length()>0)flushInkBatch();
 inkEnabled=enabled;inkGeneration=generation;inkPenOnly=penOnly;inkPressureEnabled=pressureEnabled;
 if(!enabled||viewport<=0||w<=0||h<=0){inkEnabled=false;return;}
 android.view.View web=getBridge().getWebView();int[] loc=new int[2];web.getLocationInWindow(loc);
 float scale=(float)(web.getWidth()/viewport);
 inkBounds.set(loc[0]+(float)x*scale,loc[1]+(float)y*scale,loc[0]+(float)(x+w)*scale,loc[1]+(float)(y+h)*scale);
 try{livePaint.setColor(android.graphics.Color.parseColor(color));}catch(Exception ex){livePaint.setColor(0xff414b40);}
 livePaint.setStyle(android.graphics.Paint.Style.STROKE);inkWidth=Math.max(.25f,width);livePaint.setStrokeWidth(inkWidth);livePaint.setStrokeCap(android.graphics.Paint.Cap.ROUND);livePaint.setStrokeJoin(android.graphics.Paint.Join.ROUND);
 });}
 @JavascriptInterface public boolean hasUncommittedInk(){return inkUncommitted;}
 @JavascriptInterface public boolean isWriting(){return inkActive;}
 @JavascriptInterface public void flushForAction(int request){runOnUiThread(()->{
 if(inkActive){getBridge().getWebView().evaluateJavascript("window.nativeInkFlushed&&window.nativeInkFlushed("+request+",false)",null);return;}
 flushInkBatch();getBridge().getWebView().evaluateJavascript("window.nativeInkFlushed&&window.nativeInkFlushed("+request+",true)",null);
 });}
 @JavascriptInterface public void acknowledge(int generation,int sequence){runOnUiThread(()->{
 uncommittedSequences.remove(sequence);inkUncommitted=inkActive||inkBatch.length()>0||!uncommittedSequences.isEmpty();
 // Wait for WebView to have the committed canvas ready to draw, not just JavaScript completion.
 android.webkit.WebView web=getBridge().getWebView();web.postVisualStateCallback(sequence,new android.webkit.WebView.VisualStateCallback(){
 @Override public void onComplete(long requestId){web.postOnAnimation(()->{pendingInk.remove(sequence);inkPending=!pendingInk.isEmpty();if(inkOverlay!=null)inkOverlay.invalidate();});}
 });
 });}

 @JavascriptInterface public void open(String png,String color,float width,boolean penOnly,boolean ruled){runOnUiThread(()->{
 try{
 android.graphics.Bitmap bitmap=android.graphics.Bitmap.createBitmap(1000,700,android.graphics.Bitmap.Config.ARGB_8888);
 if(!png.isEmpty()){byte[] raw=android.util.Base64.decode(png,android.util.Base64.DEFAULT);android.graphics.Bitmap old=android.graphics.BitmapFactory.decodeByteArray(raw,0,raw.length);if(old==null)throw new IllegalArgumentException("Invalid ink");new android.graphics.Canvas(bitmap).drawBitmap(old,null,new android.graphics.Rect(0,0,1000,700),null);old.recycle();}
 android.app.Dialog dialog=new android.app.Dialog(MainActivity.this,android.R.style.Theme_Material_Light_NoActionBar);
 android.widget.LinearLayout root=new android.widget.LinearLayout(MainActivity.this);root.setOrientation(1);root.setBackgroundColor(0xfff8f3e9);
 android.widget.LinearLayout bar=new android.widget.LinearLayout(MainActivity.this);
 android.widget.Button cancel=new android.widget.Button(MainActivity.this);cancel.setText("Annulla / Cancel");bar.addView(cancel,new android.widget.LinearLayout.LayoutParams(0,-2,1));
 android.widget.Button save=new android.widget.Button(MainActivity.this);save.setText("Salva / Save");bar.addView(save,new android.widget.LinearLayout.LayoutParams(0,-2,1));
 root.addView(bar);
 android.graphics.Paint brush=new android.graphics.Paint(3);brush.setColor(android.graphics.Color.parseColor(color));brush.setStrokeWidth(Math.max(1,width));brush.setStrokeCap(android.graphics.Paint.Cap.ROUND);brush.setStrokeJoin(android.graphics.Paint.Join.ROUND);
 android.graphics.Canvas target=new android.graphics.Canvas(bitmap);
 android.view.View pad=new android.view.View(MainActivity.this){
 int pointer=-1;float lastX,lastY;android.graphics.Paint display=new android.graphics.Paint(3);
 float scale(){return Math.min(getWidth()/1000f,getHeight()/1400f);}
 float left(){return (getWidth()-1000*scale())/2;}float top(){return (getHeight()-1400*scale())/2;}
 @Override protected void onDraw(android.graphics.Canvas c){super.onDraw(c);float l=left(),t=top(),w=1000*scale(),h=1400*scale();display.setColor(0xffffffff);c.drawRect(l,t,l+w,t+h,display);if(ruled){display.setColor(0xffe6e9df);display.setStrokeWidth(1);for(int k=1;k<17;k++)c.drawLine(l,t+k*w*.084f,l+w,t+k*w*.084f,display);}c.drawBitmap(bitmap,null,new android.graphics.RectF(l,t,l+w,t+h),display);}
 void sample(float x,float y){float a=(x-left())/scale(),b=(y-top())/(2*scale());target.drawLine(lastX,lastY,a,b,brush);lastX=a;lastY=b;}
 @Override public boolean onTouchEvent(android.view.MotionEvent e){int action=e.getActionMasked(),idx=e.getActionIndex();if(action==0||action==5){if(pointer!=-1)return true;if(penOnly&&e.getToolType(idx)!=android.view.MotionEvent.TOOL_TYPE_STYLUS)return true;float x=e.getX(idx),y=e.getY(idx);if(x<left()||x>left()+1000*scale()||y<top()||y>top()+1400*scale())return true;pointer=e.getPointerId(idx);lastX=(x-left())/scale();lastY=(y-top())/(2*scale());target.drawCircle(lastX,lastY,brush.getStrokeWidth()/2,brush);invalidate();}else if(action==2&&pointer!=-1){int k=e.findPointerIndex(pointer);if(k>=0){for(int h=0;h<e.getHistorySize();h++)sample(e.getHistoricalX(k,h),e.getHistoricalY(k,h));sample(e.getX(k),e.getY(k));invalidate();}}else if(action==3){pointer=-1;}else if((action==1||action==6)&&e.getPointerId(idx)==pointer){sample(e.getX(idx),e.getY(idx));pointer=-1;invalidate();}return true;}
 };
 root.addView(pad,new android.widget.LinearLayout.LayoutParams(-1,0,1));dialog.setContentView(root);cancel.setOnClickListener(v->dialog.dismiss());save.setOnClickListener(v->{java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream();bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG,100,out);String encoded=android.util.Base64.encodeToString(out.toByteArray(),android.util.Base64.NO_WRAP);getBridge().getWebView().evaluateJavascript("window.nativeInkResult&&window.nativeInkResult("+org.json.JSONObject.quote(encoded)+")",null);dialog.dismiss();});dialog.show();dialog.getWindow().setLayout(-1,-1);
 }catch(Exception e){android.widget.Toast.makeText(MainActivity.this,"Native ink unavailable",1).show();}
 });}
 }
 public class DiaryPrint {
 @JavascriptInterface public boolean beginZip(){synchronized(MainActivity.this){if(pendingZip!=null||zipPicker)return false;try{pendingZip=java.io.File.createTempFile("lft-archive-",".zip",getCacheDir());zipStream=new java.io.BufferedOutputStream(new java.io.FileOutputStream(pendingZip));return true;}catch(Exception e){clearZip();return false;}}}
 @JavascriptInterface public boolean appendZip(String encoded){synchronized(MainActivity.this){if(zipStream==null||encoded.length()>300000)return false;try{zipStream.write(android.util.Base64.decode(encoded,2));return true;}catch(Exception e){clearZip();return false;}}}
 @JavascriptInterface public void cancelZip(){synchronized(MainActivity.this){if(!zipPicker)clearZip();}}
 @JavascriptInterface public boolean finishZip(String name){synchronized(MainActivity.this){if(zipStream==null||pendingZip==null)return false;try{zipStream.close();zipStream=null;zipPicker=true;}catch(Exception e){clearZip();return false;}}runOnUiThread(()->{try{android.content.Intent i=new android.content.Intent(android.content.Intent.ACTION_CREATE_DOCUMENT);i.addCategory(android.content.Intent.CATEGORY_OPENABLE);i.setType("application/zip");i.putExtra(android.content.Intent.EXTRA_TITLE,name);startActivityForResult(i,EXPORT_ZIP);}catch(Exception e){clearZip();android.widget.Toast.makeText(MainActivity.this,"ZIP non disponibile / ZIP unavailable",1).show();}});return true;}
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
