import { browserClient } from "@/lib/auth/browser";

const MAX_SIDE = 2048;
export const fitWithin = (w: number, h: number, max = MAX_SIDE) => {
  const k = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
};

/** Redraws the photo at a sensible size. A redrawn image carries no location or camera data. */
export async function preparePhoto(file: File): Promise<File> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const { width, height } = fitWithin(image.width, image.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No canvas");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    if (!blob) throw new Error("No image");
    return new File([blob], "photo.jpg", { type: "image/jpeg" });
  } finally {
    image.close();
  }
}

const extensions: Record<string, string> = { "image/jpeg": "jpg", "audio/webm": "webm", "audio/mp4": "m4a" };

/** Puts a file in the person's own private folder and returns its path. */
export async function uploadPrivate(file: File, userId: string): Promise<string> {
  const client = browserClient();
  const extension = extensions[file.type];
  if (!client || !extension) throw new Error("Upload unavailable");
  const path = `${userId}/${crypto.randomUUID()}.${extension}`;
  const { error } = await client.storage.from("journal-media").upload(path, file, { contentType: file.type });
  if (error) throw error;
  return path;
}
/** A short-lived private link to one of the person's own files. */
export async function privateUrl(path: string): Promise<string | null> {
  const { data } = (await browserClient()?.storage.from("journal-media").createSignedUrl(path, 3600)) ?? {};
  return data?.signedUrl ?? null;
}
