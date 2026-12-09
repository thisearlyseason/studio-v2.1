type DocumentBridge = { postMessage(message: unknown): Promise<unknown> };
function bridge(): DocumentBridge | undefined {
  return (window as Window & { webkit?: { messageHandlers?: { squadNativeDocuments?: DocumentBridge } } })
    .webkit?.messageHandlers?.squadNativeDocuments;
}
function report(error: unknown) {
  window.alert(error instanceof Error ? error.message : 'The export could not open. Please try again.');
}
export function printHTML(html: string) {
  const native = bridge();
  if (native) { void native.postMessage({ version: 1, action: 'print', html }).catch(report); return; }
  const popup = window.open('', '_blank');
  if (!popup) return;
  popup.onload = () => popup.print();
  popup.document.write(html); popup.document.close();
}
export function shareNativeFile(filename: string, data: string | Uint8Array): boolean {
  const native = bridge();
  if (!native) return false;
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  if (bytes.byteLength > 10 * 1024 * 1024) { report(new Error('This export exceeds 10 MB.')); return true; }
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  void native.postMessage({ version: 1, action: 'share', filename, base64: btoa(binary) }).catch(report);
  return true;
}

export function shareNativeDataURL(filename: string, url: string): boolean {
  const native = bridge();
  if (!native) return false;
  if (!url.startsWith('data:image/png;base64,') || url.length > 14 * 1024 * 1024) {
    report(new Error('This image export is too large or unsupported.')); return true;
  }
  void native.postMessage({ version: 1, action: 'share', filename,
    base64: url.slice('data:image/png;base64,'.length) }).catch(report);
  return true;
}
