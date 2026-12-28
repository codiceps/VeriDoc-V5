import { buildApp } from './app.ts';
import { config } from './config.ts';
import { migrate } from './db.ts';
import { siapkanCa } from './sertifikat.ts';

await migrate();
await siapkanCa();
const app = await buildApp({ logger: true });
await app.listen({ port: config.PORT, host: '0.0.0.0' });
