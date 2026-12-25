/** Background removal runs on the device. The model (Apache 2.0) downloads once, then works offline. Photos never leave. */
let pipe: Promise<any> | null = null
const MODEL = 'onnx-community/ormbg-ONNX'
export async function cutout(b: Blob, note: (s: string) => void): Promise<Blob> {
  const { AutoModel, AutoProcessor, RawImage } = await import('@huggingface/transformers')
  const got: Record<string, [number, number]> = {}
  pipe ??= (async () => {
    const gpu = !!(await (navigator as any).gpu?.requestAdapter().catch(() => null))
    const progress_callback = (p: any) => { if (p.status === 'progress' && p.total) { got[p.file] = [p.loaded, p.total]; const v = Object.values(got); note(`Getting the tool ready, ${Math.round((100 * v.reduce((a, x) => a + x[0], 0)) / v.reduce((a, x) => a + x[1], 0))}%`) } }
    const load = (device: string, dtype: string) => AutoModel.from_pretrained(MODEL, { dtype, device, progress_callback } as any)
    return Promise.all([gpu ? load('webgpu', 'fp16').catch(() => load('wasm', 'int8')) : load('wasm', 'int8'), AutoProcessor.from_pretrained(MODEL, {})])
  })()
  pipe.catch(() => { pipe = null })
  const [model, proc] = await pipe; note('Cutting out')
  const img = await RawImage.fromBlob(b), { pixel_values } = await proc(img.clone().rgb()), r = await model({ pixel_values })
  const out: any = Object.values(r)[0], m = await RawImage.fromTensor(out[0].mul(255).to('uint8')).resize(img.width, img.height)
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d')!; g.drawImage(await createImageBitmap(b), 0, 0, img.width, img.height)
  const d = g.getImageData(0, 0, c.width, c.height); for (let i = 0; i < m.data.length / m.channels; i++) d.data[i * 4 + 3] = Math.min(d.data[i * 4 + 3], m.data[i * m.channels]); g.putImageData(d, 0, 0)
  return new Promise(res => c.toBlob(x => res(x!), 'image/png'))
}
