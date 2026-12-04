// ============================================================
//  Configuración del sitio. Todo lo que el negocio puede
//  querer cambiar está aquí.
// ============================================================
window.CONFIG = {
  NOMBRE_NEGOCIO: 'Helados Línea Azul Nestlé',

  // Supabase: la key "publishable" es pública por diseño.
  // NUNCA pongas aquí la contraseña de la base de datos ni la "secret key".
  SUPABASE_URL: 'https://wnnlujcniifhydyxdvjj.supabase.co',
  SUPABASE_KEY: 'sb_publishable_GVBoIKbZSX5yyY2BqdD54A_-TrIxWfR',

  // Número de WhatsApp que recibe los pedidos: código de país + número,
  // sin "+", espacios ni guiones. Ej.: '5351234567'
  WHATSAPP: '5358883367',

  // Ubicación de la heladería (de donde sale la mensajería).
  // Oeste = longitud negativa.
  ORIGEN: { lat: 23.09594, lng: -82.42491 },

  MONEDA: 'CUP',

  // Si no se puede calcular la ruta por calles (OSRM), se usa la
  // distancia en línea recta multiplicada por este factor.
  FACTOR_CALLES: 1.3,

  // Más allá de esta distancia: "fuera de zona, consultar".
  MAX_KM: 20,

  // Precio de la mensajería por kilómetro (se cobra cada km empezado).
  // El precio real se edita desde el panel de admin y se guarda en
  // Supabase (tabla "ajustes"). Este valor solo se usa si no se puede leer.
  PRECIO_KM_RESPALDO: 220,

  // Las conversiones de USD a CUP (precio de cada helado y total) se
  // redondean al múltiplo más cercano; la mensajería, siempre hacia arriba.
  // 50 → 1670 = 1650, 1680 = 1700. Pon 1 para no redondear.
  REDONDEO_CUP: 50,

  // Redondeo de la distancia que se cobra: a partir de estas décimas se
  // sube al km siguiente. 6 → 7,5 km = 7 km · 7,6 km = 8 km. (5 = redondeo normal)
  KM_SUBE_DESDE: 6,
};
