package app.sciatlas.mobile;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import android.view.*;
import android.graphics.Color;
import java.io.*;
import java.util.*;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
public class MainActivity extends Activity {
 static final String LOCAL="https://appassets.androidplatform.net";
 static final Set<String> HOSTS=new HashSet<>(Arrays.asList(
 "lomonosov-msu.ru","soil.msu.ru","www.agrophys.ru","minobrnauki.gov.ru","rscf.ru","grant.rgo.ru","www.ysu.am","www.icdip.org","scitechhub.uef.edu.vn","set.tstu.uz","decai.almau.edu.kz","www.iahr.org","www.isprs.org"));
 private WebView web;
 private static WebResourceResponse error(){
 return new WebResourceResponse("text/plain","utf-8",502,"Unavailable",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
 }
 private WebResourceResponse request(String url,int left)throws Exception{
 URL dest=new URL(url);
 if(left<=0||!"https".equals(dest.getProtocol())||dest.getUserInfo()!=null||dest.getPort()!=-1||
 (!HOSTS.contains(dest.getHost())&&!url.equals("https://api.github.com/repos/DenisKrivoguz/SciAtlas/releases/latest")))return error();
 HttpsURLConnection c=(HttpsURLConnection)dest.openConnection();
 try{
 c.setConnectTimeout(10000);c.setReadTimeout(12000);c.setInstanceFollowRedirects(false);
 c.setRequestProperty("User-Agent","SciAtlas-Android");int status=c.getResponseCode();
 if(status>=300&&status<400)return request(new URL(dest,c.getHeaderField("Location")).toString(),left-1);
 if(status!=200)return error();
 try(InputStream in=c.getInputStream();ByteArrayOutputStream data=new ByteArrayOutputStream()){
 byte[] b=new byte[16384];int n;
 while((n=in.read(b))!=-1){if(data.size()+n>5000000)return error();data.write(b,0,n);}
 return new WebResourceResponse("text/plain","utf-8",200,"OK",Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(data.toByteArray()));
 }
 }finally{c.disconnect();}
 }
 @Override public void onCreate(Bundle b){
 super.onCreate(b);
 getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
 web=new WebView(this);web.setBackgroundColor(Color.WHITE);
 android.widget.FrameLayout layout=new android.widget.FrameLayout(this);
 layout.addView(web);
 layout.setOnApplyWindowInsetsListener((v,insets)->{
 v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());return insets;});
 WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
 web.setWebViewClient(new WebViewClient(){
 @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){
 Uri u=r.getUrl();
 if(r.isForMainFrame()&&r.hasGesture()&&("https".equals(u.getScheme())||"mailto".equals(u.getScheme()))&&!LOCAL.equals("https://"+u.getHost())){
 try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(android.content.ActivityNotFoundException e){android.widget.Toast.makeText(MainActivity.this,"Нет приложения для открытия ссылки",0).show();}
 }return true;
 }
 @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
 String url=r.getUrl().toString();
 try{
 if(!url.startsWith(LOCAL+"/")||!r.getMethod().equals("GET"))return error();
 if(url.startsWith(LOCAL+"/request?")&&!r.isForMainFrame())return request(r.getUrl().getQueryParameter("url"),4);
 String name=url.substring(LOCAL.length()+1);
 String type=name.equals("sfedu.png")?"image/png":name.equals("telegram.svg")?"image/svg+xml":name.equals("index.html")?"text/html":name.equals("app.js")?"application/javascript":name.equals("app.css")?"text/css":null;
 return type==null?error():new WebResourceResponse(type,"UTF-8",getAssets().open(name));
 }catch(Exception e){return error();}
 }
 });
 setContentView(layout);web.loadUrl(LOCAL+"/index.html");
 }
 @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}
 @Override protected void onDestroy(){web.destroy();super.onDestroy();}
}
