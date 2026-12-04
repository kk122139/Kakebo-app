import "dotenv/config";
import { Pool, PoolClient } from "pg";
import {
  MongoClient,
  MongoParseError,
  MongoServerError,
  MongoServerSelectionError,
} from "mongodb";
import { randomUUID } from "node:crypto";
export const db = new Pool({ connectionString: process.env.DATABASE_URL });
export async function transaction<T>(
  fn: (c: PoolClient) => Promise<T>,
): Promise<T> {
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    const result = await fn(c);
    await c.query("COMMIT");
    return result;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
export async function event(
  c: PoolClient,
  userId: string,
  kind: string,
  payload: unknown,
) {
  await c.query(
    "INSERT INTO outbox(id,user_id,kind,payload) VALUES($1,$2,$3,$4)",
    [randomUUID(), userId, kind, JSON.stringify(payload)],
  );
}
export function startAudit() {
  let mongo: MongoClient | undefined;
  let indexReady = false;
  let pending: Promise<void> | undefined;
  let nextAttempt = 0;
  async function deliver() {
    try {
      mongo ??= new MongoClient(process.env.MONGODB_URI!, {
        serverSelectionTimeoutMS: 10000,
      });
      const collection = mongo.db("kakebo").collection("audit");
      if (!indexReady) {
        await collection.createIndex({ eventId: 1 }, { unique: true });
        indexReady = true;
        console.log("Auditoría de MongoDB conectada.");
      }
      const { rows } = await db.query(
        "SELECT * FROM outbox WHERE delivered_at IS NULL ORDER BY created_at LIMIT 100",
      );
      for (const row of rows) {
        await collection.updateOne(
          { eventId: row.id },
          {
            $setOnInsert: {
              eventId: row.id,
              userId: row.user_id,
              kind: row.kind,
              payload: row.payload,
              createdAt: row.created_at,
            },
          },
          { upsert: true },
        );
        await db.query("UPDATE outbox SET delivered_at=now() WHERE id=$1", [
          row.id,
        ]);
      }
    } catch (error) {
      nextAttempt = Date.now() + 30000;
      const hint =
        error instanceof MongoParseError
          ? "revisa el formato de MONGODB_URI"
          : error instanceof MongoServerError && error.code === 13
            ? "el usuario requiere permisos de escritura en la base kakebo"
            : error instanceof MongoServerError &&
                (error.code === 18 || error.code === 8000)
              ? "revisa el usuario y la contraseña de Atlas"
              : error instanceof MongoServerSelectionError
                ? "no hay un servidor accesible; revisa el host y Network Access en Atlas"
                : "revisa la conexión con Atlas y PostgreSQL";
      console.error(`Auditoría pendiente: ${hint}. Se reintentará.`);
    }
  }
  const timer = setInterval(() => {
    if (pending || Date.now() < nextAttempt) return;
    pending = deliver().finally(() => {
      pending = undefined;
    });
  }, 3000);
  return async () => {
    clearInterval(timer);
    await pending;
    await mongo?.close();
  };
}
