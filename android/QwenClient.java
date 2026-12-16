package app.sciatlas.mobile;

import android.content.*;
import android.os.*;
import java.io.IOException;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

// Requests arrive from the activity's serial worker, never from the UI thread.
final class QwenClient {
    private final Context app;
    private Session session;
    private CompletableFuture<Bundle> pending;
    QwenClient(Context context) {app=context.getApplicationContext();}
    private final class Session implements ServiceConnection {
        final CompletableFuture<Messenger> ready=new CompletableFuture<>();
        public void onServiceConnected(ComponentName name,IBinder service) {ready.complete(new Messenger(service));}
        public void onServiceDisconnected(ComponentName name) {lost();}
        public void onBindingDied(ComponentName name) {lost();}
        public void onNullBinding(ComponentName name) {lost();}
        void lost(){
            synchronized(QwenClient.this){if(session==this)close();}
        }
    }
    private synchronized Session acquire(CompletableFuture<Bundle> result,AtomicBoolean stop) throws IOException {
        if(stop.get())throw new IOException("Остановлено");
        if(session==null) {
            Session fresh=new Session();
            if(!app.bindService(new Intent(app,QwenService.class),fresh,Context.BIND_AUTO_CREATE))
                throw new IOException("Не удалось запустить Qwen");
            session=fresh;
        }
        pending=result;
        return session;
    }
    String infer(String prompt,boolean page,boolean lite,AtomicBoolean stop) throws IOException {
        CompletableFuture<Bundle> result=new CompletableFuture<>();
        Session current=acquire(result,stop);
        try {
            Messenger channel=current.ready.get(8,TimeUnit.SECONDS);
            Message m=Message.obtain(null,QwenService.RUN);
            m.getData().putString("prompt",prompt);
            m.getData().putBoolean("page",page);
            m.getData().putBoolean("lite",lite);
            m.replyTo=new Messenger(new Handler(Looper.getMainLooper(),msg->{result.complete(msg.getData());return true;}));
            synchronized(this){
                if(current!=session||stop.get()) throw new IOException("Остановлено");
                channel.send(m);
            }
            Bundle response=result.get(page?60:180,TimeUnit.SECONDS);
            if(response.containsKey("error"))throw new IOException(response.getString("error"));
            return response.getString("text");
        } catch(TimeoutException timeout) {
            close();
            throw new IOException("Qwen не ответила за отведённое время");
        } catch(ExecutionException | RemoteException | CancellationException | InterruptedException e) {
            close();
            throw new IOException("Работа Qwen прервалась");
        } finally {synchronized(this){if(pending==result)pending=null;}}
    }
    synchronized void close(){
        Session current=session;
        if(current==null)return;
        session=null;
        if(pending!=null&&!pending.isDone()){
            Messenger channel=current.ready.getNow(null);
            if(channel!=null)try{channel.send(Message.obtain(null,QwenService.STOP));}catch(RemoteException ignored){}
            pending.cancel(false);
        }
        current.ready.cancel(false);
        app.unbindService(current);
    }
}
