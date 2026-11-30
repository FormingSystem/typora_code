import DOMPurify from 'dompurify';
import {bind_reading_images} from './reading_image_viewer';
import {reading_image_mime} from './reading_image_mime';
import {resolve_preview_link} from './workspace_link_target';
import {format_file_path} from './file_paths';
import type {workspace_file_host} from './workspace_files';
import {workspace_text} from './workspace_i18n';

export type markdown_image_reader = (href:string, signal:AbortSignal)=>Promise<Blob>;
const attribute = 'data-reading-image-path';
const selector = 'img[' + attribute + ']';

/** Capture image references while the markup is inert, before parsing it into a live document. */
export function sanitize_reading_markdown(html:string, view:'revision'|'diff'|'preview'):string {
  if (/<img\b/i.test(html)) {
    const template = document.createElement('template');
    template.innerHTML = html;
    for (const image of template.content.querySelectorAll('img')) {
      image.setAttribute(attribute, image.getAttribute('src') || '');
      image.removeAttribute('src');
      image.removeAttribute('srcset');
    }
    html = template.innerHTML;
  }
  const forbidden = ['style','iframe','object','embed','form','audio','video','source'];
  if (view === 'diff') forbidden.push('svg','math');
  return DOMPurify.sanitize(html, {
    FORBID_TAGS:forbidden,
    FORBID_ATTR:['src','srcset','style','id','name','contenteditable','autofocus','background','poster'],
    ALLOW_DATA_ATTR:false, ADD_ATTR:[attribute]
  });
}

/** A read-only view owns its requests and object URLs. Its source supplies the bytes for the displayed document. */
export function bind_reading_markdown_images(root:HTMLElement) {
  const viewer = bind_reading_images(root, selector);
  let controller = new AbortController();
  const urls = new Set<string>();
  function clear() {
    controller.abort();
    controller = new AbortController();
    for (const url of urls) URL.revokeObjectURL(url);
    urls.clear();
  }
  async function load(read?:markdown_image_reader, side?:'left'|'right') {
    const {signal} = controller;
    const sources = new Map<string,string>();
    const query = side ? '[data-side=' + side + '] ' + selector : selector;
    for (const image of root.querySelectorAll<HTMLImageElement>(query)) {
      if (signal.aborted) return;
      const href = image.getAttribute(attribute) || '';
      const fallback = (error?:unknown) => {
        if (signal.aborted) return;
        const label = document.createElement('span');
        label.className = 'markdown-diff-attachment';
        label.textContent = (image.alt || workspace_text('git_markdown_diff_image')) + ' [' + href + ']';
        label.title = error instanceof Error ? error.message : href;
        image.replaceWith(label);
      };
      if (!read) { fallback(); continue; }
      try {
        let url = sources.get(href);
        if (!url) {
          const blob = await read(href, signal);
          if (signal.aborted) return;
          const object_url = URL.createObjectURL(blob);
          urls.add(object_url);
          url = object_url + (blob.type === 'image/svg+xml' ? '#image.svg' : '');
          sources.set(href, url);
        }
        image.onerror = () => fallback();
        image.src = url;
      } catch (error) { fallback(error); }
    }
  }
  return {load, clear, dispose(){clear();viewer.dispose();}};
}


/** Automatic previews may read images alongside the document without following external sources. */
export function workspace_markdown_images(files:workspace_file_host, document_path:string):markdown_image_reader {
  const {path_api, fs} = files;
  const inside = (root:string, path:string) => {
    const relative = format_file_path(path_api, path, root, true);
    return relative !== null && !path_api.isAbsolute(relative);
  };
  return async (href, signal) => {
    const unavailable = () => new Error(workspace_text('lookup_preview_the_preview_target_is_not_a_regular_text_file'));
    if (!href || /^([a-z][a-z0-9+.-]*:|[\\/])/iu.test(href)) throw unavailable();
    const workspace = files.context_root();
    const root = workspace && inside(workspace, document_path) ? workspace : path_api.dirname(document_path);
    const target = resolve_preview_link(path_api, document_path, href);
    if (target.kind !== 'file' || !inside(root, target.path)) throw unavailable();
    const mime = reading_image_mime(target.path);
    if (!mime) throw unavailable();
    signal.throwIfAborted();
    const [real_root, real_file] = await Promise.all([fs.promises.realpath(root), fs.promises.realpath(target.path)]);
    if (!inside(real_root, real_file) || !(await fs.promises.stat(real_file)).isFile()) throw unavailable();
    signal.throwIfAborted();
    const bytes = await fs.promises.readFile(real_file,{signal});
    signal.throwIfAborted();
    return new Blob([new Uint8Array(bytes)], {type:mime});
  };
}
