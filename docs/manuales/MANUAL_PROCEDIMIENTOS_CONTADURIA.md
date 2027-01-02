# Manual de procedimientos de Contaduría

**Club Social y Deportivo Hualas Patagónico**

**Uso:** guía operativa para el perfil Contador
**Versión:** 1.0 · **Revisión:** diciembre de 2026

## 1. Para qué sirve esta guía

Este manual explica cómo usar las funciones que hoy están disponibles en **Contaduría**. Está pensado para registrar, revisar y conciliar los ingresos y egresos del club y de cada actividad, controlar cuotas sociales y documentar pagos a profesores.

La guía describe el comportamiento actual de la página. No reemplaza el Estatuto, las decisiones de Comisión Directiva ni los comprobantes originales. Cuando la página ayuda a registrar un paso institucional —por ejemplo, una intimación— no lo envía ni toma la decisión por el club.

## 2. Acceso al perfil Contador

1. Iniciá sesión con tu cuenta autorizada.
2. Si tu cuenta tiene más de un perfil, seleccioná **Contador** como perfil activo.
3. Abrí **Contaduría**. La ruta inicial es `/accounting`.
4. En el menú superior elegí la sección necesaria.

El perfil **Contador** y el perfil activo **Administrador** pueden acceder a las páginas contables. Si no aparece Contaduría, verificá el perfil activo y pedí a una persona administradora que revise tus permisos. Cambiar el perfil activo puede cambiar qué secciones están habilitadas.

## 3. Regla principal: mantener separadas las cajas

El sistema muestra una **caja del club** y una **caja por actividad**. Al registrar o revisar una operación, identificá a cuál pertenece antes de interpretarla.

| Caja                      | Qué incluye                                                                                                                                                                                                          | Qué no debe cargarse allí                                  |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| **Caja del club**         | Cuotas sociales individuales y movimientos manuales sin actividad asignada. Puede incluir otros ingresos y gastos generales del club.                                                                                | Gastos o cobros que corresponden a una actividad concreta. |
| **Caja de una actividad** | Cobros asociados a esa actividad, pagos mensuales o por salida, recibos tradicionales y movimientos manuales asociados a ella. Los pagos a profesores asociados a la actividad se muestran como egresos de esa caja. | Cuotas sociales y movimientos generales del club.          |

Al crear un movimiento manual, elegí la actividad si el movimiento corresponde a esa actividad. Dejá **Sin actividad** únicamente si corresponde a la caja general del club. Esto es especialmente importante cuando se registran honorarios, materiales o alquileres: asigná el egreso a la actividad que lo financia si ese es su destino real.

### No duplicar operaciones automáticas

- Las cuotas sociales cobradas mediante el sistema y los pagos asociados a órdenes aprobadas ya se incorporan a las vistas contables. **No los vuelvas a cargar como ingreso manual.**
- Los cobros informados por transferencia se incorporan al ingreso cuando se aprueban en la cola de revisión. No agregues otro movimiento manual por la misma transferencia.
- Los pagos de facturas de profesores se registran desde **Profesores**. No dupliques ese sueldo como egreso manual.
- Una transferencia pendiente de revisión todavía no es un cobro aprobado en los reportes.

## 4. Recorrido recomendado de trabajo

### Al iniciar la jornada

1. Entrá en **Resumen** y revisá los ingresos y egresos del mes, el balance y las transferencias pendientes.
2. Abrí **Transferencias informadas por socios** y resolvé las comprobaciones pendientes que tengan documentación suficiente.
3. Revisá **Cuota social** para el mes que corresponda; alterná entre **Pendientes** y **Pagaron** y buscá por persona o correo si hace falta.
4. Consultá **Actividades** para controlar inscripciones, pagos, fondos disponibles y egresos de cada caja.
5. Revisá **Movimientos** para detectar operaciones duplicadas, mal clasificadas o sin comprobante.
6. Registrá gastos o ingresos generales con **Nuevo movimiento**; asociá una actividad cuando corresponda.
7. Consultá **Profesores** para revisar facturas, registrar aprobaciones y confirmar transferencias ya realizadas.

### Al cerrar un período

1. Elegí el rango correcto en **Reportes** y comprobá si estás viendo todas las cajas o una actividad particular.
2. Conciliá los importes con comprobantes y fuentes externas disponibles para el club, como el resumen bancario o de Mercado Pago.
3. Resolvé diferencias de clasificación, fechas, comprobantes o asignación a cajas antes de guardar el cierre.
4. En **Resumen**, usá **Hacer fin de mes** para guardar la foto contable del período.
5. Confirmá los valores guardados y la fecha del último cierre. Si se vuelve a cerrar el mismo mes, el sistema actualiza la foto guardada.

## 5. Resumen

**Ruta:** `/accounting`

El tablero presenta tarjetas del período actual:

- **Ingresos del mes:** cobros aprobados, cuotas y otros ingresos registrados.
- **Egresos del mes:** movimientos manuales de egreso y pagos a profesores registrados como transferidos.
- **Balance neto:** ingresos menos egresos del período. Es un resultado del período, no necesariamente el dinero físico disponible ni el saldo bancario.
- **Cobros por transferencia aprobados:** transferencias aprobadas dentro del mes.
- **Cobros por Mercado Pago:** ingresos reconocidos por esa fuente dentro del mes.
- **Cuotas y otros ingresos:** cuotas sociales y otras fuentes adicionales.
- **Transferencias por revisar:** cantidad de comprobantes informados que siguen pendientes.

Las tarjetas llevan a un reporte con el período y el origen correspondiente. La tabla inferior reúne los movimientos recientes, permite buscar por nombre, apellido, actividad o correo y ofrece enlaces para revisar transferencias, abrir el detalle de un ingreso o editar un movimiento manual.

Al abrir **Ver** en un cobro aprobado por transferencia o Mercado Pago, se muestra el detalle del ingreso. Para transferencias manuales, desde el detalle también podés ampliar el comprobante y consultar el historial de revisión.

### Cierre de mes

El bloque **Fin de mes** del tablero guarda una foto del mes en curso: ingresos, egresos, balance, saldo positivo y datos de cobro por actividad. Sirve como foto de control. No reemplaza la caja del club ni la conciliación bancaria. Si corregís movimientos después de cerrar el mes en curso, elegí nuevamente **Hacer fin de mes** para actualizar la foto guardada. El tablero no ofrece un selector para cerrar períodos históricos.

Si el tablero advierte que faltan migraciones para honorarios o cierres mensuales, algunos totales pueden no estar disponibles. En ese caso, no tomes el resumen como completo: informá la incidencia a Administración para que revise la base de datos.

## 6. Cuota social y caja del club

**Rutas:** `/accounting/social-fee` y `/accounting/social-fee/cashbox`

### Control mensual por persona

1. En **Cuota social**, seleccioná el mes y el año que querés controlar.
2. Usá **Pendientes** para revisar quién adeuda ese período y cuánto. La columna **Mes adeudado** identifica el mes concreto.
3. Usá **Pagaron** para ver las personas cuyo pago está registrado, el monto, la fecha y la referencia de Mercado Pago cuando existe.
4. Buscá por nombre, apellido, actividad o correo. Las listas tienen paginación; revisá todas las páginas cuando estés conciliando el período.
5. Compará la persona que tiene la cuota con su responsable de pago. La obligación se detalla por persona aunque una persona adulta pague en una sola operación las cuotas de su grupo familiar.

La página reconcilia registros de cuota social anteriores con pagos aprobados de órdenes del sistema para evitar contar dos veces a una misma persona y período. Esta pantalla es de consulta y control: no tiene una acción para marcar un pago como recibido manualmente.

Si un pago conocido no aparece, comprobá el mes/año seleccionado, el filtro de búsqueda, la lista **Pagaron**, el historial de cobros y que el pago se haya aprobado. No lo dupliques con un movimiento manual. Si sigue faltando, reuní nombre de la persona, período, fecha, medio e identificador/comprobante y pedí revisión administrativa.

### Ajustar el monto configurado

El formulario **Ajuste de monto** cambia el monto mensual base que se usará para nuevos cobros. Se ingresa en pesos y se guarda en la página. Antes de confirmar, verificá el valor acordado por el club. El cambio no modifica automáticamente los cargos históricos ya emitidos.

### Revisar la caja del club

La tarjeta **Caja del club** abre el detalle acumulado hasta el mes/año seleccionado. Permite cambiar el corte temporal y muestra:

- cuotas sociales cobradas;
- otros ingresos del club;
- gastos generales del club;
- saldo acumulado calculado;
- libro de movimientos con fecha, concepto, detalle, ingreso, egreso y saldo acumulado.

El detalle incluye las cuotas sociales y los movimientos sin actividad asignada. Excluye los movimientos de cajas de actividades. El saldo se calcula con las operaciones registradas disponibles; **no hay un saldo inicial independiente cargado en esta vista**. Por eso, puede diferir del dinero real si faltan registros, comprobantes, operaciones anteriores o una apertura histórica.

## 7. Deuda familiar

**Ruta:** `/accounting/debt-by-family`

Esta sección consolida órdenes de cuota social por responsable/familia y mantiene el detalle de los cargos por socio.

1. Escribí el nombre, correo o nombre de familia en **Buscar persona o familia**. La búsqueda acepta tildes y errores comunes de tipeo.
2. Revisá la tabla de resumen: responsable, familia, deuda total, meses adeudados, cantidad de órdenes parciales y último pago.
3. En **Detalle de meses**, identificá a cada persona, el período, el monto, el estado de la orden y los pagos asociados.
4. En **Historial de pagos**, verificá fecha, importe, medio, referencia y estado de cada pago asociado a las órdenes familiares.
5. Usá la paginación de cada bloque por separado; el detalle de cargos y el historial tienen páginas independientes.

Los estados incluyen pagado, parcial, pendiente, borrador, cancelado o vencido. Una orden parcialmente pagada requiere revisar el saldo pendiente; no la consideres cancelada ni completamente pagada. La deuda total de la tabla se calcula a partir de órdenes que no están en estado pagado y de sus conceptos de cuota.

En órdenes parciales, verificá el pago y el estado en **Detalle de meses** e **Historial de pagos** antes de informar el saldo pendiente. La cifra consolidada suma el importe total de los cargos de órdenes que no están marcadas como pagadas por completo; no descuenta por sí sola los abonos parciales y no debe usarse sola como saldo neto exigible. Si aparece una orden cancelada o vencida en el consolidado, corroborá el cargo y su estado antes de comunicar una deuda.

Esta vista agrupa para el control del responsable. Para determinar por qué período debe una persona concreta y su estado individual, confirmalo también en **Cuota social**.

## 8. Mora e intimaciones de cuota social

**Ruta:** `/accounting/social-fee/intimations`

La lista identifica personas con tres períodos mensuales completos sin pago registrado entre los tres períodos evaluados más recientes, desde el alta de la persona. La lista es una señal para revisar, no una decisión automática de baja. Antes de intimar, verificá según el Estatuto si la categoría de esa persona debía abonar esas cuotas y confirmá que no exista un pago pendiente de conciliar.

### Registrar una intimación ya entregada

La página **no envía** la intimación. Solo deja constancia de que fue entregada. Una vez realizada la entrega conforme al procedimiento que determine el club:

1. Abrí el caso correcto y confirmá persona, períodos impagos, destinatario y domicilio.
2. Completá la fecha efectiva de entrega, el medio usado y la constancia o referencia comprobable.
3. Guardá el registro y verificá que muestre la fecha de entrega y el vencimiento del plazo.
4. Controlá la regularización durante los **30 días corridos** que se cuentan desde la entrega registrada.

### Registrar una decisión posterior de Comisión Directiva

Si venció el plazo y la persona no regularizó, la página ofrece **Registrar baja y comunicación**. Usala únicamente cuando exista una decisión de Comisión Directiva y la comunicación ya se haya realizado. Completá el domicilio real al que se comunicó, la referencia de acta/decisión, fecha de comunicación y constancia fehaciente. El sistema no toma la decisión ni envía la comunicación.

Consultá **Historial de intimaciones** para revisar períodos, responsable, evidencia, fecha límite, regularización, plazo vencido o baja comunicada. La falta de pago, el estado técnico “cuota activa/inactiva” y la condición estatutaria de asociado son cuestiones distintas; esta pantalla no debe usarse para inferir una baja por sí sola. El procedimiento se relaciona con el artículo 12 del Estatuto; consultá el texto vigente antes de actuar.

## 9. Transferencias informadas por socios

**Ruta:** `/accounting/manual-payments`

La transferencia la informa el socio; para Tesorería es un **cobro a verificar**. La aprobación confirma que el ingreso fue recibido y permite incorporarlo a los reportes.

1. Filtrá por estado: pendientes, aprobados, rechazados o cancelados. Podés buscar por nombre, apellido, actividad o correo y elegir 10, 20 o 50 elementos por página.
2. Seleccioná un registro de la lista para abrir el detalle.
3. Comprobá nombre/correo, monto, actividades y participantes, fecha informada, estado, orden y comprobante.
4. Abrí o ampliá el comprobante. Las imágenes se pueden ampliar dentro de la página; los PDF aparecen incrustados.
5. Compará importe, fecha y titular con la información disponible para el club. Si hay indicios de pago duplicado, monto distinto, comprobante ilegible o destinatario incorrecto, no apruebes hasta aclararlo.
6. Si la transferencia coincide con el pago recibido, elegí **Aprobar cobro**. El registro cambia a aprobado y aparece en los ingresos.
7. Si no corresponde, podés escribir el motivo y elegir **Rechazar transferencia**. Revisá el historial de auditoría para ver quién la subió, revisó y qué comentarios quedaron.

La lista actualiza el estado después de la acción; no hace falta recargar manualmente. Los comprobantes se abren desde esta revisión; el enlace **Ver** de un ingreso aprobado lleva al detalle de ese cobro.

## 10. Cobros de Mercado Pago

**Ruta:** `/accounting/payments`

La vista permite filtrar por fechas, actividad y búsqueda por persona/actividad/correo. Muestra fecha registrada, actividad, participante, monto, referencia de recibo y si hay recibo registrado; se navega con **Anterior** y **Siguiente**.

Esta pantalla lista recibos tradicionales de participantes que tienen una referencia de recibo en su inscripción y calcula el monto usando el precio guardado para la actividad. **No la uses como único total de todas las operaciones de Mercado Pago.** Para conciliación general, usá **Reportes**, que reúne las fuentes contables reconciliadas. Para revisar la caja de una actividad, usá **Actividades**.

## 11. Actividades y sus cajas

**Ruta:** `/accounting/movements/activities`

1. Buscá una actividad por nombre o descripción.
2. En la lista, verificá el número de inscriptos que aparece junto a cada actividad y elegí **Seleccionar**.
3. Confirmá el nombre, período, tipo y frecuencia de la actividad abierta.
4. Revisá las tarjetas: inscriptos, personas con pagos registrados, cantidad y tipo de pagos, caja disponible, recaudación y egresos.
5. Si la actividad tiene grupos, elegí **Todos los grupos** o uno específico y aplicá el filtro.
6. Alterná entre **Ingresos** y **Egresos** para revisar fechas, personas, conceptos, referencias, comprobantes, responsables de carga e importes.
7. Para cambiar de actividad, elegí **Elegir otra actividad**.

La caja de actividad reúne pagos mensuales y por salida de `ActivityParticipantPayment`, recibos tradicionales de `ActivityParticipant` y egresos asignados a esa actividad. Un recibo tradicional antiguo puede no guardar un monto propio: en ese caso la página utiliza el precio de la actividad. Tené esto presente al conciliar registros históricos. El número de inscriptos no equivale al número de personas que pagaron. Para decidir si alcanza para sueldos u otros gastos, compará fondos recibidos y egresos reales, no solo inscriptos o cobros esperados.

## 12. Movimientos

**Ruta:** `/accounting/movements`

La sección **Movimientos** contiene el historial de movimientos manuales, cobros por transferencia y cobros Mercado Pago. Permite filtrar origen, tipo (ingreso/egreso), fechas y buscar por persona, actividad, correo o descripción. También ofrece acceso a revisar transferencias.

### Cargar un movimiento manual

1. Elegí **Nuevo movimiento**.
2. Completá fecha, tipo, categoría, descripción y monto en pesos.
3. Asigná la actividad a la que pertenece. Dejá **Sin actividad** para ingresos o gastos generales del club.
4. Agregá el número de recibo si lo tenés y adjuntá una imagen del comprobante cuando corresponda.
5. Confirmá la moneda, el monto, la fecha y la caja seleccionada; luego elegí **Crear movimiento**.

Las categorías disponibles son Cuotas, Actividades, Servicios, Equipamiento, Subsidios, Salarios, Eventos y Otros. Elegí la más cercana y describí con precisión el motivo. El importe se ingresa en pesos y se guarda internamente en centavos.

### Editar o eliminar

- **Editar:** abrí la operación, corregí los datos y elegí **Guardar cambios**. Al corregir fecha, tipo, importe o actividad, el saldo/reportes de las cajas correspondientes cambia.
- **Eliminar:** usá **Eliminar** solo para un registro erróneo y luego confirmá. La página advierte que la acción no se puede deshacer. Antes de eliminar, conservá o consultá el comprobante y verificá que no sea una operación válida que deba corregirse mediante otra decisión administrativa.
- **Comprobante:** abrí el archivo desde el historial o la caja de actividad. Si falta, verificá si nunca se adjuntó o si está en otra sección, como el detalle de una transferencia o una factura de profesor.

No uses un movimiento manual para sustituir un pago estructurado que ya existe en cuotas, transferencias, Mercado Pago o profesores: eso puede duplicar el ingreso/egreso.

## 13. Profesores, facturas y transferencias

**Rutas:** `/accounting/professors` y `/accounting/professors/[id]`

### Buscar y revisar un perfil

La lista incluye profesores activos, sueldo mensual configurado, CBU o alias, último período de pago y estado. Buscá por nombre, apellido o correo; elegí **Ver** para abrir el detalle.

En el detalle podés revisar/guardar sueldo mensual, banco, CBU, alias, CUIT y observaciones. Verificá los datos con la documentación autorizada antes de usarlos para transferir. El historial muestra período, monto, estado, fecha, notas y quién registró el pago.

### Revisar una factura

1. Abrí el archivo con **Ver** y confirmá que sea legible, corresponda al profesor y se refiera a la actividad indicada.
2. Las facturas pendientes pueden abrirse para aprobación. Completá mes, año y monto; agregá notas si ayudan a identificar el concepto.
3. Elegí **Aprobar factura**. El sistema registra el pago en estado **Aprobada**; revisá que período y monto coincidan con el comprobante.
4. Cuando Tesorería haya realizado efectivamente la transferencia, buscá el registro correspondiente y elegí **Transferido**. No marques como transferido antes de que el pago haya salido.
5. Si se marcó por error, **Revertir** devuelve el estado de transferencia a pendiente. **Eliminar** borra el registro y no se puede deshacer; reservá esa acción para duplicados o errores confirmados.

Las facturas pueden ser PDF o imágenes de hasta 10 MB en el flujo de carga del profesor. Si aparece una advertencia de migraciones pendientes, la consulta o aprobación de facturas puede no estar disponible; informá a Administración, no intentes reemplazarla con un movimiento manual.

## 14. Reportes

**Ruta:** `/accounting/reports`

La vista consolida datos por período y caja. Al abrirla desde el menú, el rango inicial corresponde al mes actual. Configurá:

- **Desde / Hasta:** período de fechas a revisar, ambas inclusive.
- **Caja:** todas las cajas en el resumen general o una actividad concreta.
- **Tipo de movimiento:** ingresos y egresos, solo ingresos o solo egresos.
- **Origen:** movimientos manuales, cobros por transferencia, cobros Mercado Pago, pagos a profesores o cuotas y otros ingresos.

El reporte presenta ingresos, egresos, balance y subtotales de transferencias y Mercado Pago; gráfico por mes o año; resumen por categoría; resumen por caja; cobros de Mercado Pago del período; y detalle de fecha, caja, tipo, origen, categoría, descripción, referencia e importe.

Al seleccionar una actividad, los importes sin asignación y las cuotas sociales permanecen fuera de esa caja. Si necesitás revisar todas las fuentes del club, volvé a **Todas las cajas · General**.

### Exportar

1. Establecé primero las fechas, la caja y los filtros deseados.
2. En **Exportar**, seleccioná las fuentes que querés incluir: movimientos, transferencias, Mercado Pago, profesores y cuotas/otros ingresos. **Seleccionar todo** y **Limpiar** activan/desactivan todas.
3. Confirmá el número de registros seleccionados.
4. Elegí **CSV** para una planilla o **PDF** para un reporte legible.

Las casillas de exportación determinan qué orígenes entran en el archivo; conservá los filtros de período, caja, tipo y origen en pantalla antes de descargar. Al conciliar resultados, verificá que los totales y la lista de movimientos usen el mismo criterio.

## 15. Conceptos y estados para interpretar

| Término en Contaduría          | Cómo leerlo                                                                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| **Cobro / ingreso**            | Dinero que recibe el club. Una transferencia informada cuenta como cobro aprobado después de la revisión.                            |
| **Pago / egreso**              | Dinero que sale del club, por ejemplo un gasto o transferencia a un profesor.                                                        |
| **Balance neto**               | Ingresos del período menos egresos del período. No representa necesariamente saldo de caja o banco.                                  |
| **Caja del club**              | Cuotas sociales y movimientos sin actividad asignada; el saldo parte de lo registrado disponible y no de una apertura independiente. |
| **Caja de actividad**          | Ingresos y egresos vinculados a una actividad concreta.                                                                              |
| **Pendiente de transferencia** | Comprobante presentado, todavía sin aprobación contable. No lo sumes como cobro confirmado.                                          |
| **Factura aprobada**           | Factura revisada y asociada a un pago pendiente de transferencia. No significa que el dinero ya se transfirió.                       |
| **Factura transferida**        | El sistema registra que el pago al profesor fue transferido. Debe coincidir con la operación bancaria real.                          |
| **Cuota pendiente**            | No hay un pago registrado para esa persona y período. Antes de reclamar, verificá los cobros y la categoría estatutaria.             |

## 16. Conciliación y resolución de diferencias

Cuando un saldo o pago no coincide, seguí esta secuencia:

1. **Asegurá el alcance:** mes/año, fechas inclusivas, caja seleccionada y filtro de origen.
2. **Buscá en la sección de origen:** cuota social, transferencia, Mercado Pago, actividad, movimiento o profesor.
3. **Confirmá el estado:** pendiente no es aprobado; una factura aprobada no es transferida; una orden parcial no es pagada.
4. **Comprobá identidad y período:** para cuota social, persona individual y mes adeudado; para actividad, participante y actividad; para profesores, profesor y período de factura.
5. **Compará evidencia externa:** comprobante, extracto o referencia de pago autorizado.
6. **Revisá duplicados y asignación:** una misma operación no debe aparecer también como ingreso o egreso manual. Verificá que cada gasto esté en la caja correcta.
7. **Corregí en la sección que originó el registro** cuando exista una opción segura; no agregues un asiento compensatorio sin dejar claro el motivo.
8. **Documentá la incidencia** con persona/proveedor, fecha, monto, período, ID o referencia y captura/comprobante; solicitá revisión administrativa si requiere corregir datos o migraciones.
9. **Volvé a consultar el reporte** y, si corresponde, actualizá el cierre del mes después de resolver la diferencia.

## 17. Límites actuales que debe conocer Tesorería

- El saldo de la caja del club se calcula con los registros disponibles y no tiene apertura inicial independiente. No debe presentarse como saldo bancario certificado sin conciliación externa.
- Si se recibió una cuota social por efectivo u otro medio pero no existe un registro individual para la persona y el período, esta pantalla no permite marcarla manualmente como pagada. No cargues solo un ingreso general para hacer desaparecer la deuda: pedí que se registre o corrija el pago asociado a la persona y al mes.
- En recibos tradicionales de actividades que no guardan monto propio, el sistema toma el precio de la actividad. Revisá el respaldo histórico ante diferencias.
- La pantalla **Cobros de Mercado Pago** muestra recibos tradicionales cargados en la inscripción; para totales agregados usá **Reportes**.
- **Caja por actividad** muestra inscriptos y pagos registrados como datos distintos. Una inscripción no prueba que se haya cobrado.
- El registro de intimación es documental: no manda avisos, no resuelve la condición de asociado y no determina por sí solo una baja. La actuación institucional debe seguir el Estatuto.
- El cierre mensual guarda una foto que puede actualizarse al cerrar nuevamente el período; no reemplaza comprobantes ni impide por sí solo correcciones posteriores.
- Si hay errores, avisos de migración, comprobantes inaccesibles o movimientos que no se actualizan, registrá el caso y pedí revisión técnica/administrativa antes de duplicar operaciones.

## 18. Lista breve antes de dar por conciliado un mes

- [ ] El período y las fechas son los correctos.
- [ ] Todas las transferencias informadas fueron revisadas y los pendientes están identificados.
- [ ] Los pagos de cuotas se revisaron por persona y período, no solo por familia.
- [ ] Los cobros y egresos de actividades están asignados a la caja correspondiente.
- [ ] Los sueldos aparecen en la caja de actividad que corresponde y tienen su factura/documentación.
- [ ] Los gastos generales tienen comprobante y no están asignados por error a una actividad.
- [ ] No se duplicaron cobros automáticos con movimientos manuales.
- [ ] Los reportes se compararon con extractos/comprobantes externos disponibles.
- [ ] Las diferencias tienen un caso documentado y responsable de seguimiento.
- [ ] Se guardó o actualizó el cierre de mes después de las correcciones.

## Referencias de la aplicación

Esta guía refleja las rutas y funciones disponibles al momento de la revisión: resumen, cuota social y caja del club, mora e intimaciones, deuda familiar, transferencias informadas, movimientos, actividades, pagos de Mercado Pago, profesores y reportes. Las funciones se encuentran bajo `/accounting/*` y requieren el perfil activo Contador o Administrador. Para cambios de interfaz o de reglas de cálculo, actualizar este manual junto con el mapa de rutas del proyecto.
