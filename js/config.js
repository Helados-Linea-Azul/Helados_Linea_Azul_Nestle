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

  // Números de WhatsApp que reciben los pedidos: un botón por cada uno.
  // numero: código de país + número, sin "+", espacios ni guiones. Ej.: '5351234567'
  // nombre: texto corto del botón. El primero es también el contacto del pie.
  WHATSAPP: [
    { nombre: 'WhatsApp 1', numero: '5358883367' },
    // Para añadir otro botón: { nombre: 'WhatsApp 2', numero: '5358477640' }, // Diana
  ],

  // Horario que se muestra al pie de la página. Déjalo en '' para no mostrarlo.
  // Ej.: 'Abierto todos los días de 10:00 a 20:00'
  HORARIO: '',

  // Ubicación de la heladería (de donde sale la mensajería).
  // Oeste = longitud negativa.
  ORIGEN: { lat: 23.09594, lng: -82.42491 },

  // Dirección del local, para quien elige "Recojo en el local". '' = solo el enlace al mapa.
  DIRECCION_LOCAL: 'Calle 74 #29B19 e/ 29B y 29C, Buenavista, Playa',

  MONEDA: 'CUP',

  // La mensajería se calcula con la ruta en MOTO (Valhalla): sin túneles ni
  // calles prohibidas a motos como 5ta Avenida.
  // Si no se puede calcular la ruta por calles, se usa la
  // distancia en línea recta multiplicada por este factor.
  FACTOR_CALLES: 1.3,

  // Más allá de esta distancia: "fuera de zona, consultar".
  MAX_KM: 30,

  // Precio de la mensajería por kilómetro (los km se redondean, ver KM_SUBE_DESDE).
  // El precio real se edita desde el panel de admin y se guarda en
  // Supabase (tabla "ajustes"). Este valor solo se usa si no se puede leer.
  PRECIO_KM_RESPALDO: 220,

  // Las conversiones de USD a CUP (precio de cada helado y total) se
  // redondean siempre hacia arriba, igual que la mensajería.
  // 50 → 1620 = 1650, 1670 = 1700. Pon 1 para no redondear.
  REDONDEO_CUP: 50,

  // Pago por Zelle (desde el exterior): precio en USD de cada helado + este
  // recargo, en USD. 2 → 13 USD = 15 por Zelle, 18 USD = 20 por Zelle.
  // La mensajería se paga aparte, en CUP, al recibir. Los datos de la cuenta
  // Zelle se pasan por WhatsApp (no se publican en la página).
  ZELLE_RECARGO: 2,

  // Redondeo de la distancia que se cobra: a partir de estas décimas se
  // sube al km siguiente. 6 → 7,5 km = 7 km · 7,6 km = 8 km. (5 = redondeo normal)
  KM_SUBE_DESDE: 6,
};
