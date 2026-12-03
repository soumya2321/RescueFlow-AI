import {
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel
} from '@microsoft/signalr';

export function startRealtimeNotifications(
  token: string
): () => void {

  const baseUrl =
    import.meta.env.VITE_API_BASE_URL ||
    (import.meta.env.DEV
      ? 'http://localhost:5055'
      : '/');

  const url =
    baseUrl.replace(/\/+$/, '') +
    '/api/hubs/notifications';

  const connection = new HubConnectionBuilder()
    .withUrl(url, {
      accessTokenFactory: () => token,
      withCredentials: false
    })
    .withAutomaticReconnect([
      0, 2000, 5000, 10000, 30000
    ])
    .configureLogging(LogLevel.None)
    .build();

  let disposed = false;
  let retry: number | undefined;

  const refresh = () => {
    if (disposed) return;

    window.dispatchEvent(
      new Event('rescueflow-notifications-changed')
    );
  };

  const scheduleRetry = () => {
    if (disposed || retry !== undefined) return;

    retry = window.setTimeout(() => {
      retry = undefined;
      void connect();
    }, 10000);
  };

  async function connect() {
    if (
      disposed ||
      connection.state !== HubConnectionState.Disconnected
    ) return;

    try {
      await connection.start();

      if (disposed) {
        await connection.stop();
        return;
      }

      refresh();
    } catch {
      scheduleRetry();
    }
  }

  connection.on('NotificationsChanged', refresh);
  connection.onreconnected(refresh);
  connection.onclose(scheduleRetry);

  void connect();

  return () => {
    disposed = true;

    if (retry !== undefined) {
      window.clearTimeout(retry);
    }

    connection.off('NotificationsChanged', refresh);

    void connection.stop().catch(() => {});
  };
}
