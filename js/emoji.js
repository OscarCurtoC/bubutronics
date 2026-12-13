// Emoji and hue (0-360) of each section, category and card. CSS turns the hue into readable tints.
import { html } from '../vendor/preact-htm.js';
import { normalize } from './groceries.js';

export const SECTION_LOOK = {
  'Fruta y verdura': ['🥦', 145],
  'Carne y pescado': ['🥩', 20],
  'Lácteos y huevos': ['🥚', 90],
  'Panadería': ['🥖', 65],
  Despensa: ['🥫', 45],
  Congelados: ['🧊', 220],
  Bebidas: ['🥤', 350],
  Limpieza: ['🧽', 190],
  Higiene: ['🧴', 305],
  Otros: ['🛒', 270],
};

export const CATEGORY_LOOK = {
  Supermercado: ['🛒', 145],
  Casa: ['🏠', 45],
  Suministros: ['💡', 90],
  Restaurantes: ['🍽️', 20],
  Ocio: ['🍿', 350],
  Transporte: ['🚗', 250],
  Salud: ['💊', 190],
  Ropa: ['👕', 220],
  Suscripciones: ['📺', 290],
  Viajes: ['✈️', 205],
  Regalos: ['🎁', 325],
  Otros: ['📦', 65],
};

const MOVE_LOOK = { contribution: ['🤝', 290], adjust: ['⚖️', 250], tax: ['🏛️', 65], income: ['💰', 145] };
export const WORK_LOOK = ['💼', 45];
export const moveLook = (m) => (m.type === 'expense' ? (m.work ? WORK_LOOK : CATEGORY_LOOK[m.category]) : MOVE_LOOK[m.type]) ?? CATEGORY_LOOK.Otros;
export const billLook = (b) => (b.work ? WORK_LOOK : CATEGORY_LOOK[b.category]) ?? CATEGORY_LOOK.Otros;

/** Rounded tile with the emoji on its own tint. Decorative: the text beside it says the same. */
export const Tile = ({ look: [emoji, hue] }) => html`<span class="tile" style=${`--h:${hue}`} aria-hidden="true">${emoji}</span>`;

// The first match wins, so the specific ones go before the general ones.
const EVENT_WORDS = [
  ['🎂', 'cumple cumpleanos'],
  ['💍', 'boda bodas pedida'],
  ['❤️', 'aniversario valentin romantica romantico'],
  ['🦷', 'dentista ortodoncia'],
  ['🩺', 'medico doctor doctora hospital analisis revision vacuna fisio psicologo ginecologo dermatologo'],
  ['🐾', 'veterinario perro gato'],
  ['📸', 'sesion fotos shooting casting estudio desfile pasarela campana'],
  ['✈️', 'vuelo avion viaje escapada vacaciones aeropuerto'],
  ['🚆', 'tren ave renfe'],
  ['🏨', 'hotel'],
  ['🍽️', 'cena comida restaurante almuerzo brunch barbacoa'],
  ['☕', 'cafe desayuno merienda'],
  ['🍻', 'cervezas copas vermut fiesta'],
  ['🎬', 'cine pelicula'],
  ['🎵', 'concierto festival musica'],
  ['🎭', 'teatro museo exposicion'],
  ['🏋️', 'gym gimnasio entreno entrenar pilates yoga crossfit'],
  ['⚽', 'partido futbol padel tenis'],
  ['🏖️', 'playa piscina'],
  ['⛰️', 'montana excursion senderismo'],
  ['💇', 'peluqueria barbero depilacion manicura pedicura'],
  ['🎁', 'regalo regalos navidad reyes'],
  ['♻️', 'reciclaje basura'],
  ['🧹', 'limpiar limpieza lavadora'],
  ['🚗', 'coche taller itv gasolina'],
  ['📦', 'paquete pedido recoger mudanza'],
  ['📞', 'llamar llamada'],
  ['💶', 'pagar factura banco gestoria hacienda impuestos iva'],
  ['🛒', 'comprar compra super mercadona ametller'],
  ['📚', 'examen clase curso estudiar'],
  ['💼', 'reunion trabajo oficina entrevista'],
].map(([emoji, words]) => [emoji, ` ${words} `]);

const BY_TYPE = { event: '📅', reminder: '🔔', special: '🎉' };

/** The chosen emoji, or the one its title suggests. */
export function eventEmoji({ emoji, title = '', type }) {
  if (emoji) return emoji;
  const words = normalize(title).split(' ').filter((w) => w.length > 2);
  return EVENT_WORDS.find(([, list]) => words.some((w) => list.includes(` ${w} `)))?.[0] ?? BY_TYPE[type] ?? BY_TYPE.event;
}
export const EVENT_CHOICES = ['❤️', '🎂', '🎉', '🍽️', '🍻', '✈️', '🏖️', '🎬', '🎵', '🩺', '🦷', '🏋️', '💇', '📸', '💼', '📚', '🏠', '🚗', '🐾', '🎁', '📞', '💶'];
