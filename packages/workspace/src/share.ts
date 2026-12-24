/** One picture with a text into any application of the phone. The person chooses who gets it; nothing is sent by itself. */
type Bridge = { postMessage(message: string): void }
const bridge = () => (globalThis as { bagytShare?: Bridge }).bagytShare

const asFile = (png: Blob, name: string) => new File([png], name, { type: 'image/png' })
/** `app`: the Android application opens the list of the phone. `web`: the browser does. `none`: there is only saving and copying. */
export function shareWay(): 'app' | 'web' | 'none' {
  if (bridge()) return 'app'
  try { return navigator.canShare?.({ files: [asFile(new Blob(['x']), 'x.png')] }) ? 'web' : 'none' } catch { return 'none' }
}
export async function sharePicture(png: Blob, name: string, title: string, text: string): Promise<'opened' | 'closed' | 'failed'> {
  const app = bridge()
  try {
    if (app) {
      const url = await new Promise<string>((done, fail) => { const reader = new FileReader(); reader.onload = () => done(String(reader.result)); reader.onerror = () => fail(reader.error); reader.readAsDataURL(png) })
      app.postMessage(JSON.stringify({ title, text, png: url.slice(url.indexOf(',') + 1) })); return 'opened'
    }
    await navigator.share({ files: [asFile(png, name)], title, text }); return 'opened'
  } catch (error) { return error instanceof DOMException && error.name === 'AbortError' ? 'closed' : 'failed' }
}
export function savePicture(png: Blob, name: string) {
  const url = URL.createObjectURL(png), link = document.createElement('a')
  link.href = url; link.download = name; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000)
}
