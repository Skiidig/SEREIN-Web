import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const manifest = JSON.parse(await readFile(new URL('../assets.lock.json', import.meta.url), 'utf8'));
const imageDirectory = fileURLToPath(new URL('../src/assets/images/', import.meta.url));

async function checksum(file) {
  try {
    return createHash('sha256').update(await readFile(file)).digest('hex');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

const [sourceDirectory, ...extra] = process.argv.slice(2);
if (extra.length) {
  console.error('Usage: npm run assets:stage -- <authorized asset directory>');
  process.exitCode = 1;
} else {
  const diagnostics = [];
  const pending = [];
  for (const asset of manifest) {
    const destination = join(imageDirectory, asset.file);
    const installed = await checksum(destination);
    if (installed === asset.sha256) continue;
    if (installed) {
      diagnostics.push(asset.file + ' has a different SHA-256. Keep it outside this checkout and supply the pinned file.');
      continue;
    }
    if (!sourceDirectory || asset.included) {
      diagnostics.push(asset.file + ' is missing.');
      continue;
    }
    const source = resolve(sourceDirectory, asset.file);
    if (await checksum(source) !== asset.sha256) {
      diagnostics.push(asset.file + ' is absent from the supplied directory or has a different SHA-256.');
      continue;
    }
    pending.push({ source, destination });
  }
  if (diagnostics.length) {
    console.error(diagnostics.join('\n'));
    console.error('See ASSETS.md for authorized sources and staging instructions.');
    process.exitCode = 1;
  } else {
    for (const { source, destination } of pending) {
      await copyFile(source, destination, constants.COPYFILE_EXCL);
    }
    console.log('Verified the nine pinned image inputs.');
  }
}
