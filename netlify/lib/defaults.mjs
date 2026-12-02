// Estilos que aparecem no site até a Maria editar no painel.
// price: null = o site mostra "Consulte o valor".
export const DEFAULT_SERVICES = [
  {
    id: 'classico', name: 'Clássico',
    description: 'Um fio de extensão em cada fio natural. Efeito leve, elegante e discreto.',
    price: null, discountPercent: 0, image: 'images/style-classico.jpg', active: true,
  },
  {
    id: 'hibrido', name: 'Híbrido',
    description: 'Mistura de fios clássicos com fans de volume. Textura e equilíbrio entre o natural e o marcante.',
    price: null, discountPercent: 0, image: 'images/style-hibrido.jpg', active: true,
  },
  {
    id: 'volume-russo', name: 'Volume Russo',
    description: 'Fans de fios ultrafinos em cada fio natural. Volume e densidade para um olhar intenso.',
    price: null, discountPercent: 0, image: 'images/style-volume-russo.jpg', active: true,
  },
  {
    id: 'boneca', name: 'Boneca',
    description: 'Fios mais longos no centro do olho, para um olhar aberto, arredondado e delicado.',
    price: null, discountPercent: 0, image: 'images/style-boneca.jpg', active: true,
  },
  {
    id: 'gatinho', name: 'Gatinho',
    description: 'Alongamento gradual até o canto externo, para um olhar sensual e levantado.',
    price: null, discountPercent: 0, image: 'images/style-gatinho.jpg', active: true,
  },
  {
    id: 'fox-eyes', name: 'Fox Eyes',
    description: 'Mapeamento alongado e marcante que levanta o canto externo e afina o olhar.',
    price: null, discountPercent: 0, image: 'images/style-fox-eyes.jpg', active: true,
  },
];

export const DEFAULT_SETTINGS = { whatsapp: '', instagram: '', banner: '' };

export function finalPrice(service) {
  if (service.price == null) return null;
  const pct = Number(service.discountPercent) || 0;
  return Math.round(service.price * (1 - pct / 100) * 100) / 100;
}

export async function loadServices(store) {
  const saved = await store.get('services', { type: 'json' });
  const list = Array.isArray(saved) ? saved : DEFAULT_SERVICES;
  return list.map((s) => ({ ...s, finalPrice: finalPrice(s) }));
}
