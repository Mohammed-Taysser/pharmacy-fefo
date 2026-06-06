import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class UpdateSettingsDto {
  /** Non-empty list of positive day-windows (BR-26); stored sorted descending. */
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsInt({ each: true })
  @Min(1, { each: true })
  nearExpiryThresholdsDays?: number[];

  @IsOptional()
  @IsBoolean()
  lowStockEnabled?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(23)
  digestSendHour?: number;

  /** IANA zone, e.g. `Africa/Cairo`; validated against the runtime (BR-26). */
  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @IsBoolean()
  autoQuarantineExpired?: boolean;
}
