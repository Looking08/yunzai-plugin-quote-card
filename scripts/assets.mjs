import { copyFile, cp } from 'node:fs/promises';

await cp('src/assets', 'lib/assets', { recursive: true });
await copyFile('frontend/index.html', 'lib/assets/admin.html');
