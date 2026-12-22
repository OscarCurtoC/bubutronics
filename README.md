# Bubutronics

App web privada para dos personas: planes sorpresa, calendario, finanzas y lista de la compra. Se instala en el móvil desde el navegador y funciona sin conexión.

Este repositorio solo contiene código. Los datos viven en Supabase y solo los pueden leer las dos cuentas autorizadas.

- `npm run dev`: abre la app en `http://localhost:4173`. Con `config.js` vacío funciona solo en ese dispositivo.
- `npm test`: comprueba las cuentas, las fechas y las categorías.
- Sin compilación: lo que se sube es lo que se publica. La excepción es el widget del iPhone: tras cambiar `widget/source.js` o los módulos que comparte, `npm run widget`.
- Al añadir un archivo, hay que apuntarlo en la lista de `sw.js`.

| Carpeta | Qué hay |
|---|---|
| `js/finance.js`, `js/dates.js` | Reglas de dinero y de fechas, sin interfaz |
| `js/plans.js` | Reglas del juego de tarjetas y estados de ánimo |
| `js/store.js`, `js/sync.js` | Datos en el dispositivo y sincronización |
| `js/views/` | Pantallas |
| `widget/` | Widget del iPhone, para la app Scriptable |
| `supabase/setup.sql` | Tablas y permisos |

En `vendor/` van Preact con htm y supabase-js, con sus licencias.
