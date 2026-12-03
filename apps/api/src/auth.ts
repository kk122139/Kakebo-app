import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Controller,
  Post,
  Body,
  UseGuards,
  Req,
  Get,
  BadRequestException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ApiTags, ApiBearerAuth } from "@nestjs/swagger";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { createTransport } from "nodemailer";
import { db, transaction, event } from "./db";
import {
  RegisterDto,
  LoginDto,
  TokenDto,
  RecoveryEmailDto,
  ResetPasswordDto,
} from "./dto";
export const secret = () => process.env.JWT_SECRET!;
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export async function session(userId: string, c: any) {
  const refreshToken = randomBytes(48).toString("hex");
  await c.query(
    "INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES($1,$2,$3,now()+interval '30 days')",
    [randomUUID(), userId, hash(refreshToken)],
  );
  return {
    accessToken: jwt.sign({ sub: userId }, secret(), {
      expiresIn: "15m",
      issuer: "kakebo",
      audience: "kakebo-mobile",
    }),
    refreshToken,
  };
}
@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    try {
      const token = req.headers.authorization?.split(" ");
      if (token?.[0] !== "Bearer") throw Error();
      const data = jwt.verify(token[1], secret(), {
        algorithms: ["HS256"],
        issuer: "kakebo",
        audience: "kakebo-mobile",
      });
      if (typeof data === "string" || !data.sub) throw Error();
      req.userId = data.sub;
      return true;
    } catch {
      throw new UnauthorizedException("Sesión inválida o expirada");
    }
  }
}
@ApiTags("Autenticación")
@Controller("auth")
export class AuthController {
  @Post("register") async register(@Body() dto: RegisterDto) {
    const password = await bcrypt.hash(dto.password, 12);
    return transaction(async (c) => {
      const id = randomUUID();
      try {
        await c.query(
          "INSERT INTO users(id,email,name,password_hash) VALUES($1,$2,$3,$4)",
          [id, dto.email.trim().toLowerCase(), dto.name, password],
        );
      } catch (e: any) {
        if (e.code === "23505")
          throw new (await import("@nestjs/common")).ConflictException(
            "El correo ya está registrado",
          );
        throw e;
      }
      await event(c, id, "account.created", {});
      return session(id, c);
    });
  }
  @Post("login") async login(@Body() dto: LoginDto) {
    const { rows } = await db.query("SELECT * FROM users WHERE email=$1", [
      dto.email.trim().toLowerCase(),
    ]);
    if (
      !rows[0] ||
      !(await bcrypt.compare(dto.password, rows[0].password_hash))
    )
      throw new UnauthorizedException("Correo o contraseña incorrectos");
    return transaction((c) => session(rows[0].id, c));
  }
  @Post("refresh") async refresh(@Body() dto: TokenDto) {
    return transaction(async (c) => {
      const { rows } = await c.query(
        "DELETE FROM sessions WHERE token_hash=$1 AND expires_at>now() RETURNING user_id",
        [hash(dto.refreshToken)],
      );
      if (!rows[0]) throw new UnauthorizedException("Vuelve a iniciar sesión");
      return session(rows[0].user_id, c);
    });
  }
  @Post("forgot-password") async forgotPassword(@Body() dto: RecoveryEmailDto) {
    const user = process.env.GMAIL_SMTP_USER?.trim();
    const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
    const key = process.env.RESEND_API_KEY?.trim();
    const sender = process.env.PASSWORD_RESET_FROM?.trim();
    if (!(key && sender) && !(user && pass)) {
      throw new ServiceUnavailableException(
        "El envío de códigos aún no está configurado",
      );
    }
    const email = dto.email.toLowerCase();
    const code = randomBytes(8).toString("hex");
    const { rowCount } = await db.query(
      `UPDATE users SET reset_code_hash=$2, reset_code_expires_at=now()+interval '15 minutes'
       WHERE email=$1 AND (reset_code_expires_at IS NULL
         OR reset_code_expires_at <= now()+interval '14 minutes')`,
      [email, hash(code)],
    );
    if (rowCount) {
      const message = {
        to: email,
        subject: "Código para recuperar tu contraseña de Kakebo",
        text: `Tu código es ${code}. Vence en 15 minutos. Si no lo solicitaste, ignora este correo.`,
      };
      const send =
        key && sender
          ? fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${key}`,
                "Content-Type": "application/json",
              },
              signal: AbortSignal.timeout(8000),
              body: JSON.stringify({ ...message, from: sender }),
            }).then((response) => {
              if (!response.ok) throw new Error();
            })
          : createTransport({
              host: "smtp.gmail.com",
              port: 465,
              secure: true,
              auth: { user, pass },
              connectionTimeout: 5000,
              greetingTimeout: 5000,
              socketTimeout: 10000,
            }).sendMail({
              ...message,
              from: { name: "Kakebo", address: user! },
            });
      void send.catch(() =>
        console.error("Falló el envío del código de recuperación"),
      );
    }
    return { ok: true };
  }
  @Post("reset-password") async resetPassword(@Body() dto: ResetPasswordDto) {
    const email = dto.email.toLowerCase();
    const codeHash = hash(dto.code.toLowerCase());
    const password = await bcrypt.hash(dto.password, 12);
    return transaction(async (c) => {
      const { rows } = await c.query(
        `UPDATE users SET password_hash=$3, reset_code_hash=NULL, reset_code_expires_at=NULL
         WHERE email=$1 AND reset_code_hash=$2 AND reset_code_expires_at>now() RETURNING id`,
        [email, codeHash, password],
      );
      if (!rows[0])
        throw new BadRequestException("El código es incorrecto o venció");
      await c.query("DELETE FROM sessions WHERE user_id=$1", [rows[0].id]);
      return { ok: true };
    });
  }
  @Post("logout") async logout(@Body() dto: TokenDto) {
    await db.query("DELETE FROM sessions WHERE token_hash=$1", [
      hash(dto.refreshToken),
    ]);
    return { ok: true };
  }
  @ApiBearerAuth() @UseGuards(AuthGuard) @Get("me") async me(@Req() req: any) {
    return (
      await db.query("SELECT id,email,name,objective FROM users WHERE id=$1", [
        req.userId,
      ])
    ).rows[0];
  }
}
