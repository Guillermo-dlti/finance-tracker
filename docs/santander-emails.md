# Formatos de correo de Santander

Ejemplos de los correos de notificación de Santander México, transcritos de correos reales. **Todos los datos son inventados** (comercios, montos, fechas, terminaciones, nombres, referencias). La redacción, el orden de los campos y los formatos sí son los reales.

Remitente observado: `notificaciones@notificaciones.santander.com.mx`. Los correos llegan en HTML; el texto plano puede tener saltos de línea y espacios distintos a lo que se ve aquí, así que el lector debe ser tolerante a espacios y saltos de línea. Algunos correos traen **solo HTML**, sin parte de texto: entonces `getPlainBody()` devuelve el HTML completo y la función lo convierte a texto (`supabase/functions/import-email/htmlToText.ts`) antes del lector. Los ejemplos de abajo son el texto ya convertido.

## 1. Compra con tarjeta de crédito

```
Estimado Cliente:

Te informamos que se ha realizado una compra en el comercio CAFETERIA EJEMPLO SA con tu tarjeta de TDC terminación **1111, por un monto de $1,234.50 MXN.

El 03/01/2027 a las 14:05:09 hrs.

Puedes consultar tus movimientos o levantar una aclaración desde App Santander.
Disponible en: AppStore ó Google Play

Atentamente:
Santander México
```

- Tipo: gasto en la cuenta con terminación 1111.
- Fecha `dd/mm/aaaa`, hora con segundos.

## 2. Compra con tarjeta de débito

```
PAGO/COMPRA CON TARJETA SANTANDER

Estimado Cliente, te informamos que se ha realizado una compra en el comercio TIENDA DE PRUEBA MX con tu tarjeta de débito terminación **2222, por un monto de $85.00 MXN.

DETALLE DE LA OPERACIÓN
Fecha: 04/01/2027
Hora: 09:15:42 hrs.

Atentamente:
Santander México.
```

- Tipo: gasto en la cuenta con terminación 2222 (la tarjeta física de débito).
- La fecha viene en el bloque de detalle, no en el párrafo.

## 3. Abono recibido por SPEI

```
ABONO VÍA SPEI

estimado cliente, recibiste vía SPEI un abono por $500.00 MXN a tu cuenta terminación 3333.

DETALLE DE LA OPERACIÓN
Fecha: 02/01/2027
Hora: 10:20 hrs
Banco emisor: BANCO EJEMPLO
Cuenta origen: 4444
Clave de rastreo: 000000000000000000
Concepto de pago: Pago de prueba

El depósito ya se encuentra disponible en tu cuenta.
```

- Tipo: ingreso en la cuenta con terminación 3333 (número de cuenta de débito, distinto de la terminación de la tarjeta).
- Descripción sugerida: banco emisor + concepto de pago.

### Variante solo HTML

Asunto: `Has recibido un depósito a tu cuenta`

Llega sin parte de texto plano. Convertido a texto dice lo mismo que el ejemplo de arriba, así que lo lee el mismo formato. En el HTML cada campo del detalle es una fila de tabla con la etiqueta en una celda y el valor en otra, y hay un preheader oculto con `&zwnj;&nbsp;`. Extracto (fixture completo: `parsers/fixtures/santander/spei-in.html`):

```html
<strong>estimado</strong> <strong>cliente</strong>, recibiste v&iacute;a SPEI un abono por <strong>$2,750.00 MXN</strong> a tu cuenta terminaci&#243;n <strong>3333</strong>.
...
<tr>
  <td width="50%" align="left"><p style="font-weight:700;">Fecha:</p></td>
  <td width="50%" align="right"><p>06/01/2027</p></td>
</tr>
...
<td ...><p>Concepto de pago:</p></td>
<td ...><p>Pago de prueba HTML</p></td>
...
El dep&oacute;sito ya se encuentra disponible en tu cuenta.<br><br>
```

Texto convertido (resumido):

```
ABONO VÍA SPEI

estimado cliente, recibiste vía SPEI un abono por $2,750.00 MXN a tu cuenta terminación 3333.

Detalle de la operación

Fecha:

06/01/2027

Hora:

09:30 hrs

Banco emisor:

BANCO EJEMPLO

Cuenta origen:

4444

Clave de rastreo:

000000000000000000

Concepto de pago:

Pago de prueba HTML

El depósito ya se encuentra disponible en tu cuenta.
```

## 4. Transferencia enviada

```
CONFIRMACIÓN DE TRANSFERENCIA

Estimado cliente, realizaste una transferencia de tu cuenta terminación 3333 a la cuenta terminación 5555 en BANCO EJEMPLO.

Detalles de la operación
Importe: $150.00 MXP
Fecha: 05/01/2027
Hora: 18:30 hrs
Referencia: 1234567

¿No reconoces esta operación?
Comunícate de inmediato a SuperLínea
```

- Si la terminación destino pertenece a una cuenta propia: transferencia entre cuentas. Si no: gasto en la cuenta origen.
- Ojo: la moneda aparece como `MXP`.

## 5. Pago de tarjeta de crédito propia

Asunto: `Pago de tarjeta de crédito propias.`

```
Apreciable NOMBRE DE PRUEBA

Le informamos que recibimos su solicitud para pagar su tarjeta de crédito con terminación 1111, el 05 de Enero del 2027 a las 11:12, con la referencia 7654321.

Si no reconoce la operación comuníquese al 51694300 ó 0155 51694300.

Atentamente:

Banco Santander México S.A.
```

- **No trae monto.**
- Tipo: transferencia de la cuenta de débito a la tarjeta 1111. El monto se sugiere con el saldo del periodo cerrado de la tarjeta y se confirma en "Por revisar".
- Fecha en palabras: `05 de Enero del 2027`.

## Pendiente

- Retiro en cajero: sin ejemplo todavía.
- Saber si el pago de la tarjeta genera también un correo de cargo en débito con el monto (revisar el 5 de enero).
