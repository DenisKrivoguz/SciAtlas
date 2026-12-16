package dev.ffmpegkit.llama;

// ABI for dev.ffmpegkit-maintained:llama-android:0.1.1. See notices/LICENSE-llama.
public final class LlamaJNI {
    static {
        for (String lib : new String[]{"c++_shared","ggml-base","ggml-cpu","ggml","llama","llama_jni"}) System.loadLibrary(lib);
    }
    public native String nativeGetSystemInfo();
    public native long nativeLoadModel(String path, int context, int threads, int gpuLayers);
    public native String nativeComplete(long handle, String prompt, String system, int limit, float temp, float topP, int topK, int seed);
    public native void nativeReleaseModel(long handle);
}
