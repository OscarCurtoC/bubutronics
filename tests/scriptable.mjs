// A stand-in for the Scriptable app: enough to run the real widget file and look at what it draws.
import { readFileSync } from 'node:fs';

const code = readFileSync(new URL('../widget/bubutronics.js', import.meta.url), 'utf8');
const AsyncFunction = (async () => {}).constructor;

class Box {
  constructor(kind = 'stack', text) { this.kind = kind; this.text = text; this.children = []; }
  add(kind, text) { const b = new Box(kind, text); this.children.push(b); return b; }
  addText(text) { if (typeof text !== 'string') throw new Error('addText needs a string'); return this.add('text', text); }
  addStack() { return this.add('stack'); }
  addSpacer(length) { return this.add('spacer', length); }
  setPadding(...sides) { this.padding = sides; }
  centerAlignContent() {} centerAlignText() {} layoutVertically() { this.vertical = true; }
  presentSmall() { this.shown = 'small'; } presentMedium() { this.shown = 'medium'; } presentLarge() { this.shown = 'large'; } presentAccessoryRectangular() { this.shown = 'lock'; }
}
export const texts = (box) => (box.kind === 'text' ? [box.text] : box.children.flatMap(texts));

/** `phone` keeps the keychain and the files between runs. `server(url, request)` answers { status, json } or throws. */
export async function run({ phone, server, family = null, answers = [], parameter = null }) {
  const result = { requests: [], alerts: [], widget: null };
  const map = (store) => ({ has: (k) => k in store, get: (k) => { if (!(k in store)) throw new Error(`Missing ${k}`); return store[k]; }, set: (k, v) => { store[k] = v; }, del: (k) => { delete store[k]; } });
  const [keys, disk] = [map(phone.keys), map(phone.disk)];
  const globals = {
    Keychain: { contains: keys.has, get: keys.get, set: keys.set, remove: keys.del },
    FileManager: { local: () => ({ joinPath: (a, b) => `${a}/${b}`, libraryDirectory: () => 'lib', readString: disk.get, writeString: disk.set, fileExists: disk.has, remove: disk.del }) },
    Request: class {
      constructor(url) { this.url = url; this.method = 'GET'; }
      async loadString() { result.requests.push(this); const { status, json } = await server(this.url, this); this.response = { statusCode: status }; return json === undefined ? '' : JSON.stringify(json); }
    },
    ListWidget: class extends Box { constructor() { super('widget'); result.widget = this; } },
    Color: Object.assign(class { constructor(hex) { this.hex = hex; } }, { dynamic: (light, dark) => ({ light: light.hex, dark: dark.hex }) }),
    Font: Object.fromEntries(['system', 'medium', 'semibold', 'bold'].map((w) => [w === 'system' ? 'systemFont' : `${w}SystemFont`, (size) => ({ weight: { system: 400, medium: 500, semibold: 600, bold: 700 }[w], size })])),
    Alert: class {
      constructor() { result.alerts.push(this); this.answer = answers.shift(); }
      addAction() {} addCancelAction() {} addDestructiveAction() {} addTextField() {} addSecureTextField() {}
      textFieldValue(i) { return this.answer.fields[i]; }
      async presentAlert() { return this.answer?.fields ? 0 : this.answer ?? 0; }
      async presentSheet() { return this.answer ?? -1; }
    },
    Size: class { constructor(width, height) { this.width = width; this.height = height; } },
    args: { widgetParameter: parameter },
    Script: { setWidget: (w) => { result.set = w; }, complete: () => { result.complete = true; } },
    config: { runsInWidget: Boolean(family) && !family.startsWith('accessory'), runsInAccessoryWidget: Boolean(family?.startsWith('accessory')), widgetFamily: family },
  };
  await new AsyncFunction(...Object.keys(globals), code)(...Object.values(globals));
  return result;
}
