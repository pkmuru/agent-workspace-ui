/** Saves what a URL (a `data:` or `blob:` URL) holds as a file. */
export function downloadUrl(fileName: string, url: string): void {
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/** Saves a Blob (a file fetched from our API) as a file. */
export function downloadBlob(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  downloadUrl(fileName, url);
  // The browser has started the download by now; the URL only holds the memory.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Saves text as a file. */
export function downloadText(fileName: string, text: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  downloadUrl(fileName, url);
  // The browser has started the download by now; the URL only holds the memory.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
