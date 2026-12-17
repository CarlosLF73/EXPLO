// Permite reordenar manualmente la cola arrastrando las filas por su
// "agarre" (⠿), con Pointer Events para que funcione igual con ratón que
// con el dedo en móvil/tablet. Al soltar, repinta ya con el orden final
// (puestos, badge "es-primero", botón "Ofrecer viaje") y guarda el nuevo
// orden; si el guardado falla, se deshace recargando la vista.
function activarArrastreRotacion(wrap, orden, historial, operadoresPorNombre) {
$all('.rotacion-agarre', wrap).forEach(agarre => {
agarre.addEventListener('pointerdown', (e) => {
if (e.pointerType === 'mouse' && e.button !== 0) return;
e.preventDefault();

const filaArrastrada = agarre.closest('.rotacion-fila');
filaArrastrada.classList.add('arrastrando');
document.body.classList.add('arrastrando-rotacion');

const moverSegunPuntero = (ev) => {
const filas = $all('.rotacion-fila', wrap).filter(f => f !== filaArrastrada);
let destino = null;
for (const f of filas) {
const r = f.getBoundingClientRect();
if (ev.clientY < r.top + r.height / 2) { destino = f; break; }
}
if (destino) wrap.insertBefore(filaArrastrada, destino);
else wrap.appendChild(filaArrastrada);
};

const soltar = async () => {
document.removeEventListener('pointermove', moverSegunPuntero);
document.removeEventListener('pointerup', soltar);
document.removeEventListener('pointercancel', soltar);
document.body.classList.remove('arrastrando-rotacion');

const nuevoOrden = $all('.rotacion-fila', wrap).map(f => f.dataset.nombre);
pintarRotacionLista(nuevoOrden, historial, operadoresPorNombre);
if (JSON.stringify(nuevoOrden) === JSON.stringify(orden)) return;
try {
await guardarOrdenRotacion(produccionActiva, nuevoOrden);
mostrarToast('Orden actualizado.');
} catch (err) {
console.error(err);
mostrarToast('No se pudo guardar el nuevo orden.', true);
renderVistaRotacion();
}
};

document.addEventListener('pointermove', moverSegunPuntero);
document.addEventListener('pointerup', soltar);
document.addEventListener('pointercancel', soltar);
});
});
}

// Guarda directamente un nuevo orden para la cola de rotación (reordenación
// manual arrastrando filas), sin pasar por la lógica de aceptar/rechazar.
async function guardarOrdenRotacion(produccionId, orden) {
await db.collection('rotacion').doc(produccionId).set(
{ orden, actualizadoEn: firebase.firestore.FieldValue.serverTimestamp() },
{ merge: true }
);
}
