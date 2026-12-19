import { openImageFile, openMapFile } from '../persist.ts';

/** Unsichtbare Dateiauswahl für Bilder und Kartendateien. */
function picker(accept: string, onFile: (f: File) => void) {
  const el = document.createElement('input');
  el.type = 'file';
  el.accept = accept;
  el.hidden = true;
  el.addEventListener('change', () => {
    const f = el.files?.[0];
    el.value = '';
    if (f) onFile(f);
  });
  document.body.append(el);
  return el;
}
let img: HTMLInputElement | null = null, map: HTMLInputElement | null = null;
export const pickImage = () => (img ||= picker('image/*', openImageFile)).click();
export const pickMap = () => (map ||= picker('.json,application/json', openMapFile)).click();
