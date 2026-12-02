import sharp from 'sharp';
import { readFile, mkdir } from 'node:fs/promises';

// Genera los íconos de la APK (android/) a partir de los SVG de la PWA
const RES = 'android/app/src/main/res';
const BG = '#2F6B63'; // fondo de icon-maskable.svg y theme_color del manifest
const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

async function svgBuffer(path) {
  return Buffer.from((await readFile(path, 'utf8')).replace('width="100%" height="100%"', 'width="512" height="512"'));
}

const icon = await svgBuffer('public/icon.svg');
const maskable = await svgBuffer('public/icon-maskable.svg');

for (const [name, scale] of Object.entries(densities)) {
  const dir = `${RES}/mipmap-${name}`;
  await mkdir(dir, { recursive: true });

  // Ícono clásico (Android < 8): 48dp
  const legacy = Math.round(48 * scale);
  for (const file of ['ic_launcher.png', 'ic_launcher_round.png']) {
    await sharp(icon, { density: 384 }).resize(legacy, legacy).png().toFile(`${dir}/${file}`);
  }

  // Ícono adaptable (Android 8+): capa de 108dp; la zona segura del maskable (80%) ocupa los 72dp visibles
  const layer = Math.round(108 * scale);
  const inner = Math.round(90 * scale);
  const fg = await sharp(maskable, { density: 384 }).resize(inner, inner).png().toBuffer();
  await sharp({ create: { width: layer, height: layer, channels: 4, background: BG } })
    .composite([{ input: fg, gravity: 'center' }])
    .png()
    .toFile(`${dir}/ic_launcher_foreground.png`);
}

await mkdir(`${RES}/drawable`, { recursive: true });
await sharp(icon, { density: 384 }).resize(256, 256).png().toFile(`${RES}/drawable/splash.png`);
console.log('✓ Íconos de Android generados en', RES);
