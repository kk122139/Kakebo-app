import { db } from "./db";
import { readFileSync } from "node:fs";
import { join } from "node:path";
(async () => {
  try {
    const url = process.env.DATABASE_URL;
    if (!url) {
      console.error("Falta DATABASE_URL en el entorno de la API.");
      process.exitCode = 1;
      return;
    }
    if (!/^postgres(?:ql)?:\/\//.test(url)) {
      console.error("DATABASE_URL debe contener la URI de PostgreSQL.");
      process.exitCode = 1;
      return;
    }
    await db.query(readFileSync(join(__dirname, "schema.sql"), "utf8"));
    console.log("Esquema instalado");
  } finally {
    await db.end();
  }
})().catch((error: { code?: string }) => {
  const code =
    typeof error?.code === "string" && /^[A-Z0-9_]{2,45}$/.test(error.code)
      ? error.code
      : undefined;
  const hints: Record<string, string> = {
    "28P01": "Copia de nuevo la URI con las credenciales actuales de Neon.",
    "28000": "Verifica el usuario y la conexión con TLS en Neon.",
    "3D000": "Verifica que la base de datos seleccionada exista en Neon.",
    "42501": "Selecciona un usuario con permiso para crear y modificar tablas.",
    ENOTFOUND: "Verifica que el servidor de la URI coincida con el de Neon.",
    EAI_AGAIN:
      "El servidor de PostgreSQL no se pudo resolver. Revisa la URI y reintenta.",
    ECONNREFUSED: "Verifica el servidor y puerto de PostgreSQL.",
    ETIMEDOUT: "Verifica la conectividad de Render a PostgreSQL.",
  };
  console.error(
    code
      ? `No se pudo instalar el esquema [${code}]. ${hints[code] ?? ""}`.trim()
      : "No se pudo instalar el esquema. Revisa la URI de PostgreSQL y su configuración TLS.",
  );
  process.exitCode = 1;
});
