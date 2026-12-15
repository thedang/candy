import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const srcWasmDir = path.join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const destWasmDir = path.join(root, 'public', 'mediapipe', 'wasm');

if (fs.existsSync(srcWasmDir)) {
  fs.mkdirSync(destWasmDir, { recursive: true });
  for (const file of fs.readdirSync(srcWasmDir)) {
    fs.copyFileSync(path.join(srcWasmDir, file), path.join(destWasmDir, file));
  }
  console.log(`[mediapipe] Copied WASM runtime files to ${destWasmDir}`);
} else {
  console.warn('[mediapipe] WASM source folder not found; runtime will fall back to CDN.');
}
