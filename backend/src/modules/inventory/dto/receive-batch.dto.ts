import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

/** Quantity may be entered in base units or whole packs (BR-2). */
export enum ReceiveUnit {
  UNIT = 'UNIT',
  PACK = 'PACK',
}

export class ReceiveBatchDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  batchNumber!: string;

  /** ISO date (YYYY-MM-DD). Must not be in the past (BR-5). */
  @IsDateString()
  expiryDate!: string;

  @IsInt()
  @Min(1)
  quantity!: number;

  @IsOptional()
  @IsEnum(ReceiveUnit)
  unit?: ReceiveUnit;

  /** Per base unit, for inventory valuation only. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  costPrice?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  supplierName?: string;
}
