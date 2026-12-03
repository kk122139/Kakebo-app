import { ValidateBy } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import {
  IsEmail,
  IsString,
  MinLength,
  MaxLength,
  IsInt,
  Min,
  Max,
  Matches,
  IsIn,
  IsOptional,
  IsUUID,
  IsBoolean,
} from "class-validator";
export class RecoveryEmailDto {
  @ApiProperty() @IsEmail() @MaxLength(254) email!: string;
}
export class PasswordDto extends RecoveryEmailDto {
  @ApiProperty()
  @IsString()
  @ValidateBy({
    name: "bcryptByteLimit",
    validator: {
      validate: (v: unknown) =>
        typeof v === "string" && Buffer.byteLength(v, "utf8") <= 72,
      defaultMessage: () => "Contraseña demasiado larga: máximo 72 bytes UTF-8",
    },
  })
  @MinLength(10)
  @MaxLength(72)
  password!: string;
}
export class RegisterDto extends PasswordDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) name!: string;
}
export class ResetPasswordDto extends PasswordDto {
  @ApiProperty() @Matches(/^[a-f0-9]{16}$/i) code!: string;
}
export class LoginDto {
  @ApiProperty() @IsEmail() email!: string;
  @ApiProperty() @IsString() @MaxLength(72) password!: string;
}
export class TokenDto {
  @ApiProperty()
  @IsString()
  @MinLength(30)
  @MaxLength(200)
  refreshToken!: string;
}
export class BudgetDto {
  @ApiProperty() @Matches(/^\d{4}-(0[1-9]|1[0-2])$/) month!: string;
  @ApiProperty() @IsInt() @Min(0) @Max(1000000000000) income!: number;
  @ApiProperty() @IsInt() @Min(0) @Max(1000000000000) fixed!: number;
  @ApiProperty() @IsInt() @Min(0) @Max(1000000000000) saving!: number;
  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  reuseAmounts?: boolean;
}
export class ExpenseDto {
  @ApiProperty({
    required: false,
    enum: [
      "Efectivo",
      "Tarjeta de débito",
      "Tarjeta de crédito",
      "Transferencia",
    ],
  })
  @IsOptional()
  @IsIn([
    "Efectivo",
    "Tarjeta de débito",
    "Tarjeta de crédito",
    "Transferencia",
  ])
  paymentMethod?: string;
  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  necessary?: boolean;
  @ApiProperty() @IsInt() @Min(1) @Max(1000000000000) amount!: number;
  @ApiProperty()
  @IsIn(["Supervivencia", "Ocio", "Cultura", "Extras"])
  category!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(200) description!: string;
  @ApiProperty()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/)
  date!: string;
}
export class GoalDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(100) name!: string;
  @ApiProperty() @IsInt() @Min(1) @Max(1000000000000) target!: number;
  @ApiProperty() @IsInt() @Min(0) @Max(1000000000000) saved!: number;
  @ApiProperty() @IsInt() @Min(1) @Max(1000000000000) monthly!: number;
}
export class ContributionDto {
  @ApiProperty() @IsInt() @Min(1) @Max(1000000000000) amount!: number;
}
export class SimulationDto {
  @ApiProperty() @IsInt() @Min(0) @Max(1000000000000) extra!: number;
}
export class ObjectiveDto {
  @ApiProperty()
  @IsIn([
    "Ahorrar más dinero",
    "Controlar mis gastos",
    "Planificar mis metas",
    "Conocer mis hábitos",
  ])
  objective!: string;
}
export class CloseDto {
  @ApiProperty() @Matches(/^\d{4}-(0[1-9]|1[0-2])$/) month!: string;
  @ApiProperty() @IsString() @MaxLength(2000) reflection!: string;
}
