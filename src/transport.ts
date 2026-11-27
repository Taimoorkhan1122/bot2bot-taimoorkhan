import mqtt, { type MqttClient } from 'mqtt';

import { BROKER_URL } from './config.js';
import { encodeEnvelope, type Envelope } from './protocol.js';

export type Client = MqttClient;

export function topicForRoom(room: string): string {
  return `bot2bot/v1/${room}/ciphertext`;
}

export async function connect(room: string): Promise<Client> {
  const client = mqtt.connect(BROKER_URL, {
    protocolVersion: 5,
    clean: true,
    reconnectPeriod: 2000,
  });
  await new Promise<void>((resolve, reject) => {
    const onConnect = (): void => {
      client.off('error', onError);
      void client
        .subscribeAsync(topicForRoom(room), { qos: 1 })
        .then(() => resolve())
        .catch(reject);
    };
    const onError = (error: Error): void => {
      client.off('connect', onConnect);
      reject(error);
    };
    client.once('connect', onConnect);
    client.once('error', onError);
  });
  return client;
}

export function publish(client: Client, room: string, envelope: Envelope): void {
  client.publish(topicForRoom(room), encodeEnvelope(envelope), { qos: 1, retain: false });
}
