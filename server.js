import { openDb } from './server/db.js';
import { createApp } from './server/app.js';

const PORT = Number(process.env.PORT) || 3000;
// Endereço em que o servidor escuta (vazio = todas as interfaces). Atrás de um proxy reverso no mesmo
// host, use o endereço que só o proxy alcança (ver docs/DEPLOY.md).
const HOST = process.env.HOST || undefined;
const db = openDb();
const app = createApp({
  db,
  signupsPerHour: Number(process.env.SIGNUPS_PER_HOUR) || 5, // cadastros por IP por hora
});

app.listen(PORT, HOST, () => console.log(`Simulador de torno em http://${HOST || 'localhost'}:${PORT}`));
