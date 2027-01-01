import { useEffect, useState } from 'react';
import { supabase } from './supabase';

const BUCKET = 'images';
const PUBLIC_PREFIX = `/storage/v1/object/public/${BUCKET}/`;
const LINK_SECONDS = 60 * 60;

/** Path of an image in private storage, or null if it is embedded or hosted elsewhere. */
export function storagePath(image: string): string | null {
  if (image.startsWith('data:')) return null;
  const at = image.indexOf(PUBLIC_PREFIX); // images saved before storage was private
  if (at >= 0) return image.slice(at + PUBLIC_PREFIX.length).split('?')[0];
  return /^https?:/.test(image) ? null : image;
}

/** Turns saved images into addresses the browser can show. They stop working after an hour. */
export function useImageLinks(images: string[], enabled = true): string[] {
  const [links, setLinks] = useState<Record<string, string>>({});
  const key = images.map(storagePath).filter(Boolean).join('\n');

  useEffect(() => {
    if (!enabled || !key) return;
    let current = true;
    supabase.storage.from(BUCKET).createSignedUrls(key.split('\n'), LINK_SECONDS).then(({ data, error }) => {
      if (error) console.warn('Could not load images:', error.message);
      if (current && data) {
        setLinks(Object.fromEntries(data.filter(d => d.path && d.signedUrl).map(d => [d.path!, d.signedUrl])));
      }
    });
    return () => { current = false; };
  }, [key, enabled]);

  return images.map(image => {
    const path = storagePath(image);
    return path ? links[path] || '' : image;
  });
}

/** Deletes files from storage. Call it only once nothing refers to them any more. */
export async function deleteImages(images: string[] = []): Promise<void> {
  const paths = images.map(storagePath).filter((p): p is string => !!p);
  if (!paths.length) return;
  const { error } = await supabase.storage.from(BUCKET).remove(paths);
  if (error) console.warn('Could not delete images from storage:', error.message);
}
