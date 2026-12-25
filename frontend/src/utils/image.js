export const MAX_IMAGE_MB = 10;
const MAX_WIDTH = 800;
const MAX_HEIGHT = 600;

const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error('A képet nem sikerült feldolgozni.'));
  img.src = src;
});

// Ellenőrzi és kicsinyíti a képet; JPEG data URL-t ad vissza.
export async function compressImage(file) {
  if (!file.type.startsWith('image/')) {
    throw new Error('Csak képfájlokat tölthetsz fel!');
  }
  if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
    throw new Error(`A kép mérete maximum ${MAX_IMAGE_MB} MB lehet!`);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const scale = Math.min(1, MAX_WIDTH / img.width, MAX_HEIGHT / img.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    // A JPEG nem átlátszó: fehér háttér nélkül az átlátszó részek feketék lennének
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.7);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
