package app.sciatlas.mobile;

import android.app.Service;
import android.content.*;
import android.graphics.pdf.PdfRenderer;
import android.graphics.pdf.content.PdfPageTextContent;
import android.os.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;

// Only a read-only descriptor crosses the process boundary. The parser runs
// in an isolated UID, without network, workspace or credential access.
public final class LetterService extends Service {
    @Override public IBinder onBind(Intent intent) {
        return new Messenger(new Handler(Looper.getMainLooper(), message -> {
            StringBuilder output = new StringBuilder();
            try (ParcelFileDescriptor fd = message.getData().getParcelable("pdf", ParcelFileDescriptor.class);
                 PdfRenderer renderer = new PdfRenderer(fd)) {
                for (int i=0; i<Math.min(12, renderer.getPageCount()) && output.length()<65000; i++) {
                    try (PdfRenderer.Page page = renderer.openPage(i)) {
                        for (PdfPageTextContent row:page.getTextContents()) {
                            String text=row.getText();
                            output.append(text,0,Math.min(text.length(),65000-output.length())).append(' ');
                            if (output.length()>=65000) break;
                        }
                    }
                }
            } catch (Exception ignored) {}
            Message reply = Message.obtain();
            reply.getData().putString("text", output.toString());
            try {message.replyTo.send(reply);} catch (RemoteException ignored) {}
            return true;
        } )).getBinder();
    }
    static byte[] read(Context ctx, byte[] pdf) throws Exception {
        File f=File.createTempFile("letter", ".pdf",ctx.getCacheDir());
        CompletableFuture<String> result=new CompletableFuture<>();
        try {
            try(FileOutputStream file=new FileOutputStream(f)) {file.write(pdf);}
            try(ParcelFileDescriptor fd=ParcelFileDescriptor.open(f,ParcelFileDescriptor.MODE_READ_ONLY)){
                f.delete();
                ServiceConnection connection=new ServiceConnection(){
                    @Override public void onServiceConnected(ComponentName name,IBinder service){
                        Message msg=Message.obtain();
                        msg.getData().putParcelable("pdf",fd);
                        msg.replyTo=new Messenger(new Handler(Looper.getMainLooper(), reply->{
                            result.complete(reply.getData().getString("text","")); return true;
                        }));
                        try{new Messenger(service).send(msg);}catch(Exception e){result.complete("");}
                    }
                    @Override public void onServiceDisconnected(ComponentName name){result.complete("");}
                };
                if(!ctx.bindService(new Intent(ctx,LetterService.class),connection,Context.BIND_AUTO_CREATE))return new byte[0];
                try{return result.get(6,TimeUnit.SECONDS).getBytes(StandardCharsets.UTF_8);}
                finally{ctx.unbindService(connection);}
            }
        }finally{f.delete();}
    }
}
