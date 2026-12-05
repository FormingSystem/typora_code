const formats = new Map([
  ['gif','image/gif'], ['png','image/png'], ['apng','image/png'],
  ['jpg','image/jpeg'], ['jpeg','image/jpeg'], ['webp','image/webp'],
  ['bmp','image/bmp'], ['avif','image/avif'], ['svg','image/svg+xml'], ['ico','image/x-icon']
]);

export function reading_image_mime(path:string):string|undefined {
  const extension = path.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase();
  return extension ? formats.get(extension) : undefined;
}

/** A relative image reference can be read by its document owner after that owner checks the resolved path. */
export function local_image_link(href:string):boolean {
  let path = href.trim().split('#', 1)[0];
  if (path.includes('?')) return false;
  try { path = decodeURIComponent(path); } catch { /* Retain literal percent signs in local filenames. */ }
  return !/^(?:[a-z][a-z\d+.-]*:|[\\/])/iu.test(path) && reading_image_mime(path) !== undefined;
}
