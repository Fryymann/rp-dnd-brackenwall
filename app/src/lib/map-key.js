// What a building is, for the district map colours. One list, so the map, the key and the cards agree.
export const USES = [
  { id: 'shop', label: 'Shops and crafts', color: '#d4a650' },
  { id: 'food', label: 'Food and drink', color: '#e0874a' },
  { id: 'watch', label: 'Watch', color: '#6f9fd8' },
  { id: 'healing', label: 'Healing', color: '#e07a8a' },
  { id: 'faith', label: 'Shrine', color: '#b394e0' },
  { id: 'travel', label: 'Carts and horses', color: '#b98a5a' },
  { id: 'other', label: 'Other', color: '#a8a290' },
  { id: 'home', label: 'Your homes', color: '#7fb3a5' },
];
export const useOf = (id) => USES.find((u) => u.id === id) ?? USES.find((u) => u.id === 'other');
