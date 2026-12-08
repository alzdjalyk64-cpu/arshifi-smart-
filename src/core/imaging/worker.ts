/// <reference lib="webworker" />
// عامل الخلفية لمعالجة الصور الثقيلة حتى لا تتجمد الواجهة
import { runImagingOp, type ImagingRequest } from './ops';

self.onmessage = (ev: MessageEvent<{ id: number; req: ImagingRequest }>) => {
  const { id, req } = ev.data;
  try {
    const { result, transfer } = runImagingOp(req);
    (self as unknown as Worker).postMessage({ id, result }, transfer);
  } catch (e) {
    (self as unknown as Worker).postMessage({ id, error: String((e as Error)?.message || e) });
  }
};
