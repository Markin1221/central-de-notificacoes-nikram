export const photoUrl = (id: string) => `/api/v1/images/${id}`;

/** Shrinks a picked image to a JPEG data URL. Re-encoding also removes the location the phone saves in photos. */
export async function shrinkPhoto(file: File, max: number, square = false): Promise<string> {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const { naturalWidth: w, naturalHeight: h } = img;
    const side = Math.min(w, h);
    const [cw, ch] = square ? [side, side] : [w, h];
    const scale = Math.min(1, max / Math.max(cw, ch));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(cw * scale));
    canvas.height = Math.max(1, Math.round(ch * scale));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff'; // JPEG has no transparency
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally { URL.revokeObjectURL(src); }
}
