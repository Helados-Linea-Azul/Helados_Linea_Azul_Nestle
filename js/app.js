// Página pública: sabores, mensajería y pedido por WhatsApp.
const C = window.CONFIG;
const $ = (s) => document.querySelector(s);

const estado = {
  sabores: [],
  elegidos: new Set(),
  entrega: 'domicilio',
  destino: null,   // { lat, lng }
  km: null,
  estimado: false, // true si la distancia es aproximada (sin OSRM)
  precio: null,    // null = fuera de zona
  calculando: false,
  precioKm: C.PRECIO_KM_RESPALDO,
};

const formatoPrecio = (n) => `${n.toLocaleString('es')} ${C.MONEDA}`;

// ============================================================
//  Sabores (lectura pública desde Supabase)
// ============================================================
async function cargarSabores() {
  const cont = $('#sabores');
  cont.innerHTML = '<p class="nota">Cargando sabores…</p>';
  try {
    const url = `${C.SUPABASE_URL}/rest/v1/sabores?select=id,name,disponible&order=disponible.desc,name.asc`;
    const r = await fetch(url, { headers: { apikey: C.SUPABASE_KEY } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    estado.sabores = await r.json();
    pintarSabores();
  } catch (e) {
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

function pintarSabores() {
  const cont = $('#sabores');
  cont.innerHTML = '';
  if (!estado.sabores.length) {
    cont.innerHTML = '<p class="nota">Hoy no hay sabores publicados.</p>';
    return;
  }
  for (const s of estado.sabores) {
    const label = document.createElement('label');
    label.className = 'sabor' + (s.disponible ? '' : ' agotado');

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.disabled = !s.disponible;
    input.checked = estado.elegidos.has(s.id);
    input.onchange = () => {
      input.checked ? estado.elegidos.add(s.id) : estado.elegidos.delete(s.id);
      actualizarResumen();
    };

    const nombre = document.createElement('span');
    nombre.className = 'nombre';
    nombre.textContent = s.name;

    const etiqueta = document.createElement('span');
    etiqueta.className = 'etiqueta';
    etiqueta.textContent = s.disponible ? 'Hay' : 'Agotado';

    label.append(input, nombre, etiqueta);
    cont.append(label);
  }
}

// ============================================================
//  Precio por km (editable desde el panel de admin)
// ============================================================
async function cargarAjustes() {
  try {
    const r = await fetch(`${C.SUPABASE_URL}/rest/v1/ajustes?select=precio_km&id=eq.1`, {
      headers: { apikey: C.SUPABASE_KEY },
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const [fila] = await r.json();
    if (fila) estado.precioKm = Number(fila.precio_km);
  } catch {
    // Se queda con PRECIO_KM_RESPALDO
  }
  $('#tarifa').textContent = `Mensajería: ${formatoPrecio(estado.precioKm)} por km.`;
  if (estado.destino) calcularMensajeria(); // por si marcaron antes de cargar el precio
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
  L.circleMarker([C.ORIGEN.lat, C.ORIGEN.lng], { radius: 9, color: '#1565c0', fillOpacity: 0.8 })
    .addTo(mapa)
    .bindPopup('🍦 ' + C.NOMBRE_NEGOCIO);
  mapa.on('click', (e) => fijarDestino(e.latlng));
}

function fijarDestino(ll) {
  estado.destino = { lat: ll.lat, lng: ll.lng };
  if (!marcador) {
    marcador = L.marker(ll, { draggable: true }).addTo(mapa);
    marcador.on('dragend', () => fijarDestino(marcador.getLatLng()));
  } else {
    marcador.setLatLng(ll);
  }
  calcularMensajeria();
}

function haversineKm(a, b) {
  const R = 6371, rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

async function rutaOsrm(origen, destino) {
  const url = `https://router.project-osrm.org/route/v1/driving/` +
    `${origen.lng},${origen.lat};${destino.lng},${destino.lat}?overview=simplified&geometries=geojson`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    const j = await (await fetch(url, { signal: ctrl.signal })).json();
    if (j.code !== 'Ok' || !j.routes.length) throw new Error(j.code);
    return { km: j.routes[0].distance / 1000, geometria: j.routes[0].geometry };
  } finally {
    clearTimeout(t);
  }
}

function precioMensajeria(km) {
  if (km > C.MAX_KM) return null;
  return Math.max(1, Math.ceil(km)) * estado.precioKm;
}

async function calcularMensajeria() {
  const id = ++peticionActual;
  const destino = estado.destino;
  estado.calculando = true;
  $('#mensajeria').textContent = 'Calculando mensajería…';
  actualizarResumen();

  let km, geometria = null, estimado = false;
  try {
    ({ km, geometria } = await rutaOsrm(C.ORIGEN, destino));
  } catch {
    km = haversineKm(C.ORIGEN, destino) * C.FACTOR_CALLES;
    estimado = true;
  }
  if (id !== peticionActual) return; // llegó una ubicación más nueva

  Object.assign(estado, { km, estimado, precio: precioMensajeria(km), calculando: false });

  if (ruta) ruta.remove();
  ruta = geometria ? L.geoJSON(geometria, { style: { color: '#1565c0', weight: 4, opacity: 0.7 } }).addTo(mapa) : null;

  const distancia = `${km.toFixed(1)} km${estimado ? ' (aprox.)' : ''}`;
  $('#mensajeria').innerHTML = estado.precio === null
    ? `<span class="error">Distancia: ${distancia}. Fuera de zona de entrega, consúltanos.</span>`
    : `Distancia: <b>${distancia}</b> · Mensajería: <b>${formatoPrecio(estado.precio)}</b>`;
  actualizarResumen();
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
    if (r.value === 'domicilio') mapa.invalidateSize();
    actualizarResumen();
  };
});

// ============================================================
//  Resumen y pedido por WhatsApp
// ============================================================
function saboresElegidos() {
  return estado.sabores.filter((s) => estado.elegidos.has(s.id));
}

function actualizarResumen() {
  const n = saboresElegidos().length;
  const partes = [n ? `${n} sabor${n > 1 ? 'es' : ''}` : 'Elige al menos un sabor'];
  if (estado.entrega === 'domicilio') {
    if (estado.calculando) partes.push('calculando mensajería…');
    else if (estado.destino && estado.precio !== null) partes.push(`mensajería ${formatoPrecio(estado.precio)}`);
  } else {
    partes.push('recoges en el local');
  }
  $('#resumen').textContent = partes.join(' · ');
  $('#errorPedido').hidden = true;
}

function validar() {
  if (!saboresElegidos().length) return 'Elige al menos un sabor.';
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
  const l = ['Hola, quiero hacer un pedido 🍦', '', '*Sabores:*'];
  for (const s of saboresElegidos()) l.push('• ' + s.name);
  const nota = $('#nota').value.trim();
  if (nota) l.push('', '*Nota:* ' + nota);
  l.push('', '*Nombre:* ' + $('#nombre').value.trim());
  if (estado.entrega === 'domicilio') {
    const { lat, lng } = estado.destino;
    l.push(
      '*Entrega a domicilio*',
      '*Dirección:* ' + $('#direccion').value.trim(),
      `*Ubicación:* https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`,
      `*Distancia:* ${estado.km.toFixed(1)} km${estado.estimado ? ' (aprox.)' : ''}`,
      `*Mensajería:* ${formatoPrecio(estado.precio)}`
    );
  } else {
    l.push('*Recojo en el local*');
  }
  return l.join('\n');
}

$('#btnPedir').onclick = () => {
  const error = validar();
  if (error) {
    $('#errorPedido').textContent = error;
    $('#errorPedido').hidden = false;
    return;
  }
  window.open(`https://wa.me/${C.WHATSAPP}?text=${encodeURIComponent(armarMensaje())}`, '_blank');
};

// ============================================================
iniciarMapa();
cargarSabores();
cargarAjustes();
