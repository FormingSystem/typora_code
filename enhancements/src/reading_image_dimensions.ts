/** Screen density includes OS display scaling and the current page zoom. */
export function reading_image_screen_density() {
  const density = window.devicePixelRatio;
  return Number.isFinite(density) && density > 0 ? density : 1;
}

/** Vector layout units and authored responsive density remain browser-owned. */
export function reading_image_uses_screen_pixels(image:HTMLImageElement) {
  const source = image.currentSrc || image.src;
  return !image.srcset && !image.closest('picture')?.querySelector('source[srcset]') &&
    !/^data:image\/svg\+xml[;,]/i.test(source) && !/\.svgz?(?:[?#]|$)/i.test(source);
}

/** Width and height on the HTML image are CSS pixels, including on a high-density display. */
export function reading_image_authored_size(image:HTMLImageElement) {
  function dimension(name:'width'|'height') {
    const raw=image.getAttribute(name)?.trim();
    if (!raw || !/^\d+(?:\.\d+)?$/.test(raw)) return undefined;
    const value=Number(raw);
    return Number.isFinite(value) ? value : undefined;
  }
  const width=dimension('width'), height=dimension('height');
  if (width!==undefined && height!==undefined) return {width,height};
  if ((width===undefined && height===undefined) || !image.naturalWidth || !image.naturalHeight) return undefined;
  const ratio=image.naturalWidth/image.naturalHeight;
  if (width!==undefined) return {width,height:width/ratio};
  if (height!==undefined) return {width:height*ratio,height};
}

export function reading_image_container(image:HTMLImageElement) {
  let parent=image.parentElement;
  while (parent && ['inline','contents'].includes(getComputedStyle(parent).display)) parent=parent.parentElement;
  return parent;
}

export function reading_image_column_width(parent:HTMLElement) {
  const style=getComputedStyle(parent);
  return Math.max(0,parent.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight));
}

export function reading_image_frame(image:HTMLImageElement) {
  const css=getComputedStyle(image);
  const horizontal=parseFloat(css.paddingLeft)+parseFloat(css.paddingRight)+parseFloat(css.borderLeftWidth)+parseFloat(css.borderRightWidth);
  const vertical=parseFloat(css.paddingTop)+parseFloat(css.paddingBottom)+parseFloat(css.borderTopWidth)+parseFloat(css.borderBottomWidth);
  return {horizontal,vertical,border_box:css.boxSizing==='border-box'};
}

export function reading_image_natural_width(image:HTMLImageElement) {
  const authored=reading_image_authored_size(image);
  if (authored) return authored.width;
  const style=getComputedStyle(image),readable=style.getPropertyValue('--reading-image-natural-width').trim();
  if(readable.endsWith('em')){
    const width=parseFloat(readable)*parseFloat(style.fontSize);
    if(Number.isFinite(width)&&width>0)return width;
  }
  return image.naturalWidth / (reading_image_uses_screen_pixels(image) ? reading_image_screen_density() : 1);
}
