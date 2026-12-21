# Plan: ocultar saldos con Face ID y ligar un cargo desde una persona

Dos cambios de interfaz, sin tocar Supabase (no hay tablas, vistas ni funciones nuevas: todo sale de lo que la app ya lee).

## 1. Ocultar saldos

Cortina de privacidad contra miradas ajenas, no seguridad: los saldos se siguen cargando como hoy y solo se tapan en pantalla.

- Estado en `src/features/privacy/`:
  - `balancePrivacy.ts`: funciones puras (revelado y su expiración a los 5 min) y el acceso a `localStorage` (`hideBalances`, `balancePasskey`).
  - `webauthn.ts`: registrar la passkey de plataforma (`navigator.credentials.create`, `platform`, `userVerification: 'required'`, `residentKey: 'preferred'`, `rp.id` = dominio) y verificar (`navigator.credentials.get` con `allowCredentials` de ese id). La verificación es solo local: nadie valida la firma.
  - `BalancePrivacyProvider` + `useBalancePrivacy()`: oculto / revelado, se vuelve a ocultar al pasar a segundo plano (`visibilitychange`) y a los 5 min. Si el registro o la verificación fallan, una hoja con el motivo y solo "Configurar Face ID" (sin respaldo de mantener presionado). Sin WebAuthn, los saldos se muestran y el ajuste se deshabilita. Cancelar Face ID no hace nada.
- Activo por defecto. Más → Ajustes: interruptor "Ocultar saldos"; encenderlo registra la passkey (Face ID); apagarlo pide Face ID si están ocultos. Si no hay passkey, el primer toque en el ojo la registra.
- `AccountCard` (carrusel de Inicio y detalle de cuenta): "$•••••" con el mismo tamaño, ojo tachado junto al saldo; al revelar, blur → nítido en 250 ms. Ojo y saldo son botones propios; el resto de la tarjeta sigue abriendo el detalle (en el carrusel, una capa de toque debajo de la cara, para no anidar botones).
- Al cerrar sesión se borran el id de la passkey y el estado.
- Pruebas del estado (expiración, segundo plano, WebAuthn simulado, respaldo) y de la tarjeta.

## 2. Ligar un cargo desde una persona

- Botón "Ligar un cargo" en la persona (no archivada). Los botones quedan en dos columnas; si sobra uno, ocupa el ancho completo.
- Hoja "Ligar un cargo": `MonthStepper` (límites de Movimientos), buscador por descripción y la lista de gastos confirmados del mes. Se excluyen ingresos, transferencias, los ya ligados a esta persona, los que ya reparten todo su monto y los pagos de deuda (ligarles una parte borraría el pago al guardar).
- Al elegir uno se abre el mismo formulario de edición con "¿Alguien te debe parte?" ya abierto y esta persona elegida (prefill `share`), y se guarda con el mismo `save_transaction`. Al cerrar, la persona muestra la deuda en "Te debe".
- Función pura `linkableExpenses` con pruebas.

## Etapas (un commit cada una)

1. Estado de privacidad y WebAuthn, con pruebas.
2. Saldos ocultos en las tarjetas, ajuste en Más, limpieza al cerrar sesión.
3. Ligar un cargo desde la persona, con pruebas.
4. `docs/diseno.md` con los dos patrones.
