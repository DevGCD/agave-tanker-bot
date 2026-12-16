// Un item por silo que cambio. En el arranque (historico) no hay ninguno: no se tocan los silos.
return $('Calcular consumos').all()[0].json.silos.map(s => ({ json: s }));
