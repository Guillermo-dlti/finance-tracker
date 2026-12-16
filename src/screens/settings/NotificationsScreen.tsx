import { BackHeader } from '../../components/BackHeader'
import { GroupedSection } from '../../components/GroupedSection'
import { QueryState } from '../../components/QueryState'
import { SwitchRow } from '../../components/SwitchRow'
import {
  DEFAULT_PREFERENCES,
  useNotificationPreferences,
  usePushDevice,
  useSavePreference,
  useSendTestNotification,
  type NotificationPreferences,
  type TestResult,
} from '../../data/notifications'
import { isIOSDevice } from '../../pwa/pushSupport'

type TypeKey = Exclude<keyof NotificationPreferences, 'hide_amounts'>

/** One switch per notification type, in the order they matter day to day. */
const NOTIFICATION_TYPES: { key: TypeKey; title: string; subtitle: string }[] = [
  {
    key: 'new_review',
    title: 'Movimientos por revisar',
    subtitle: 'Al importar una compra o un depósito desde Gmail',
  },
  {
    key: 'unrecognized_email',
    title: 'Correos no reconocidos',
    subtitle: 'Cuando un correo de Santander no se pudo leer',
  },
  {
    key: 'budget',
    title: 'Presupuesto',
    subtitle: 'Al llegar al 80 % y al pasar el 100 % de lo que puedes gastar',
  },
  {
    key: 'card',
    title: 'Tarjeta de crédito',
    subtitle: 'Un día antes del corte y el día de pago',
  },
  { key: 'weekly', title: 'Resumen semanal', subtitle: 'Domingo a las 6 p. m.' },
  { key: 'month_start', title: 'Inicio de mes', subtitle: 'El día 1, con lo que puedes gastar' },
]

/** Más → Notificaciones: turn push on for this device and choose what to receive. */
export function NotificationsScreen() {
  const device = usePushDevice()

  return (
    <main className="screen">
      <BackHeader title="Notificaciones" backTo="/mas" backLabel="Más" />
      {device.state.isPending || device.state.error ? (
        <QueryState
          skeleton="rows"
          error={device.state.error}
          onRetry={() => device.state.refetch()}
        />
      ) : device.state.data.subscribed ? (
        <Settings deactivate={device.deactivate} deactivating={device.deactivating} />
      ) : (
        <Activation device={device} />
      )}
    </main>
  )
}

function Activation({ device }: { device: ReturnType<typeof usePushDevice> }) {
  const { support, configured } = device.state.data!

  if (support === 'needs-install') {
    return (
      <GroupedSection title="Agrega Stack a tu pantalla de inicio" padded>
        <p className="notifications-intro">
          En el iPhone, las notificaciones solo llegan a la app abierta desde su ícono, no desde
          Safari.
        </p>
        <ol className="notifications-steps">
          <li>En Safari, toca Compartir.</li>
          <li>Elige “Agregar a pantalla de inicio”.</li>
          <li>Abre Stack desde el ícono y vuelve aquí.</li>
        </ol>
      </GroupedSection>
    )
  }

  if (support === 'unsupported') {
    const ios = isIOSDevice(navigator.userAgent, navigator.platform, navigator.maxTouchPoints ?? 0)
    return (
      <GroupedSection title="No disponible" padded>
        <p className="notifications-intro">
          {ios
            ? 'Tu iPhone necesita iOS 16.4 o posterior para recibir notificaciones. Actualízalo en Ajustes → General → Actualización de software.'
            : 'Este navegador no puede recibir notificaciones.'}
        </p>
      </GroupedSection>
    )
  }

  if (support === 'denied') {
    return (
      <GroupedSection title="Notificaciones bloqueadas" padded>
        <p className="notifications-intro">
          Las notificaciones están bloqueadas. Actívalas en Ajustes → Notificaciones → Stack y
          vuelve a abrir la app.
        </p>
      </GroupedSection>
    )
  }

  return (
    <>
      <GroupedSection padded>
        <p className="notifications-intro">
          Recibe un aviso cuando llegue una compra por revisar, al acercarte a tu presupuesto,
          antes del corte de tu tarjeta y un resumen cada semana. Tú eliges cuáles.
        </p>
      </GroupedSection>
      <button
        type="button"
        className="button button--primary"
        onClick={device.activate}
        disabled={!configured || device.activating}
      >
        {device.activating ? 'Activando…' : 'Activar notificaciones'}
      </button>
      {!configured && (
        <p className="alert" role="alert">
          Falta configurar la clave pública de notificaciones en esta versión de la app.
        </p>
      )}
      {device.activateError && (
        <p className="alert" role="alert">
          No se pudieron activar las notificaciones. Cierra Stack, ábrela de nuevo e inténtalo
          otra vez.
        </p>
      )}
    </>
  )
}

function Settings({
  deactivate,
  deactivating,
}: {
  deactivate: () => void
  deactivating: boolean
}) {
  const preferences = useNotificationPreferences()
  const save = useSavePreference()
  const test = useSendTestNotification()
  const prefs = preferences.data ?? DEFAULT_PREFERENCES
  const loading = preferences.isPending

  return (
    <>
      <GroupedSection
        title="Avisos"
        footer="Los avisos automáticos llegan entre las 8:00 y las 22:00."
      >
        {NOTIFICATION_TYPES.map((type) => (
          <SwitchRow
            key={type.key}
            title={type.title}
            subtitle={type.subtitle}
            checked={prefs[type.key]}
            disabled={loading}
            onChange={(checked) => save.mutate({ [type.key]: checked })}
          />
        ))}
      </GroupedSection>

      <GroupedSection
        title="Privacidad"
        footer="Los avisos dirán, por ejemplo, “Compra en CAFETERIA” sin la cantidad."
      >
        <SwitchRow
          title="Ocultar montos en notificaciones"
          checked={prefs.hide_amounts}
          disabled={loading}
          onChange={(checked) => save.mutate({ hide_amounts: checked })}
        />
      </GroupedSection>

      {save.isError && (
        <p className="alert" role="alert">
          No se pudo guardar el cambio. Revisa tu conexión.
        </p>
      )}

      <GroupedSection title="Prueba" footer={testFooter(test.isPending, test.data, test.error)}>
        <button
          type="button"
          className="row row--action row--accent"
          onClick={() => test.mutate()}
          disabled={test.isPending}
        >
          <span className="row__title">
            {test.isPending ? 'Enviando…' : 'Enviar notificación de prueba'}
          </span>
        </button>
      </GroupedSection>

      <GroupedSection title="Este dispositivo">
        <button
          type="button"
          className="row row--action row--destructive"
          onClick={deactivate}
          disabled={deactivating}
        >
          <span className="row__title">
            {deactivating ? 'Desactivando…' : 'Desactivar en este dispositivo'}
          </span>
        </button>
      </GroupedSection>
    </>
  )
}

function testFooter(pending: boolean, data: TestResult | undefined, error: Error | null): string | undefined {
  if (pending) return undefined
  if (error) return 'No se pudo enviar. Revisa tu conexión e inténtalo de nuevo.'
  if (!data) return 'Te llega a todos los dispositivos donde activaste las notificaciones.'
  if (data.status === 'sent' && (data.delivered ?? 0) > 0) return 'Enviada. Debe llegar en unos segundos.'
  if (data.status === 'no_devices') return 'No hay dispositivos activados. Desactiva y vuelve a activar.'
  return 'No se pudo entregar. Desactiva y vuelve a activar las notificaciones.'
}
