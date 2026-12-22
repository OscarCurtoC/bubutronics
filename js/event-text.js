// How the day and time of an event are written. Shared by the calendar and the iPhone widget.
import { addDays, capital, daysBetween, parts, relativeDay, shortDate, weekdayShort } from './dates.js';

export const dayLabel = (day, now) => (daysBetween(now, day) < 2 ? relativeDay(day, now) : `${capital(weekdayShort(day))} ${shortDate(day)}`);

/** "Mañana, 21:00" or "Vie 18 dic, 09:30 a 14:00", for cards seen away from their day. */
export function dayAndTime({ event, start, day }, now) {
  const label = dayLabel(day, now);
  const plain = event.type !== 'special' && !event.time && !(event.end > event.date);
  const when = whenOf(event, start);
  return plain ? label : `${label}, ${when.charAt(0).toLowerCase()}${when.slice(1)}`;
}

export function whenOf(event, start) {
  if (event.type === 'special') {
    const years = parts(start)[0] - parts(event.date)[0];
    return years > 0 ? (years === 1 ? '1 año' : `${years} años`) : 'Fecha especial';
  }
  if (event.time) return event.endTime ? `${event.time} a ${event.endTime}` : event.time;
  if (event.end > event.date) return `Hasta el ${shortDate(addDays(start, daysBetween(event.date, event.end)))}`;
  return event.type === 'reminder' ? 'Recordatorio' : 'Todo el día';
}
