package app.sciatlas.mobile;

import android.content.Context;
import dev.ffmpegkit.llama.LlamaJNI;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import javax.net.ssl.HttpsURLConnection;
import java.security.*;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Consumer;

final class LocalModel {
  final long SIZE;
  final String SHA, SOURCE;
  final boolean lite;
  final File file, part;
  private long handle;
  private LlamaJNI llama;
  private volatile HttpsURLConnection download;
  LocalModel(Context context, boolean lite) {
    this.lite=lite;
    SIZE = lite ? 639446688L : 1834426016L;
    SHA = lite ? "9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031"
               : "061b54daade076b5d3362dac252678d17da8c68f07560be70818cace6590cb1a";
    SOURCE = lite ? "https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q8_0.gguf"
                  : "https://huggingface.co/Qwen/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q8_0.gguf";
    file = new File(context.getNoBackupFilesDir(), lite ? "qwen3-0.6b-q8.gguf" : "qwen3-1.7b-q8.gguf");
    part = new File(file+".part");
  }
  boolean ready(){return file.length()==SIZE;}
  boolean supported(){
    try {return !new LlamaJNI().nativeGetSystemInfo().isEmpty();} catch (LinkageError bad){return false;}
  }
  void cancel(){HttpsURLConnection c=download;if(c!=null)c.disconnect();}
  synchronized void install(AtomicBoolean stop,Consumer<String> progress) throws Exception {
    if(ready())return;
    if(!supported())throw new IOException("Для Qwen нужен процессор ARM64");
    if(part.length()>SIZE && !part.delete())throw new IOException("Проверьте хранилище");
    if(file.getParentFile().getUsableSpace()<SIZE-part.length()+120000000L) throw new IOException("Недостаточно места для Qwen");
    try {
      long offset=part.length();
      URL url=new URL(SOURCE);
      for(int n=0;offset<SIZE && n<8;n++){
        if(stop.get())throw new InterruptedIOException();
        String host=url.getHost();
        if(!"https".equals(url.getProtocol()) || !(host.equals("huggingface.co")||host.endsWith(".huggingface.co")||host.endsWith(".hf.co")))throw new IOException("Неизвестный источник модели");
        HttpsURLConnection c=(HttpsURLConnection)url.openConnection();download=c;
        try{
          c.setInstanceFollowRedirects(false);c.setConnectTimeout(20000);c.setReadTimeout(40000);
          c.setRequestProperty("Accept-Encoding","identity");
          if(offset>0)c.setRequestProperty("Range","bytes="+offset+"-");
          int code=c.getResponseCode();
          if(code>=300&&code<400){url=new URL(url,c.getHeaderField("Location"));continue;}
          if(code==200)offset=0;
          else if(code!=206||!String.valueOf(c.getHeaderField("Content-Range")).startsWith("bytes "+offset+"-"))throw new IOException("Qwen · HTTP "+code);
          if(c.getContentLengthLong()>SIZE-offset)throw new IOException("Файл модели изменился");
          try(InputStream in=c.getInputStream();FileOutputStream out=new FileOutputStream(part,offset>0)){
            int r;byte[] b=new byte[131072];long last=0;
            while((r=in.read(b))!=-1){
              if(stop.get())throw new InterruptedIOException();
              if(offset+r>SIZE)throw new IOException("Размер модели изменился");
              out.write(b,0,r);offset+=r;
              if(System.currentTimeMillis()-last>400){progress.accept("Qwen · "+offset*100/SIZE+" %");last=System.currentTimeMillis();}
            }
            out.getFD().sync();
          }
          break;
        }finally{c.disconnect();download=null;}
      }
      if(part.length()!=SIZE)throw new IOException("Загрузка прервалась. Можно продолжить.");
      progress.accept("Проверяю Qwen");
      MessageDigest digest=MessageDigest.getInstance("SHA-256");
      try(InputStream in=new FileInputStream(part)){
        int r;byte[] b=new byte[262144];
        while((r=in.read(b))!=-1){if(stop.get())throw new InterruptedIOException();digest.update(b,0,r);}
      }
      if(!SHA.equals(String.format("%064x",new java.math.BigInteger(1,digest.digest())))){
        part.delete();throw new IOException("Контрольная сумма не совпала. Скачайте Qwen заново.");
      }
      if(!part.renameTo(file))throw new IOException("Не удалось сохранить модель");
    }catch(IOException problem){
      if(stop.get())throw new InterruptedIOException("Загрузка остановлена");
      throw new IOException("Qwen · "+(problem.getMessage()!=null && !problem.getMessage().contains("https:")?problem.getMessage():"Не удалось скачать модель"));
    }
  }
  synchronized String infer(String prompt,boolean page) throws Exception{
    if(!ready())throw new IOException("Скачайте Qwen в настройках");
    // The pinned JNI library decodes each prompt in a single 2048-token batch.
    if(prompt.getBytes("UTF-8").length>1850)throw new IOException("Сократите запрос к Qwen");
    if(handle==0){
      llama=new LlamaJNI();handle=llama.nativeLoadModel(file.getPath(),4096,Math.min(4,Runtime.getRuntime().availableProcessors()),0);
      if(handle==0)throw new IOException("Qwen не запустилась. Проверьте свободную память.");
    }
    String raw=llama.nativeComplete(handle,prompt+"\n/no_think","Только JSON по-русски.",page?360:1100,0.2f,0.9f,30,42);
    String text=new JSONObject(raw).optString("text");
    if(text.isEmpty())throw new IOException("Нет ответа Qwen");
    return text;
  }
  synchronized void close(){if(handle!=0){llama.nativeReleaseModel(handle);handle=0;}}
}
