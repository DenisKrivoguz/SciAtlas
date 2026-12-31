// Desktop-only worker. Android extracts the PDF layer in LetterService.
const {
  Worker,
  parentPort,
  workerData,
  isMainThread,
} = require("node:worker_threads");
if (!isMainThread && workerData?.letter) {
  (async () => {
    const { getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(workerData.letter, {
      verbosity: 0,
      isEvalSupported: false,
      useSystemFonts: false,
      disableFontFace: true,
      useWorkerFetch: false,
      stopAtErrors: false,
    });
    let text = "";
    for (
      let i = 1;
      i <= Math.min(12, pdf.numPages) && text.length < 65000;
      i++
    ) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      text += content.items.map((item) => item.str).join(" ") + " ";
      page.cleanup();
    }
    await pdf.cleanup();
    parentPort.postMessage(text.slice(0, 65000));
  })().catch(() => parentPort.postMessage(""));
}
module.exports = function readLetter(data, signal) {
  if (signal.aborted || data.length > 3500000) return Promise.resolve("");
  return new Promise((resolve) => {
    const worker = new Worker(__filename, {
      workerData: { letter: new Uint8Array(data) },
      resourceLimits: { maxOldGenerationSizeMb: 120 },
    });
    const stop = () => finish("");
    const timeout = setTimeout(stop, 7500);
    function finish(text) {
      clearTimeout(timeout);
      signal.removeEventListener("abort", stop);
      worker.removeListener("exit", stop);
      worker.terminate().catch(() => {});
      resolve(text);
    }
    signal.addEventListener("abort", stop, { once: true });
    worker.once("error", stop);
    worker.once("exit", stop);
    worker.once("message", finish);
  });
};
