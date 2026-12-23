/// <reference lib="webworker" />
/** Decodes a frame of the folding phone off the main thread and hands the pixels over (frameDecoder.ts). */
self.onmessage = async (e: MessageEvent<{ id: number; blob: Blob; options?: ImageBitmapOptions }>) => {
  const { id, blob, options } = e.data;
  const reply = self as unknown as Worker;
  try {
    // A browser without resize options decodes it whole.
    const bitmap = await (options ? createImageBitmap(blob, options).catch(() => createImageBitmap(blob)) : createImageBitmap(blob));
    reply.postMessage({ id, bitmap }, [bitmap]);
  } catch {
    reply.postMessage({ id });
  }
};
