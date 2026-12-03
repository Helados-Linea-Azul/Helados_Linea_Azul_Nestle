// ============================================================
//  Configuración del sitio. Todo lo que el negocio puede
//  querer cambiar está aquí.
// ============================================================
window.CONFIG = {
  NOMBRE_NEGOCIO: 'Helados Azul Brigette',

  // Supabase: la key "publishable" es pública por diseño.
  // NUNCA pongas aquí la contraseña de la base de datos ni la "secret key".
  SUPABASE_URL: 'https://wnnlujcniifhydyxdvjj.supabase.co',
  SUPABASE_KEY: 'sb_publishable_GVBoIKbZSX5yyY2BqdD54A_-TrIxWfR',

  // Número de WhatsApp que recibe los pedidos: código de país + número,
  // sin "+", espacios ni guiones. Ej.: '5351234567'
  WHATSAPP: '5358883367',

  // Ubicación de la heladería (de donde sale la mensajería).
  // PROVISIONAL: el Capitolio. Cámbiala por la real.
  ORIGEN: { lat: 23.1352, lng: -82.3596 },

  MONEDA: 'CUP',

  // Si no se puede calcular la ruta por calles (OSRM), se usa la
  // distancia en línea recta multiplicada por este factor.
  FACTOR_CALLES: 1.3,

  // Más allá de esta distancia: "fuera de zona, consultar".
  MAX_KM: 20,

  // Precio de la mensajería. Elige el modo:
  //  - 'tramos':  precio fijo según el tramo de distancia.
  //  - 'bloques': base + precio por cada bloque de N km (cadaKm: 1 = por km).
  // PRECIOS DE EJEMPLO: aún no están decididos.
  MENSAJERIA: {
    modo: 'tramos',
    tramos: [
      { hastaKm: 3,  precio: 300 },
      { hastaKm: 6,  precio: 500 },
      { hastaKm: 10, precio: 800 },
      { hastaKm: 15, precio: 1200 },
      { hastaKm: 20, precio: 1600 },
    ],
    bloques: { base: 200, cadaKm: 5, precioBloque: 300 },
  },
};
