/// <reference types="vite/client" />
const files = import.meta.glob('../assets/models/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

export const CARS = Object.entries(files).map(([path, url]) => {
  const id = path.split('/').pop()!.replace('.glb', '');
  return { id, url, name: id.replace(/[-_]/g, ' ') };
});
