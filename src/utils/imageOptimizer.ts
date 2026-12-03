/**
 * Client-side WebP Image Optimization Utilities
 * Compresses uploaded images to lightweight WebP data URLs while preserving
 * aspect ratio and falling back safely for vector SVGs or unsupported browsers.
 */

export interface ImageCompressionOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
}

/**
 * Compresses an uploaded image File into WebP (or preserves SVG XML as-is).
 */
export function compressImageToWebP(
  file: File,
  options: ImageCompressionOptions = {}
): Promise<string> {
  const { maxWidth = 1200, maxHeight = 675, quality = 0.82 } = options;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (!dataUrl) {
        reject(new Error("Failed to read image file."));
        return;
      }

      // Preserve crisp vector graphics without rasterizing
      if (file.type === "image/svg+xml" || dataUrl.startsWith("data:image/svg+xml")) {
        resolve(dataUrl);
        return;
      }

      const img = new Image();
      img.src = dataUrl;
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let width = img.width || maxWidth;
        let height = img.height || maxHeight;

        const widthRatio = maxWidth / width;
        const heightRatio = maxHeight / height;
        const scale = Math.min(1, widthRatio, heightRatio);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        const webpUrl = canvas.toDataURL("image/webp", quality);
        // Some older WebViews return image/png when image/webp is unsupported
        if (webpUrl.startsWith("data:image/webp")) {
          resolve(webpUrl);
        } else {
          resolve(canvas.toDataURL("image/jpeg", quality));
        }
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
}
