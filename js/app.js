// Página pública: sabores con precio, mensajería, total y pedido por WhatsApp.
// Los helados tienen precio en USD; la mensajería, en CUP. El cliente elige
// en qué moneda paga y TODO se muestra en esa moneda, convirtiendo con la tasa.
const C = window.CONFIG;
const $ = (s) => document.querySelector(s);

// Almacenamiento en el propio teléfono del cliente (nunca se envía a la base de datos).
// En modo privado o con datos bloqueados puede fallar: entonces simplemente no se recuerda.
function leerLocal(clave) {
  let v;
  try { v = localStorage.getItem(clave); } catch { return null; }
  try { return JSON.parse(v); } catch { return v; } // valores antiguos guardados como texto ('CUP')
}
borrarMonedaAntigua(); // versiones anteriores recordaban la forma de pago
function borrarMonedaAntigua() {
  try { localStorage.removeItem('moneda'); } catch { /* sin almacenamiento */ }
}
function guardarLocal(clave, valor) {
  try {
    valor == null ? localStorage.removeItem(clave) : localStorage.setItem(clave, JSON.stringify(valor));
  } catch { /* sin almacenamiento: no pasa nada */ }
}

const estado = {
  sabores: [],
  cantidades: new Map(), // id del sabor -> cantidad
  entrega: 'domicilio',
  destino: null,   // { lat, lng }
  km: null,
  estimado: false, // true si la distancia es aproximada (sin ruta en moto)
  precio: null,    // precio de la mensajería en CUP; null = fuera de zona
  calculando: false,
  precioKm: C.PRECIO_KM_RESPALDO,
  minimoEnvio: 0,  // CUP; 0 = sin mínimo
  tasaUsd: null,   // CUP por 1 USD; null = sin tasa (no se puede pagar en CUP)
  moneda: 'USD', // siempre se entra en USD; no se recuerda entre visitas
};

// ============================================================
//  Monedas y formato
// ============================================================
// Las conversiones USD → CUP se redondean SIEMPRE HACIA ARRIBA al múltiplo
// de REDONDEO_CUP (con 50: 1620 → 1650, 1670 → 1700, 1700 → 1700).
const redondear = (n) => Math.ceil(n / C.REDONDEO_CUP) * C.REDONDEO_CUP;
const cup = (n) => `${Math.round(n).toLocaleString('es')} CUP`;
const usd = (n) => `${n.toFixed(2)} USD`;

// Forma de pago activa: 'USD' (efectivo), 'CUP' (solo si hay tasa) o 'ZELLE' (desde el exterior).
// Zelle se muestra en USD.
function monedaActiva() {
  if (estado.moneda === 'ZELLE') return 'ZELLE';
  return estado.tasaUsd && estado.moneda === 'CUP' ? 'CUP' : 'USD';
}
const fmt = (n) => (monedaActiva() === 'CUP' ? cup(n) : usd(n));
const NOMBRE_PAGO = { USD: 'USD', CUP: 'CUP', ZELLE: 'Zelle (desde el exterior)' };

// Precio unitario de un helado (USD) en la forma de pago activa
function precioHelado(precioUsd) {
  const m = monedaActiva();
  if (m === 'CUP') return redondear(precioUsd * estado.tasaUsd);
  if (m === 'ZELLE') return precioUsd + C.ZELLE_RECARGO;
  return precioUsd;
}
// Mensajería (CUP) en la forma de pago activa; null = se cobra aparte en CUP
// (con Zelle siempre; en USD si no hay tasa para convertir)
function precioEnvio(precioCup) {
  const m = monedaActiva();
  if (m === 'CUP') return precioCup;
  if (m === 'ZELLE') return null;
  return estado.tasaUsd ? precioCup / estado.tasaUsd : null;
}
// Texto de la mensajería: si no se puede convertir, se deja en CUP
function textoEnvio(precioCup) {
  const v = precioEnvio(precioCup);
  return v === null ? cup(precioCup) : fmt(v);
}

function leer(ruta) {
  return fetch(`${C.SUPABASE_URL}/rest/v1/${ruta}`, { headers: { apikey: C.SUPABASE_KEY } })
    .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
}

// ============================================================
//  Ajustes: precio por km y tasa CUP/USD (editables desde admin)
// ============================================================
async function cargarAjustes() {
  try {
    const [fila] = await leer('ajustes?select=*&id=eq.1');
    if (fila) {
      estado.precioKm = Number(fila.precio_km);
      estado.minimoEnvio = Number(fila.minimo_envio) > 0 ? Number(fila.minimo_envio) : 0;
      estado.tasaUsd = Number(fila.tasa_usd) > 0 ? Number(fila.tasa_usd) : null;
    }
  } catch {
    // Se queda con PRECIO_KM_RESPALDO y sin tasa
  }
  $('#tasa').textContent = estado.tasaUsd ? `💵 Tasa: 1 USD = ${cup(estado.tasaUsd)}` : '';
  $('#tasa').hidden = !estado.tasaUsd;
  // Sin tasa no se puede convertir a CUP: se ocultan esa opción (USD y Zelle quedan).
  $('#opcionCup').hidden = !estado.tasaUsd;
  document.querySelector(`input[name=moneda][value=${monedaActiva()}]`).checked = true;
  refrescarPrecios();
}

// Vuelve a pintar todo lo que depende de la moneda o de los ajustes
function refrescarPrecios() {
  $('#avisoZelle').hidden = monedaActiva() !== 'ZELLE';
  $('#tarifa').textContent = `Mensajería: ${cup(estado.precioKm)} por km` +
    (estado.minimoEnvio ? ` (mínimo ${cup(estado.minimoEnvio)}).` : '.');
  if (estado.sabores.length) pintarSabores();
  if (estado.destino && !estado.calculando) {
    estado.precio = precioMensajeria(estado.km); // por si cambió el precio por km
    pintarMensajeria();
  }
  actualizarResumen();
}

document.querySelectorAll('input[name=moneda]').forEach((r) => {
  r.onchange = () => {
    estado.moneda = r.value;
    refrescarPrecios();
  };
});

// ============================================================
//  Sabores
// ============================================================
async function cargarSabores() {
  const cont = $('#sabores');
  const fila = '<div class="sabor esqueleto"><span class="bola"></span>' +
    '<div class="info"><span class="linea"></span><span class="linea"></span></div></div>';
  cont.innerHTML = fila.repeat(4);
  cont.setAttribute('aria-busy', 'true');
  try {
    estado.sabores = await leer('sabores?select=*&order=disponible.desc,name.asc');
    cont.removeAttribute('aria-busy');
    pintarSabores();
  } catch {
    cont.removeAttribute('aria-busy');
    cont.innerHTML = '';
    const p = document.createElement('p');
    p.className = 'error';
    p.textContent = 'No se pudieron cargar los sabores. Revisa tu conexión.';
    const b = document.createElement('button');
    b.className = 'secundario';
    b.textContent = 'Reintentar';
    b.onclick = cargarSabores;
    cont.append(p, b);
  }
}

// Color del círculo de cada sabor: por palabra clave del nombre, o un pastel estable si no hay coincidencia.
// Los de chocolate, vainilla, fresa, naranja piña, guanábana y mango son los del folleto.
const COLORES_SABOR = [
  [/chocolate|cacao|brownie/, '#5a2e1a'],
  [/caf[eé]|capuchino|moka/, '#8a5a3b'],
  [/dulce de leche|caramelo|toffee|arequipe/, '#c98b3c'],
  [/fresa|frutilla/, '#ff5894'],
  [/frambuesa|frutos rojos|cereza/, '#c2185b'],
  [/mora|uva|arándano|arandano/, '#6a3d8f'],
  [/mango|melocot[oó]n|durazno/, '#febe07'],
  [/naranja|mandarina|papaya|fruta bomba/, '#ef7f13'],
  [/guayaba/, '#ef6f6c'],
  [/lim[oó]n|lima/, '#c6dd4c'],
  [/menta|pistacho|kiwi/, '#7cc8a0'],
  [/pi[ñn]a|banana|pl[aá]tano/, '#f2d14b'],
  [/guan[aá]bana|chirimoya/, '#65a219'],
  [/coco|nata|crema|leche|tres leches|stracciatella/, '#f3ece0'],
  [/vainilla|mantecado/, '#f6e6c4'],
  [/man[ií]|avellana|almendra|nuez|turr[oó]n/, '#b98552'],
  [/galleta|cookie|oreo/, '#5a4a42'],
  [/ron|pasas/, '#9c6b4e'],
];
function colorSabor(nombre) {
  const n = nombre.toLowerCase();
  for (const [re, color] of COLORES_SABOR) if (re.test(n)) return color;
  let h = 0;
  for (const c of n) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 65% 72%)`;
}

function pintarSabores() {
  const cont = $('#sabores');
  if (!estado.sabores.length) {
    cont.innerHTML = '<p class="nota">Hoy no hay sabores publicados.</p>';
    return;
  }
  cont.innerHTML = '';
  for (const s of estado.sabores) {
    const fila = document.createElement('div');
    fila.className = 'sabor' + (s.disponible ? '' : ' agotado');

    const bola = document.createElement('span');
    bola.className = 'bola';
    bola.style.setProperty('--color', colorSabor(s.name));
    bola.setAttribute('aria-hidden', 'true');
    fila.append(bola);

    const info = document.createElement('div');
    info.className = 'info';
    const nombre = document.createElement('span');
    nombre.className = 'nombre';
    nombre.textContent = s.name;
    const precio = document.createElement('span');
    precio.className = 'precio';
    precio.textContent = s.precio != null ? fmt(precioHelado(Number(s.precio))) : 'Precio a consultar';
    info.append(nombre, precio);
    fila.append(info);

    if (!s.disponible) {
      const etiqueta = document.createElement('span');
      etiqueta.className = 'etiqueta';
      etiqueta.textContent = 'Agotado';
      fila.append(etiqueta);
    } else {
      const stepper = document.createElement('div');
      stepper.className = 'stepper';
      const menos = document.createElement('button');
      menos.type = 'button';
      menos.textContent = '−';
      menos.setAttribute('aria-label', 'Quitar ' + s.name);
      const num = document.createElement('span');
      const mas = document.createElement('button');
      mas.type = 'button';
      mas.textContent = '+';
      mas.setAttribute('aria-label', 'Añadir ' + s.name);

      const refrescar = () => {
        const n = estado.cantidades.get(s.id) || 0;
        num.textContent = n;
        menos.disabled = n === 0;
        fila.classList.toggle('elegido', n > 0);
      };
      const cambiar = (d) => {
        const n = Math.max(0, (estado.cantidades.get(s.id) || 0) + d);
        n ? estado.cantidades.set(s.id, n) : estado.cantidades.delete(s.id);
        refrescar();
        num.classList.remove('pop');
        void num.offsetWidth; // reinicia la animación si se pulsa seguido
        num.classList.add('pop');
        actualizarResumen();
      };
      menos.onclick = () => cambiar(-1);
      mas.onclick = () => cambiar(1);
      refrescar();
      stepper.append(menos, num, mas);
      fila.append(stepper);
    }
    cont.append(fila);
  }
}

// Importes del pedido en la moneda activa.
function totales() {
  const lineas = estado.sabores
    .filter((s) => s.disponible && estado.cantidades.get(s.id))
    .map((s) => {
      const cantidad = estado.cantidades.get(s.id);
      const importe = s.precio != null ? precioHelado(Number(s.precio)) * cantidad : null;
      return { nombre: s.name, cantidad, importe };
    });
  const unidades = lineas.reduce((a, l) => a + l.cantidad, 0);
  const subtotal = lineas.reduce((a, l) => a + (l.importe ?? 0), 0);
  const sinPrecio = lineas.some((l) => l.importe == null);
  const envioCup = estado.entrega === 'domicilio' && estado.destino && !estado.calculando ? (estado.precio ?? 0) : 0;
  const envio = precioEnvio(envioCup); // null si no se puede convertir
  return { lineas, unidades, subtotal, sinPrecio, envioCup, envio, total: subtotal + (envio ?? 0) };
}

// "4,100 CUP" / "8.44 USD"; sin tasa y con envío: "7.00 USD + 700 CUP de mensajería"
function textoTotal(t) {
  if (t.envio === null && t.envioCup) return `${usd(t.subtotal)} + ${cup(t.envioCup)} de mensajería`;
  return fmt(t.total);
}

// ============================================================
//  Mapa, GPS y cálculo de mensajería
// ============================================================
let mapa, marcador, ruta;
let peticionActual = 0;

function iniciarMapa() {
  mapa = L.map('mapa').setView([C.ORIGEN.lat, C.ORIGEN.lng], 13);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© OpenStreetMap',
  }).addTo(mapa);
  L.circleMarker([C.ORIGEN.lat, C.ORIGEN.lng], { radius: 9, color: '#0034aa', fillOpacity: 0.8 })
    .addTo(mapa)
    .bindPopup('🍦 ' + C.NOMBRE_NEGOCIO);
  mapa.on('click', (e) => fijarDestino(e.latlng));

  // Ubicación del pedido anterior: se vuelve a marcar y se recalcula la mensajería.
  const guardado = leerLocal('cliente');
  if (!estado.destino && guardado && guardado.destino) {
    const ll = L.latLng(guardado.destino.lat, guardado.destino.lng);
    mapa.setView(ll, 15);
    fijarDestino(ll);
  }
}

function fijarDestino(ll) {
  estado.destino = { lat: ll.lat, lng: ll.lng };
  guardarCliente();
  if (!marcador) {
    marcador = L.marker(ll, { draggable: true }).addTo(mapa);
    marcador.on('dragend', () => fijarDestino(marcador.getLatLng()));
  } else {
    marcador.setLatLng(ll);
  }
  calcularMensajeria();
  mostrarLugar(estado.destino);
}

// Dirección aproximada del punto marcado (Nominatim, de OpenStreetMap).
// Solo se muestra como ayuda: el cliente sigue escribiendo su dirección exacta.
let lugarActual = 0;
async function mostrarLugar(punto) {
  const id = ++lugarActual;
  const el = $('#lugarMarcado');
  el.hidden = false;
  el.textContent = '📍 Buscando la dirección del punto…';
  try {
    const url = 'https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1' +
      `&accept-language=es&lat=${punto.lat}&lon=${punto.lng}`;
    const j = await (await fetch(url)).json();
    if (id !== lugarActual) return; // el cliente ya movió el marcador
    const texto = textoLugar(j.address || {});
    if (!texto) throw new Error('sin dirección');
    el.textContent = '📍 Marcaste: ' + texto;
  } catch {
    if (id === lugarActual) el.hidden = true;
  }
}

// "Calle 23 (La Rampa), Vedado, Plaza de la Revolución" a partir de la respuesta de Nominatim.
// Sin número de casa: en Cuba OpenStreetMap tiene pocos y a veces no son reales.
function textoLugar(a) {
  let calle = a.road || a.pedestrian || a.footway || '';
  if (/^(\d+|[A-Z])$/.test(calle)) calle = 'Calle ' + calle; // "74" → "Calle 74"
  const partes = [calle, a.suburb || a.neighbourhood || a.quarter, a.municipality || a.city_district || a.town]
    .filter(Boolean);
  return [...new Set(partes)].join(', ');
}

function haversineKm(a, b) {
  const R = 6371, rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Ruta en MOTO con Valhalla (servidor público de FOSSGIS): respeta las calles
// prohibidas a motos en OpenStreetMap (p. ej. 5ta Avenida) y evita los túneles.
async function rutaMoto(origen, destino) {
  const pedido = {
    locations: [{ lat: origen.lat, lon: origen.lng }, { lat: destino.lat, lon: destino.lng }],
    costing: 'motorcycle',
    // shortest: la ruta más CORTA, no la más rápida. Sin esto Valhalla manda por
    // la autopista (p. ej. a la Virgen del Camino daba 25 km en vez de 12 por la 51).
    costing_options: { motorcycle: { exclude_tunnels: true, shortest: true } },
    directions_type: 'none', // solo distancia y trazado, sin instrucciones
  };
  const url = 'https://valhalla1.openstreetmap.de/route?json=' + encodeURIComponent(JSON.stringify(pedido));
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10000);
  try {
    const j = await (await fetch(url, { signal: ctrl.signal })).json();
    if (!j.trip || j.trip.status !== 0) throw new Error(j.error || 'sin ruta');
    const tramo = j.trip.legs[0];
    return {
      km: j.trip.summary.length, // ya viene en km
      geometria: { type: 'LineString', coordinates: decodificarPolilinea(tramo.shape) },
    };
  } finally {
    clearTimeout(t);
  }
}

// Valhalla devuelve el trazado como "polyline" codificada con 6 decimales.
// Devuelve [[lng, lat], ...] (orden GeoJSON).
function decodificarPolilinea(texto) {
  const puntos = [];
  let i = 0, lat = 0, lng = 0;
  const siguiente = () => {
    let r = 0, s = 0, b;
    do { b = texto.charCodeAt(i++) - 63; r |= (b & 0x1f) << s; s += 5; } while (b >= 0x20);
    return r & 1 ? ~(r >> 1) : r >> 1;
  };
  while (i < texto.length) {
    lat += siguiente();
    lng += siguiente();
    puntos.push([lng / 1e6, lat / 1e6]);
  }
  return puntos;
}

// Km que se cobran: se mira la distancia con un decimal (la que ve el
// cliente) y sube al km siguiente desde KM_SUBE_DESDE décimas
// (con 6: 7,5 → 7 · 7,6 → 8). Mínimo 1 km.
// Distancia que ve el cliente, con un decimal y el mismo redondeo que el cobro
const kmVisible = (km) => (Math.round(km * 10) / 10).toFixed(1);

function kmCobrados(km) {
  const decimas = Math.round(km * 10);      // 7.6 → 76 (evita errores de coma flotante)
  const entero = Math.floor(decimas / 10);
  const sube = decimas % 10 >= C.KM_SUBE_DESDE ? 1 : 0;
  return Math.max(1, entero + sube);
}

// En CUP: km cobrados × precio por km, nunca menos que el mínimo, y
// redondeado siempre hacia arriba al múltiplo de REDONDEO_CUP (660 → 700).
function precioMensajeria(km) {
  if (km > C.MAX_KM) return null;
  const bruto = Math.max(estado.minimoEnvio, kmCobrados(km) * estado.precioKm);
  return Math.ceil(bruto / C.REDONDEO_CUP) * C.REDONDEO_CUP;
}

async function calcularMensajeria() {
  const id = ++peticionActual;
  const destino = estado.destino;
  estado.calculando = true;
  $('#mensajeria').textContent = 'Calculando mensajería…';
  actualizarResumen();

  let km, geometria = null, estimado = false;
  try {
    ({ km, geometria } = await rutaMoto(C.ORIGEN, destino));
  } catch {
    km = haversineKm(C.ORIGEN, destino) * C.FACTOR_CALLES;
    estimado = true;
  }
  if (id !== peticionActual) return; // llegó una ubicación más nueva

  Object.assign(estado, { km, estimado, precio: precioMensajeria(km), calculando: false });

  if (ruta) ruta.remove();
  ruta = geometria ? L.geoJSON(geometria, { style: { color: '#0034aa', weight: 4, opacity: 0.7 } }).addTo(mapa) : null;

  pintarMensajeria();
  actualizarResumen();
}

function pintarMensajeria() {
  const distancia = `${kmVisible(estado.km)} km${estado.estimado ? ' (aprox.)' : ''}`;
  $('#mensajeria').innerHTML = estado.precio === null
    ? `<span class="error">Distancia: ${distancia}. Fuera de zona de entrega, consúltanos.</span>`
    : `Distancia: <b>${distancia}</b> (se cobran ${kmCobrados(estado.km)} km) · Mensajería: <b>${textoEnvio(estado.precio)}</b>`;
}

$('#btnGps').onclick = () => {
  const btn = $('#btnGps');
  if (!navigator.geolocation) {
    alert('Tu navegador no permite usar la ubicación. Marca tu casa tocando el mapa.');
    return;
  }
  btn.disabled = true;
  btn.textContent = '📍 Buscando…';
  const restaurar = () => { btn.disabled = false; btn.textContent = '📍 Usar mi ubicación'; };
  navigator.geolocation.getCurrentPosition(
    (p) => {
      restaurar();
      const ll = L.latLng(p.coords.latitude, p.coords.longitude);
      mapa.setView(ll, 16);
      fijarDestino(ll);
    },
    () => {
      restaurar();
      alert('No se pudo obtener tu ubicación. Activa el GPS o marca tu casa tocando el mapa.');
    },
    { enableHighAccuracy: true, timeout: 15000 }
  );
};

// ============================================================
//  Entrega a domicilio / recoger
// ============================================================
document.querySelectorAll('input[name=entrega]').forEach((r) => {
  r.onchange = () => {
    estado.entrega = r.value;
    $('#bloqueDomicilio').hidden = r.value !== 'domicilio';
    $('#bloqueRecoger').hidden = r.value !== 'recoger';
    if (r.value === 'domicilio') mapa.invalidateSize();
    actualizarResumen();
  };
});

// ============================================================
//  Resumen y pedido por WhatsApp
// ============================================================
function actualizarResumen() {
  const t = totales();
  $('#errorPedido').hidden = true;
  const resumen = $('#resumen');
  const detalle = document.createElement('span');
  detalle.className = 'detalle';
  if (!t.unidades) {
    detalle.textContent = 'Elige al menos un helado';
    resumen.replaceChildren(detalle);
    return;
  }
  const partes = [`${t.unidades} helado${t.unidades > 1 ? 's' : ''}`];
  if (estado.entrega === 'domicilio' && estado.calculando) partes.push('calculando mensajería…');
  else if (estado.entrega === 'domicilio' && !estado.destino) partes.push('falta tu ubicación');
  detalle.textContent = partes.join(' · ');
  const total = document.createElement('span');
  total.className = 'total';
  total.textContent = `${textoTotal(t)}${t.sinPrecio ? ' + consultar' : ''}`;
  resumen.replaceChildren(total, detalle);
}

function validar() {
  if (!totales().unidades) return 'Elige al menos un helado.';
  if (!$('#nombre').value.trim()) return 'Escribe tu nombre.';
  if (estado.entrega === 'domicilio') {
    if (!estado.destino) return 'Marca tu ubicación en el mapa.';
    if (estado.calculando) return 'Espera a que se calcule la mensajería.';
    if (estado.precio === null) return 'Tu dirección está fuera de la zona de entrega. Escríbenos para coordinar.';
    if (!$('#direccion').value.trim()) return 'Escribe tu dirección para el mensajero.';
  }
  return null;
}

function armarMensaje() {
  const t = totales();
  const l = ['Hola, quiero hacer un pedido 🍦', '', `*Pago:* ${NOMBRE_PAGO[monedaActiva()]}`, '', '*Pedido:*'];
  for (const x of t.lineas) {
    l.push(`• ${x.cantidad} × ${x.nombre} — ${x.importe != null ? fmt(x.importe) : 'precio a consultar'}`);
  }
  l.push(`Subtotal helados: ${fmt(t.subtotal)}`);

  const nota = $('#nota').value.trim();
  if (nota) l.push('', '*Nota:* ' + nota);
  l.push('', '*Nombre:* ' + $('#nombre').value.trim());

  if (estado.entrega === 'domicilio') {
    const { lat, lng } = estado.destino;
    l.push(
      '*Entrega a domicilio*',
      '*Dirección:* ' + $('#direccion').value.trim(),
      `*Ubicación:* https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`,
      `*Mensajería:* ${textoEnvio(t.envioCup)} (${kmVisible(estado.km)} km${estado.estimado ? ' aprox.' : ''})`
    );
  } else {
    l.push('*Recojo en el local*');
  }

  l.push('', `*Total: ${textoTotal(t)}*${t.sinPrecio ? ' + sabores a consultar' : ''}`);
  if (estado.tasaUsd) l.push(`(tasa 1 USD = ${cup(estado.tasaUsd)})`);
  return l.join('\n');
}

// Un botón de pedido por cada número configurado (se ignoran los vacíos).
const numerosWhatsapp = C.WHATSAPP.filter((w) => w.numero);

function pedir(numero) {
  const error = validar();
  if (error) {
    $('#errorPedido').textContent = error;
    $('#errorPedido').hidden = false;
    return;
  }
  window.open(`https://wa.me/${numero}?text=${encodeURIComponent(armarMensaje())}`, '_blank');
}

(function pintarBotonesPedido() {
  const cont = $('#botonesPedir');
  const varios = numerosWhatsapp.length > 1;
  for (const w of numerosWhatsapp) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = varios ? w.nombre : 'Pedir por WhatsApp';
    if (varios) b.setAttribute('aria-label', 'Pedir por WhatsApp a ' + w.nombre);
    b.onclick = () => pedir(w.numero);
    cont.append(b);
  }
  $('.barra-pedido').classList.toggle('varios', varios);
})();

// Datos del local para quien recoge
$('#direccionLocal').textContent = C.DIRECCION_LOCAL || '';
$('#direccionLocal').hidden = !C.DIRECCION_LOCAL;
$('#mapaLocal').href = `https://www.google.com/maps?q=${C.ORIGEN.lat},${C.ORIGEN.lng}`;

// ============================================================
//  Pie: horario y contacto
// ============================================================
$('#contacto').href = `https://wa.me/${numerosWhatsapp[0].numero}`;
if (C.HORARIO) {
  $('#horario').textContent = `🕒 ${C.HORARIO}`;
  $('#horario').hidden = false;
}

// ============================================================
//  Datos del cliente recordados en su teléfono
// ============================================================
function guardarCliente() {
  const datos = {
    nombre: $('#nombre').value.trim(),
    direccion: $('#direccion').value.trim(),
    destino: estado.destino,
  };
  const hay = datos.nombre || datos.direccion || datos.destino;
  guardarLocal('cliente', hay ? datos : null);
  $('#datosGuardados').hidden = !hay;
}

(function restaurarCliente() {
  const g = leerLocal('cliente');
  if (!g) return;
  $('#nombre').value = g.nombre || '';
  $('#direccion').value = g.direccion || '';
  $('#datosGuardados').hidden = false;
})();

$('#nombre').addEventListener('input', guardarCliente);
$('#direccion').addEventListener('input', guardarCliente);

$('#olvidarDatos').onclick = () => {
  guardarLocal('cliente', null);
  $('#nombre').value = '';
  $('#direccion').value = '';
  $('#datosGuardados').hidden = true;
};

// ============================================================
iniciarMapa(); // después de restaurarCliente: si recoloca el marcador, guarda el nombre ya rellenado
cargarSabores();
cargarAjustes();
