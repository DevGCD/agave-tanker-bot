// Un item por fila nueva de la bitacora. Vacio = la rama termina aqui (no hay nada que guardar).
return $('Calcular consumos').all()[0].json.consumos.map(c => ({ json: c }));
