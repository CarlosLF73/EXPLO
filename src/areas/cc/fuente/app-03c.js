function pintarTablaUsuarios(usuarios) {
const wrap = $('#tabla-usuarios');
if (usuarios.length === 0) {
wrap.innerHTML = '<div class="vacio">Todavía no ha entrado nadie más.</div>';
return;
}
wrap.innerHTML = `<div class="tabla-wrap"><table class="tabla-simple">
<thead><tr>
<th>Nombre</th><th>Email</th><th>Rol</th>
${PRODUCCIONES.map(p => `<th>${escapeHtml(p.nombre)}</th>`).join('')}
<th>Activo</th><th></th>
</tr></thead>
<tbody>${usuarios.map(u => `
<tr data-id="${u.id}">
<td>${escapeHtml(u.nombre)}</td>
<td>${escapeHtml(u.email)}</td>
<td><select class="u-rol">
<option value="usuario" ${u.rol === 'usuario' ? 'selected' : ''}>Usuario</option>
<option value="admin" ${u.rol === 'admin' ? 'selected' : ''}>Administrador</option>
</select></td>
${PRODUCCIONES.map(p => `<td class="col-check"><input type="checkbox" class="u-prod" data-prod="${p.id}" ${(u.producciones || []).includes(p.id) ? 'checked' : ''}></td>`).join('')}
<td class="col-check"><input type="checkbox" class="u-activo" ${u.activo !== false ? 'checked' : ''}></td>
<td><button class="btn btn-primario btn-pequeno btn-guardar-usuario">Guardar</button></td>
</tr>
`).join('')}</tbody>
</table></div>`;

$all('tbody tr', wrap).forEach(fila => {
const id = fila.dataset.id;
const btn = fila.querySelector('.btn-guardar-usuario');
btn.addEventListener('click', async () => {
const rol = fila.querySelector('.u-rol').value;
const producciones = $all('.u-prod', fila).filter(c => c.checked).map(c => c.dataset.prod);
const activo = fila.querySelector('.u-activo').checked;
try {
await db.collection('usuarios').doc(id).update({ rol, producciones, activo });
mostrarToast('Usuario actualizado.');
if (id === currentUser.uid) {
currentUser.rol = rol;
currentUser.producciones = producciones;
if (!producciones.includes(produccionActiva)) produccionActiva = producciones[0] || null;
renderTopbar();
}
} catch (e) {
console.error(e);
mostrarToast('No se pudo guardar (solo un administrador puede cambiar esto).', true);
}
});
});
}

// ============================================================
// Viajes — lista, filtros y resumen
// ============================================================

function filtrarViajes(lista) {
return lista.filter(v => {
if (filtrosViajes.texto) {
const t = filtrosViajes.texto.toLowerCase();
const campos = [v.cobertura, v.programa, v.seccion, v.lugar].map(x => (x || '').toLowerCase());
if (!campos.some(c => c.includes(t))) return false;
}
if (filtrosViajes.operador && !(v.operadores || []).includes(filtrosViajes.operador)) return false;
if (filtrosViajes.desde && v.fechaFin && v.fechaFin < filtrosViajes.desde) return false;
if (filtrosViajes.hasta && v.fechaInicio && v.fechaInicio > filtrosViajes.hasta) return false;
return true;
});
}
