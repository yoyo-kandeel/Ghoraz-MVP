/// <reference types="vite/client" />
const files = import.meta.glob('../assets/models/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

const names: Record<string, string> = {
  'airport-apron-bus': 'حافلة المطار',
  'box-truck': 'شاحنة صندوقية',
  'city-bus': 'حافلة المدينة',
  'crew-van': 'فان مزدوج المقصورة',
  'desert-performance-pickup': 'بيك أب صحراوي رياضي',
  'double-decker-bus': 'حافلة بطابقين',
  'flagship-luxury-saloon': 'سيدان فاخرة',
  'high-roof-van': 'فان بسقف مرتفع',
  'long-nose-truck': 'شاحنة بمقدمة طويلة',
  'luxury-crew-cab-pickup': 'بيك أب فاخر مزدوج المقصورة',
  'mid-engine-supercar': 'سيارة خارقة بمحرك وسطي',
  'open-top-tour-bus': 'حافلة سياحية مكشوفة',
  'panel-van': 'فان بضائع',
  'passenger-van': 'فان ركاب',
  'refrigerated-truck': 'شاحنة مبردة',
  'tractor-unit': 'رأس جرار',
  'v12-grand-tourer': 'كوبيه رياضية V12',
  'vip-luxury-van': 'فان فاخر',
};

export const CARS = Object.entries(files).map(([path, url]) => {
  const id = path.split('/').pop()!.replace('.glb', '');
  return { id, url, name: names[id] ?? id.replace(/[-_]/g, ' ') };
});
