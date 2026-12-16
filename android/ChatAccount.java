package app.sciatlas.mobile;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import org.json.*;
import java.util.*;
import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.math.BigInteger;
import java.security.*;
import java.security.spec.RSAPublicKeySpec;
import java.util.function.Consumer;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;

// Direct, installed-client flow: https://developers.openai.com/siwc/token-sharing-open-source/sign-in
final class ChatAccount {
  static final String ISS="https://auth.openai.com", API="https://api.openai.com/v1";
  static final String DIRECT="chatgpt.tokens.use.direct", DYNAMIC="dynamic_agent_client";
  static final String TOKEN=ISS+"/api/accounts/oauth/token";
  static final int FLAGS=Base64.URL_SAFE|Base64.NO_WRAP|Base64.NO_PADDING;
  private final SharedPreferences prefs;
  private volatile ServerSocket listener;
  private final Map<Thread,HttpsURLConnection> running=new java.util.concurrent.ConcurrentHashMap<>();
  private final SecureRandom rng=new SecureRandom();
  private final Object authLock=new Object();
  ChatAccount(Context ctx){prefs=ctx.getSharedPreferences("openai-v1",0);}
  static byte[] utf(String s){return s.getBytes(StandardCharsets.UTF_8);}
  static String b64(byte[] b){return Base64.encodeToString(b,FLAGS);}
  static byte[] decode(String s){return Base64.decode(s,FLAGS);}
  String random(){byte[] b=new byte[32];rng.nextBytes(b);return b64(b);}
  static void check(boolean b,String msg)throws IOException{if(!b)throw new IOException(msg);}
  static String form(String... args)throws Exception{
    StringJoiner row=new StringJoiner("&");
    for(int i=0;i<args.length;i+=2)row.add(args[i]+"="+URLEncoder.encode(args[i+1],"UTF-8"));
    return row.toString();
  }
  private SecretKey key() throws Exception{
    String alias="SciAtlas.ChatGPT";
    KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
    if(ks.containsAlias(alias))return (SecretKey)ks.getKey(alias,null);
    KeyGenerator k=KeyGenerator.getInstance("AES","AndroidKeyStore");
    k.init(new KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
      .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
    return k.generateKey();
  }
  private synchronized JSONObject account() throws Exception {
    String saved=prefs.getString("session",null);
    if(saved==null)return null;
    String[] a=saved.split("\\.");
    Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
    c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,decode(a[0])));
    return new JSONObject(new String(c.doFinal(decode(a[1])),StandardCharsets.UTF_8));
  }
  private synchronized void save(JSONObject a)throws Exception {
    Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key());
    check(prefs.edit().putString("session",b64(c.getIV())+"."+b64(c.doFinal(utf(a.toString())))).commit(),"Не удалось сохранить вход");
  }
  JSONObject status()throws Exception{
    JSONObject s=new JSONObject();
    try{
      JSONObject a=account();
      if(a!=null)s.put("login",true).put("email",a.optString("email")).put("models",a.optJSONArray("models")).put("selected",a.optString("selected"));
    }catch(Exception e){s.put("expired",true);}
    return s;
  }
  void cancelLogin(){try{ServerSocket l=listener;if(l!=null)l.close();}catch(IOException ignored){}}
  void cancel(){for(HttpsURLConnection c:running.values())c.disconnect();}
  private static String error(String code){
    if(code.contains("usage_limit")||code.contains("usage_unavailable")||code.equals("429"))return "Достигнут лимит ChatGPT. Проверьте использование тарифа в настройках.";
    if(code.equals("401")||code.equals("invalid_grant"))return "Войдите в ChatGPT заново";
    if(code.equals("403"))return "ChatGPT не разрешил запрос. Проверьте доступ к тарифу и модели.";
    return "ChatGPT не выполнил запрос"+(code.matches("[0-9]{3}")?" · "+code:"");
  }
  static String stream(BufferedReader in)throws Exception{
    StringBuilder result=new StringBuilder();String line;
    while((line=in.readLine())!=null){
      if(!line.startsWith("data:"))continue;
      String data=line.substring(5).trim();
      if(data.equals("[DONE]"))break;
      JSONObject e=new JSONObject(data);
      String t=e.optString("type");
      if(t.equals("response.output_text.delta"))result.append(e.getString("delta"));
      if(t.equals("response.completed")){
        check(result.length()>0,"ChatGPT вернул пустой ответ");return result.toString();
      }
      if(t.equals("response.failed")||t.equals("error")||t.equals("response.incomplete")){
        JSONObject r=e.optJSONObject("response");if(r==null)r=e;
        JSONObject problem=r.optJSONObject("error");
        throw new IOException(error((problem==null?r:problem).optString("code")));
      }
      check(result.length()<2000000,"Слишком большой ответ ChatGPT");
    }
    throw new IOException("Соединение с ChatGPT прервано");
  }
  private String http(String url,String form,String token,boolean infer)throws Exception{
    HttpsURLConnection c=(HttpsURLConnection)new URL(url).openConnection();
    if(infer)running.put(Thread.currentThread(),c);
    try{
      c.setInstanceFollowRedirects(false);c.setConnectTimeout(20000);c.setReadTimeout(infer?150000:25000);
      c.setRequestProperty("Accept",infer?"text/event-stream":"application/json");
      if(token!=null)c.setRequestProperty("Authorization","Bearer "+token);
      if(form!=null){
        c.setDoOutput(true);c.setRequestMethod("POST");
        c.setRequestProperty("Content-Type",infer?"application/json":"application/x-www-form-urlencoded");
        try(OutputStream o=c.getOutputStream()){o.write(utf(form));}
      }
      int status=c.getResponseCode();
      if(status!=200){
        String code=""+status;
        try(BufferedReader er=new BufferedReader(new InputStreamReader(c.getErrorStream()))){
          JSONObject e=new JSONObject(er.readLine());
          if("invalid_grant".equals(e.optString("error")))code="invalid_grant";
        }catch(Exception ignored){}
        throw new IOException(error(code));
      }
      try(BufferedReader in=new BufferedReader(new InputStreamReader(c.getInputStream(),StandardCharsets.UTF_8))){
        if(infer)return stream(in);
        StringBuilder text=new StringBuilder();String l;
        while((l=in.readLine())!=null){text.append(l);check(text.length()<4000000,"Ответ слишком большой");}
        return text.toString();
      }
    }finally{running.remove(Thread.currentThread());c.disconnect();}
  }
  private JSONObject verify(String jwt,String client,String nonce)throws Exception{
    String[] parts=jwt.split("\\.");
    String invalid="Не удалось подтвердить вход через ChatGPT";
    check(parts.length==3,invalid);
    JSONObject h=new JSONObject(new String(decode(parts[0]),StandardCharsets.UTF_8));
    check("RS256".equals(h.getString("alg")),invalid);
    JSONArray keys=new JSONObject(http(ISS+"/.well-known/jwks.json",null,null,false)).getJSONArray("keys");
    boolean signed=false;
    for(int i=0;i<keys.length();i++){
      JSONObject k=keys.getJSONObject(i);
      if(!h.getString("kid").equals(k.optString("kid"))||!"RSA".equals(k.optString("kty")))continue;
      Signature s=Signature.getInstance("SHA256withRSA");
      s.initVerify(KeyFactory.getInstance("RSA").generatePublic(new RSAPublicKeySpec(new BigInteger(1,decode(k.getString("n"))),new BigInteger(1,decode(k.getString("e"))))));
      s.update(utf(parts[0]+"."+parts[1]));signed=s.verify(decode(parts[2]));if(signed)break;
    }
    check(signed,invalid);
    JSONObject p=new JSONObject(new String(decode(parts[1]),StandardCharsets.UTF_8));
    boolean audience=client.equals(p.optString("aud"));JSONArray a=p.optJSONArray("aud");
    if(a!=null)for(int i=0;i<a.length();i++)if(client.equals(a.getString(i)))audience=true;
    check(ISS.equals(p.getString("iss"))&&audience&&client.equals(p.optString("azp",client))&&p.getLong("exp")>System.currentTimeMillis()/1000
      &&(nonce==null||nonce.equals(p.optString("nonce")))&&!p.getString("sub").isEmpty(),invalid);
    return p;
  }
  private JSONObject exchange(String body,String client,String nonce,JSONObject prev)throws Exception {
    JSONObject token=new JSONObject(http(TOKEN,body,null,false));
    String scope=token.optString("scope",nonce==null&&prev!=null?prev.getString("scope"):"");
    check(Arrays.asList(scope.split(" ")).contains(DIRECT),"Доступ к тарифу ChatGPT не предоставлен. Войдите и разрешите использование тарифа.");
    if(nonce!=null||token.has("id_token")){
      JSONObject claims=verify(token.getString("id_token"),client,nonce);
      if(prev!=null)check(prev.getString("sub").equals(claims.getString("sub")),"Аккаунт изменился");
      token.put("sub",claims.getString("sub")).put("email",claims.optString("email"));
    }
    token.getString("access_token");
    if(prev!=null)for(String k:new String[]{"id_token","refresh_token","sub","email","models","selected"})if(!token.has(k))token.put(k,prev.opt(k));
    token.getString("refresh_token");
    token.put("client_id",client).put("scope",scope).put("expires",System.currentTimeMillis()+1000L*token.getLong("expires_in"));
    return token;
  }
  private void models(JSONObject a)throws Exception {
    JSONArray rows=new JSONObject(http(API+"/models",null,a.getString("access_token"),false)).getJSONArray("models"),out=new JSONArray();
    boolean found=false;
    for(int i=0;i<rows.length();i++){
      JSONObject row=rows.getJSONObject(i);if(!"list".equals(row.optString("visibility")))continue;
      String id=row.getString("slug");if(id.equals(a.optString("selected")))found=true;
      out.put(new JSONObject().put("id",id).put("title",row.optString("display_name",id)));
    }
    check(out.length()>0,"В аккаунте нет доступных моделей");
    a.put("models",out);if(!found)a.put("selected",out.getJSONObject(0).getString("id"));save(a);
  }
  void select(String id)throws Exception{
    synchronized(authLock){
      JSONObject a=account();JSONArray choices=a.getJSONArray("models");
      for(int i=0;i<choices.length();i++)if(choices.getJSONObject(i).getString("id").equals(id)){save(a.put("selected",id));return;}
      throw new IOException("Обновите список моделей");
    }
  }
  private static void reply(Socket socket,boolean ok)throws IOException {
    String body=ok?"SciAtlas: вернитесь в приложение для завершения входа.":"SciAtlas: вход не завершён.";
    socket.getOutputStream().write(utf("HTTP/1.1 "+(ok?"200 OK":"400 Bad Request")+"\r\nConnection: close\r\nContent-Type: text/plain; charset=utf-8\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\n\r\n"+body));
  }
  void login(Consumer<String> open)throws Exception {
    synchronized(authLock){
      String host=prefs.getString("host",null);
      if(host==null){host="urn:uuid:"+UUID.randomUUID();check(prefs.edit().putString("host",host).commit(),"Не удалось подготовить вход");}
      JSONObject previous=account();
      String initial=previous==null?DYNAMIC:previous.getString("client_id");
      String state=random(),nonce=random(),verifier=random(),challenge=b64(MessageDigest.getInstance("SHA-256").digest(utf(verifier)));
      String code=null,client=null,callback;
      try(ServerSocket server=new ServerSocket(0,4,InetAddress.getByName("127.0.0.1"))){
        listener=server;
        callback="http://127.0.0.1:"+server.getLocalPort()+"/auth/callback";
        open.accept(ISS+"/api/accounts/authorize?"+form("client_id",initial,"ext_agent_host_id",host,"response_type","code","redirect_uri",callback,"scope","openid profile email offline_access resource.invoke "+DIRECT,"resource",API,"state",state,"nonce",nonce,"code_challenge_method","S256","code_challenge",challenge)+(previous==null?"&agent_name_hint=SciAtlas":""));
        long end=System.currentTimeMillis()+600000;
        while(code==null){
          server.setSoTimeout((int)Math.max(1,end-System.currentTimeMillis()));
          try(Socket s=server.accept()){
            s.setSoTimeout(3500);
            String line=new BufferedReader(new InputStreamReader(s.getInputStream())).readLine();
            if(line==null||line.length()>16384||!line.startsWith("GET /auth/callback?"))continue;
            Uri uri=Uri.parse("http://127.0.0.1"+line.split(" ")[1]);
            if(!state.equals(uri.getQueryParameter("state"))){reply(s,false);continue;}
            if(uri.getQueryParameter("error")!=null){reply(s,false);throw new IOException("Доступ к ChatGPT не предоставлен");}
            client=uri.getQueryParameter("client_id");
            if(client==null)client=initial;
            code=uri.getQueryParameter("code");
            check(!DYNAMIC.equals(client)&&!client.isEmpty()&&(previous==null||client.equals(initial))&&code!=null&&!code.isEmpty(),"Вход не завершён");
            reply(s,true);
          }catch(SocketTimeoutException ignored){}catch(SocketException closed){if(server.isClosed())return;throw closed;}
          check(System.currentTimeMillis()<end,"Время входа истекло");
        }
      }finally{listener=null;}
      JSONObject a=exchange(form("grant_type","authorization_code","client_id",client,"code",code,"code_verifier",verifier,"redirect_uri",callback,"resource",API),client,nonce,previous);
      save(a);models(a);
    }
  }
  void logout()throws Exception{
    cancelLogin();cancel();
    synchronized(authLock){
      try{
        JSONObject a=account();
        if(a!=null)http(ISS+"/api/accounts/oauth/revoke",form("token",a.getString("refresh_token"),"token_type_hint","refresh_token","client_id",a.getString("client_id")),null,false);
      }catch(Exception e){throw new IOException("Вход удалён на устройстве. Проверьте отключение SciAtlas в ChatGPT.");}
      finally{prefs.edit().remove("session").commit();}
    }
  }
  String ask(String prompt,boolean web)throws Exception{
    JSONObject a;
    synchronized(authLock){
      a=account();check(a!=null,"Войдите в ChatGPT");
      if(a.getLong("expires")<System.currentTimeMillis()+90000){
        String id=a.getString("client_id");
        a=exchange(form("grant_type","refresh_token","client_id",id,"resource",API,"refresh_token",a.getString("refresh_token")),id,null,a);
        save(a);
      }
      if(!a.has("selected"))models(a);
    }
    JSONObject req=new JSONObject().put("model",a.getString("selected")).put("store",false).put("stream",true)
      .put("instructions","Помогай с научными задачами. Соблюдай формат ответа.").put("input",new JSONArray().put(new JSONObject().put("role","user").put("content",prompt)));
    if(web)req.put("tools",new JSONArray().put(new JSONObject().put("type","web_search")));
    return http(API+"/responses",req.toString(),a.getString("access_token"),true);
  }
}
