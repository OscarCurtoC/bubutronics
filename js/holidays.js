// Public holidays of Spain and Catalonia. Add each new year when the BOE publishes it, around October.
// 2027: BOE-A-2026-21254. Local ones are not included, nor those that fall on a Sunday.
// The third value is true for the Catalan ones.
export const HOLIDAYS = {
  '2026-12-25': ['🎄', 'Navidad'],
  '2026-12-26': ['🎁', 'Sant Esteve', true],
  '2027-01-01': ['🎆', 'Año Nuevo'],
  '2027-01-06': ['👑', 'Reyes'],
  '2027-03-26': ['✝️', 'Viernes Santo'],
  '2027-03-29': ['🐣', 'Lunes de Pascua', true],
  '2027-05-01': ['🛠️', 'Día del Trabajo'],
  '2027-06-24': ['🔥', 'Sant Joan', true],
  '2027-09-11': ['🎗️', 'La Diada', true],
  '2027-10-12': ['🎉', 'Fiesta Nacional'],
  '2027-11-01': ['🕯️', 'Todos los Santos'],
  '2027-12-06': ['📜', 'Día de la Constitución'],
  '2027-12-08': ['🕊️', 'Inmaculada Concepción'],
  '2027-12-25': ['🎄', 'Navidad'],
};
export const nextHoliday = (after) => Object.keys(HOLIDAYS).sort().find((day) => day > after);
