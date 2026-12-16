package app.sciatlas.mobile;

import android.app.Service;
import android.content.Intent;
import android.os.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

// llama-android 0.1.1 cannot interrupt nativeComplete. Keep inference in a
// private process so stopping a generation never closes the workspace.
public final class QwenService extends Service {
    private final ExecutorService queue = Executors.newSingleThreadExecutor();
    private LocalModel model;
    static final int RUN=1, STOP=2;
    @Override public IBinder onBind(Intent intent) {
        return new Messenger(new Handler(getMainLooper(), message -> {
            if(message.what==STOP) {
                if ((getPackageName()+":qwen").equals(android.app.Application.getProcessName()))
                    android.os.Process.killProcess(android.os.Process.myPid());
                return true;
            }
            if(message.what!=RUN)return false;
            Messenger recipient = message.replyTo;
            String prompt = message.getData().getString("prompt","");
            boolean page = message.getData().getBoolean("page",false);
            boolean lite = message.getData().getBoolean("lite",false);
            queue.execute(()->{
                Message result = Message.obtain();
                try {
                    if(model==null || model.lite!=lite){
                        if(model!=null)model.close();
                        model=new LocalModel(this,lite);
                    }
                    result.getData().putString("text",model.infer(prompt,page));
                } catch (Exception | LinkageError problem) {
                    result.getData().putString("error",problem instanceof java.io.IOException ?
                        problem.getMessage():"Не удалось запустить Qwen");
                }
                try {recipient.send(result);} catch(RemoteException ignored){}
            });
            return true;
        })).getBinder();
    }
    @Override public void onDestroy(){
        queue.execute(()->{if(model!=null)model.close();});
        queue.shutdown();
        super.onDestroy();
    }
}
