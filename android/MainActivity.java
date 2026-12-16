package app.sciatlas.mobile;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.AtomicFile;
import android.webkit.*;
import android.view.*;
import android.graphics.Color;
import java.io.*;
import java.util.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.*;

public class MainActivity extends Activity {
 static final String LOCAL="https://appassets.androidplatform.net";
 private WebView web;
 private ChatAccount user;
 private LocalModel lite,standard;
 private volatile LocalModel local;
 private void cancelModels(){lite.cancel();standard.cancel();}
 private QwenClient qwen;
 private AtomicFile workspace;
 private final ExecutorService workers=Executors.newCachedThreadPool(), inference=Executors.newSingleThreadExecutor();
 private volatile AtomicBoolean stop=new AtomicBoolean();
 private ValueCallback<Uri[]> chooser;
 private int exportId;
 private String exportText;
 private void js(String script){
    runOnUiThread(()->{if(!isDestroyed()&&web!=null)web.evaluateJavascript(script,null);});
 }
 private void reply(int id,boolean ok,Object data){
    js("window.sciReply("+id+","+ok+","+(data instanceof JSONObject||data instanceof Boolean?data.toString():JSONObject.quote(String.valueOf(data)))+")");
 }
 private void open(String url){
    runOnUiThread(()->{
      Uri u=Uri.parse(url);
      if(!Arrays.asList("https","http","mailto").contains(u.getScheme()))return;
      try{startActivity(new Intent("mailto".equals(u.getScheme())?Intent.ACTION_SENDTO:Intent.ACTION_VIEW,u));}
      catch(Exception e){user.cancelLogin();android.widget.Toast.makeText(this,"Нет приложения для открытия ссылки",0).show();}
    });
 }
 void updateBars(String value) {
   themeMode=value;
   boolean dark="dark".equals(value)||("system".equals(value)&&(getResources().getConfiguration().uiMode & 48)==32);
   getWindow().getDecorView().setSystemUiVisibility(dark?0:View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
   getWindow().getDecorView().setBackgroundColor(dark?Color.rgb(26,26,28):Color.WHITE);
   if ("system".equals(value)) js("document.documentElement.dataset.appearance='"+(dark?"dark":"light")+"';");
 }
 class Bridge{
   @JavascriptInterface public void theme(String value){runOnUiThread(()->updateBars(value));}
   @JavascriptInterface public String read(){
     try{return new String(workspace.readFully(),StandardCharsets.UTF_8);}
     catch(FileNotFoundException e){return workspace.getBaseFile().exists()?"!":"";}
     catch(Exception e){return "!";}
   }
   @JavascriptInterface public boolean write(String data){
     FileOutputStream out=null;
     try{
       new JSONObject(data);
       out=workspace.startWrite();out.write(data.getBytes(StandardCharsets.UTF_8));workspace.finishWrite(out);return true;
     }catch(Exception e){if(out!=null)workspace.failWrite(out);return false;}
   }
   @JavascriptInterface public void external(String url){open(url);}
   @JavascriptInterface public boolean ready(){return local.ready();}
   @JavascriptInterface public void cancelLogin(){user.cancelLogin();}
   @JavascriptInterface public void cancel(){stop.set(true);qwen.close();workers.execute(()->{cancelModels();user.cancel();});}
   @JavascriptInterface public void release(){inference.execute(qwen::close);}
   @JavascriptInterface public void request(int id,String op,String params){
     boolean model=op.equals("install")||op.equals("infer");
     AtomicBoolean flag=new AtomicBoolean();if(model)stop=flag;
     (model?inference:workers).execute(()->{
       try{
         JSONObject x=new JSONObject(params);
         Object result=true;
         switch(op){
           case "status":
             LocalModel active=local;
             result=user.status().put("qwen",active.ready()).put("supported",active.supported())
               .put("activeQwen",active.ready()?(active.lite?"lite":"standard"):"")
               .put("lite",lite.ready()).put("standard",standard.ready())
               .put("litePartial",lite.part.length()>0).put("standardPartial",standard.part.length()>0);
             break;
           case "login":user.login(MainActivity.this::open);break;
           case "logout":user.logout();break;
           case "select":user.select(x.getString("id"));break;
           case "ask":result=user.ask(x.getString("prompt"),x.optBoolean("web"));break;
           case "install":
             String variant=x.getString("variant");
             if(!variant.equals("lite")&&!variant.equals("standard"))throw new IOException("Выберите версию Qwen");
             LocalModel next=variant.equals("lite")?lite:standard;
             next.install(flag,msg->js("window.sciProgress("+JSONObject.quote(msg)+")"));
             if(flag.get())throw new InterruptedIOException("Загрузка остановлена");
             if(!getSharedPreferences("models",MODE_PRIVATE).edit().putBoolean("lite",next.lite).commit())
               throw new IOException("Не удалось сохранить выбор модели");
             local=next;
             break;
           case "infer":result=qwen.infer(x.getString("prompt"),x.optBoolean("page"),local.lite,flag);break;
           case "export":
             String ext=x.getString("ext"),text=x.getString("text");
             if(!Arrays.asList("json","txt","csv","ics").contains(ext))throw new IOException("Неизвестный формат");
             runOnUiThread(()->{
               if(exportId!=0){reply(id,false,"Сначала завершите сохранение");return;}
               exportId=id;exportText=text;
               try{startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                 .setType(ext.equals("ics")?"text/calendar":"text/plain").putExtra(Intent.EXTRA_TITLE,"SciAtlas."+ext),41);}
               catch(Exception e){exportId=0;exportText=null;reply(id,false,"Не удалось открыть хранилище");}
             });return;
           default:throw new IOException("Неизвестная команда");
         }
         reply(id,true,result);
       }catch(LinkageError err){reply(id,false,"Сборка Qwen требует ARM64");}
       catch(Exception err){
         String text=err.getMessage();
         if(!(err instanceof IOException)||text==null||text.contains("https:")||text.length()>220)text="Не удалось завершить запрос";
         if(err instanceof SocketException||err instanceof SocketTimeoutException)text="Запрос прерван. Проверьте подключение и повторите.";
         reply(id,false,text);
       }
     });
   }
 }
 @Override protected void onActivityResult(int request,int result,Intent data){
    super.onActivityResult(request,result,data);
    Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
    if(request==42&&chooser!=null){
      chooser.onReceiveValue(uri!=null&&"content".equals(uri.getScheme())?new Uri[]{uri}:null);chooser=null;
    }else if(request==41&&exportId!=0){
      int id=exportId;String body=exportText;exportText=null;exportId=0;
      if(uri==null||!"content".equals(uri.getScheme())){reply(id,true,false);return;}
      workers.execute(()->{
        try{
          try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){out.write(body.getBytes(StandardCharsets.UTF_8));}
          reply(id,true,true);
        }catch(Exception e){reply(id,false,"Не удалось сохранить файл");}
      });
    }
 }
 private static WebResourceResponse error(){
   return new WebResourceResponse("text/plain","utf-8",502,"Unavailable",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
 }
 private WebResourceResponse request(String url,int left)throws Exception{
    URL dest=new URL(url);
    String host=dest.getHost().toLowerCase(Locale.ROOT);
    if(left<=0||!"https".equals(dest.getProtocol())||dest.getUserInfo()!=null||dest.getPort()!=-1||
      !host.matches("[a-z0-9.-]+\\.[a-z]{2,}")||host.endsWith(".local")||host.equals("appassets.androidplatform.net"))return error();
    for(InetAddress addr:InetAddress.getAllByName(host)){
      if(addr.isAnyLocalAddress()||addr.isLoopbackAddress()||addr.isLinkLocalAddress()||addr.isSiteLocalAddress()||addr.isMulticastAddress())return error();
      byte[] b=addr.getAddress();
      if(b.length==16&&(b[0]&254)==252||b.length==4&&(b[0]==0||b[0]==100&&(b[1]&192)==64))return error();
    }
    HttpsURLConnection c=(HttpsURLConnection)dest.openConnection();
    try{
      c.setConnectTimeout(10500);c.setReadTimeout(14000);c.setInstanceFollowRedirects(false);
      c.setRequestProperty("User-Agent","SciAtlas-Android");
      if(host.equals("pub.orcid.org")||host.equals("api.github.com"))c.setRequestProperty("Accept","application/json");
      int status=c.getResponseCode();
      if(status>=300&&status<400)return request(new URL(dest,c.getHeaderField("Location")).toString(),left-1);
      if(status!=200)return error();
      String mime=String.valueOf(c.getContentType()).split(";")[0].toLowerCase(Locale.ROOT);
      if(!mime.matches("image/(jpeg|png|gif|webp)|text/html|application/pdf"))mime="text/plain";
      byte[] content;
      try(InputStream in=c.getInputStream();ByteArrayOutputStream data=new ByteArrayOutputStream()){
        byte[] b=new byte[32768];int n;
        while((n=in.read(b))!=-1){if(data.size()+n>10000000)return error();data.write(b,0,n);}content=data.toByteArray();
      }
      Map<String,String> headers=new HashMap<>();
      if("application/pdf".equals(mime)){
        if(android.os.Build.VERSION.SDK_INT<35)return error();
        content=LetterService.read(this,content);
        mime="text/plain";headers.put("X-Letter-Text","1");
      }
      headers.put("Cache-Control","no-store");headers.put("X-Source",dest.toString());
      headers.put("Content-Security-Policy","default-src 'none'; sandbox");
      headers.put("X-Content-Type-Options","nosniff");
      return new WebResourceResponse(mime,"utf-8",200,"OK",headers,new ByteArrayInputStream(content));
    }finally{c.disconnect();}
 }
 @Override public void onCreate(Bundle b){
   super.onCreate(b);
   user=new ChatAccount(this);lite=new LocalModel(this,true);standard=new LocalModel(this,false);
   local=lite.ready() && (!standard.ready() || getSharedPreferences("models",MODE_PRIVATE).getBoolean("lite",false)) ? lite : standard;
   qwen=new QwenClient(this);workspace=new AtomicFile(new File(getNoBackupFilesDir(),"workspace.json"));
   getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
   web=new WebView(this);web.setBackgroundColor(Color.WHITE);
   android.widget.FrameLayout layout=new android.widget.FrameLayout(this);layout.addView(web);
   layout.setOnApplyWindowInsetsListener((v,insets)->{
     v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());return insets;});
   WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
   web.addJavascriptInterface(new Bridge(),"Sci");
   web.setWebChromeClient(new WebChromeClient(){
     @Override public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> cb,FileChooserParams opts){
       if(chooser!=null)chooser.onReceiveValue(null);chooser=cb;
       try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE),42);}
       catch(Exception e){chooser=null;cb.onReceiveValue(null);}return true;
     }
   });
   web.setWebViewClient(new WebViewClient(){
     @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){return true;}
     @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
       String url=r.getUrl().toString();
       try{
         if(!url.startsWith(LOCAL+"/")||!r.getMethod().equals("GET"))return error();
         if(url.startsWith(LOCAL+"/request?")&&!r.isForMainFrame())return request(r.getUrl().getQueryParameter("url"),4);
         String name=url.substring(LOCAL.length()+1);
         String type=name.equals("index.html")?"text/html":name.equals("app.css")?"text/css":
           name.equals("bridge.js")||name.equals("app.js")?"application/javascript":
           name.equals("telegram.svg")?"image/svg+xml":name.equals("mark.png")||name.equals("sfedu.png")?"image/png":null;
         return type==null?error():new WebResourceResponse(type,"UTF-8",getAssets().open(name));
       }catch(Exception e){return error();}
     }
   });
   setContentView(layout);web.loadUrl(LOCAL+"/index.html");
 }
 @Override public void onConfigurationChanged(android.content.res.Configuration c){
   super.onConfigurationChanged(c);
   if ("system".equals(themeMode)) updateBars(themeMode);
 }
 private String themeMode="system";
 @Override public void onBackPressed(){web.evaluateJavascript("window.androidBack && window.androidBack()",v->{if(!"true".equals(v))moveTaskToBack(true);});}
 @Override protected void onDestroy(){
   user.cancelLogin();stop.set(true);workers.execute(()->{user.cancel();cancelModels();});workers.shutdown();
   qwen.close();inference.shutdown();web.destroy();web=null;super.onDestroy();
 }
}
