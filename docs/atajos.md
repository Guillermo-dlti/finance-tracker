# Atajos de iPhone: pagos con Wallet

Cómo armar la automatización que manda a Stack cada pago con Apple Pay. Es una segunda vía, junto a los correos de Santander: si el mismo pago llega por las dos, queda un solo movimiento (regla en `docs/proyecto.md`, "Flujo desde Atajos de iPhone").

Necesitas iOS 17 o posterior (la automatización "Transacción" de Atajos).

## 1. Crear el token en Stack

1. En Stack: **Más → Atajos de iPhone → Crear token**.
2. Ponle un nombre (por ejemplo "iPhone") y toca **Crear token**.
3. Toca **Copiar token**. Se muestra una sola vez: si lo pierdes, revócalo y crea otro.

En la misma pantalla, **Copiar dirección** copia la URL de la función. Es:

```
https://<ref-del-proyecto>.supabase.co/functions/v1/ingest-event
```

(El ref está en Supabase → Project Settings → General; la app ya la muestra completa.)

## 2. Crear la automatización

En la app **Atajos**:

1. Pestaña **Automatización → +** (Nueva automatización).
2. Elige **Transacción** (la de Wallet).
3. **Tarjetas:** elige las tarjetas cuyos pagos quieres mandar (o todas).
4. Deja las categorías y comercios como vienen (todos).
5. Marca **Ejecutar inmediatamente**. Si quieres que no te avise cada vez, apaga **Notificar al ejecutar**.
6. **Siguiente → Nuevo atajo en blanco**.

## 3. La acción "Obtener contenido de URL"

Agrega la acción **Obtener contenido de URL** y configúrala así (toca **Mostrar más**):

| Campo | Valor |
| --- | --- |
| URL | La dirección del paso 1 |
| Método | `POST` |
| Encabezados | Clave `Authorization`, texto `Bearer ` seguido del token (con un espacio después de `Bearer`) |
| Cuerpo de la solicitud | `JSON` |

Campos del JSON (todos de tipo **Texto**):

| Clave | Valor |
| --- | --- |
| `source` | escribe `wallet` |
| `amount` | variable **Entrada del atajo** → toca y elige **Importe** |
| `merchant` | variable **Entrada del atajo** → **Comercio** |
| `card` | variable **Entrada del atajo** → **Tarjeta o pase** |
| `occurred_at` | variable **Fecha actual** → toca y elige formato **ISO 8601** con **Incluir hora** |

Lo que se manda queda así (datos inventados):

```http
POST /functions/v1/ingest-event
Authorization: Bearer stk_<64 caracteres>
Content-Type: application/json

{
  "source": "wallet",
  "occurred_at": "2027-01-10T11:30:00-06:00",
  "amount": "$89.90",
  "merchant": "CAFETERIA EJEMPLO",
  "card": "Tarjeta de Prueba"
}
```

- `amount` puede ir como lo formatea el iPhone: `$89.90`, `MX$1,234.56`, `1.234,56`, o como número.
- `occurred_at` es opcional: sin él se usa la hora en que llega. La fecha del movimiento es la de Ciudad de México.
- `merchant` y `card` son opcionales. Sin `merchant`, el movimiento dice "Pago con Wallet".

Opcional: agrega después **Mostrar notificación** con el **Contenido de la URL** para ver la respuesta mientras lo pruebas, y quítala cuando funcione.

## 4. Tarjeta → cuenta

La primera vez que pagues con una tarjeta, el movimiento llega a **Por revisar sin cuenta**: elígela ahí. Al confirmar, Stack guarda "esa tarjeta → esa cuenta" para que las siguientes lleguen con cuenta; debajo de "Cuenta" lo avisa ("Se recordará esta tarjeta para…") y puedes tocar **No recordar**. Si la tarjeta ya tenía otra cuenta, se queda como está salvo que toques **Cambiar a…**.

También puedes ponerla o corregirla a mano:

1. **Más → Atajos de iPhone → Tarjetas en Wallet.** Las tarjetas que ya llegaron sin cuenta aparecen con "Llegó sin cuenta".
2. Toca la tarjeta, elige la cuenta y **Guardar**.

El nombre se compara sin importar mayúsculas, acentos, espacios de más ni símbolos como ®. Una terminación al final ("•••• 1111") se ignora cuando solo uno de los dos nombres la trae; dos terminaciones distintas son dos tarjetas. También puedes agregarla antes con **Agregar tarjeta**, escribiendo el nombre como aparece en Wallet.

## 5. Probar

1. Paga algo con Apple Pay.
2. Si tienes las notificaciones activadas (Más → Notificaciones), llega el aviso "Nueva compra".
3. En Stack, **Por revisar** muestra el gasto con "Wallet" debajo de la fecha.
4. Cuando llegue el correo de Santander del mismo pago, no se crea otro: la tarjeta dirá "Wallet · Correo".

Para probar sin pagar, desde la Mac (con un token de prueba que luego revoques):

```bash
curl -sS -X POST "https://<ref>.supabase.co/functions/v1/ingest-event" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"source":"wallet","amount":"$1.00","merchant":"PRUEBA","card":"Tarjeta de Prueba"}'
```

Después descarta el movimiento en Por revisar.

## Respuestas

| Código | Respuesta | Qué significa |
| --- | --- | --- |
| 200 | `{"status":"created","transactionId":…}` | Nuevo movimiento en Por revisar |
| 200 | `{"status":"duplicate","transactionId":…}` | Ya existía (llegó antes por correo); se anotó que también llegó por Wallet |
| 400 | `{"error":"bad_request","detail":…}` | Falta un campo o no se entiende (el detalle dice cuál) |
| 401 | `{"error":"unauthorized"}` | Token mal copiado, sin `Bearer ` o revocado |
| 422 | `{"error":"unsupported_source"}` | `source: "notification"`: todavía no hay lector |

Cada petición con token válido queda en la tabla `ingest_events` de Supabase (con el error y el JSON recibido si falló), para revisar qué pasó.

## Cosas a saber

- **Montos distintos no se juntan.** Si el pago con Wallet y el correo traen montos distintos (propina agregada después, preautorización de gasolinera), quedan dos movimientos; descarta uno en Por revisar.
- **Dos pagos iguales seguidos** (dos cafés del mismo precio en días seguidos) quedan como dos: una misma fuente nunca se junta consigo misma.
- **Empates:** si el pago coincide igual de cerca con dos movimientos, se crea en Por revisar con "Posible duplicado" para que decidas.
- **Revocar:** Más → Atajos de iPhone → toca el token → mantén presionado **Revocar token**. Los atajos que lo usen dejan de funcionar al instante.
- **Notificaciones de Santander:** la fuente `notification` ya se recibe y se guarda en `ingest_events`, pero no crea movimientos hasta tener ejemplos reales con qué escribir su lector.
