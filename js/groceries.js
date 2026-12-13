export const SECTIONS = ['Fruta y verdura', 'Carne y pescado', 'Lácteos y huevos', 'Panadería', 'Despensa', 'Congelados', 'Bebidas', 'Limpieza', 'Higiene', 'Otros'];

const WORDS = {
  'Fruta y verdura': 'manzana,pera,platano,banana,naranja,mandarina,limon,lima,fresa,freson,arandano,frambuesa,uva,melon,sandia,kiwi,pina,mango,aguacate,melocoton,nectarina,ciruela,cereza,granada,higo,caqui,papaya,tomate,lechuga,espinaca,rucula,canonigo,cebolla,cebolleta,ajo,patata,boniato,zanahoria,pepino,pimiento,calabacin,calabaza,berenjena,brocoli,coliflor,col,kale,judia verde,esparrago,alcachofa,seta,champinon,puerro,apio,remolacha,rabano,jengibre,perejil,cilantro,albahaca,menta,fruta,verdura,ensalada,hierbas',
  'Carne y pescado': 'pollo,pavo,ternera,cerdo,cordero,conejo,carne,carne picada,hamburguesa,salchicha,chorizo,jamon,lomo,bacon,beicon,fuet,embutido,butifarra,filete,pechuga,costilla,salmon,merluza,bacalao,atun fresco,dorada,lubina,gamba,langostino,mejillon,calamar,sepia,pulpo,pescado,marisco',
  'Lácteos y huevos': 'leche,yogur,kefir,queso,mantequilla,margarina,nata,huevo,mozzarella,parmesano,requeson,cuajada,natilla,flan,leche de avena,leche de soja,leche de almendra,bebida de avena,bebida de soja,bebida de almendra,tofu,hummus',
  'Panadería': 'pan,barra de pan,pan de molde,baguette,croissant,bolleria,magdalena,tortita,tortilla de trigo,pan rallado,bizcocho,pita,bagel',
  Despensa: 'arroz,pasta,macarron,espagueti,fideo,lenteja,garbanzo,alubia,quinoa,cuscus,avena,harina,azucar,sal,pimienta,especia,aceite,vinagre,tomate frito,tomate triturado,atun,conserva,caldo,sopa,cereal,galleta,chocolate,cacao,cafe,te,infusion,miel,mermelada,crema de cacahuete,mantequilla de cacahuete,fruto seco,nuez,nuece,almendra,cacahuete,patatas fritas,aceituna,mayonesa,ketchup,mostaza,salsa,salsa de soja,levadura,leche de coco,snack,tortilla de maiz,nacho',
  Congelados: 'congelado,helado,pizza,croqueta,guisante,hielo,verdura congelada,lasana',
  Bebidas: 'agua,agua con gas,cerveza,vino,cava,zumo,refresco,coca cola,tonica,ginebra,kombucha,vermut,bebida isotonica',
  Limpieza: 'detergente,suavizante,lavavajillas,lejia,friegasuelos,limpiacristales,estropajo,bayeta,bolsa de basura,papel de cocina,papel de aluminio,film,servilleta,fregona,quitagrasas,pastilla lavavajillas,amoniaco,papel de horno',
  Higiene: 'papel higienico,champu,acondicionador,gel,jabon,desodorante,pasta de dientes,cepillo de dientes,hilo dental,compresa,tampon,crema,crema solar,maquinilla,cuchilla,algodon,panuelo,bastoncillo,mascarilla',
};

export const normalize = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
// Drops plural endings and the final 'e', so tomate/tomates and limon/limones meet at the same root.
const singular = (w) => (w.length > 3 ? w.replace(/e?s$/, '').replace(/e$/, '') : w);
const stem = (s) => normalize(s).split(' ').map(singular).join(' ');

// Longest phrase first, so "tomate frito" wins over "tomate".
const INDEX = Object.entries(WORDS)
  .flatMap(([section, words]) => words.split(',').map((w) => [stem(w), section]))
  .sort((a, b) => b[0].length - a[0].length);

export function guessSection(name) {
  const text = ` ${stem(name)} `;
  return INDEX.find(([word]) => text.includes(` ${word} `))?.[1] ?? 'Otros';
}

const UNITS = 'kg|g|gr|l|ml|cl|ud|uds|paquetes?|botes?|latas?|botellas?|bolsas?|docenas?|cajas?|bandejas?|packs?';
/** '2 leche', 'leche x2', '500 g arroz' → { name, qty }. */
export function parseItem(text) {
  const t = text.trim().replace(/\s+/g, ' ');
  let m = t.match(new RegExp(`^(\\d+(?:[.,/]\\d+)?)\\s*(${UNITS})\\s+(?:de\\s+)?(.+)$`, 'i'));
  if (m) return { qty: `${m[1]} ${m[2]}`, name: tidy(m[3]) };
  m = t.match(/^(\d+(?:[.,/]\d+)?)\s*x?\s+(.+)$/i);
  if (m) return { qty: m[1], name: tidy(m[2]) };
  m = t.match(/^(.+?)\s+x\s*(\d+)$/i);
  if (m) return { qty: m[2], name: tidy(m[1]) };
  return { qty: '', name: tidy(t) };
}
const tidy = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const productId = (name) => `prod-${stem(name).replace(/ /g, '-')}`;
