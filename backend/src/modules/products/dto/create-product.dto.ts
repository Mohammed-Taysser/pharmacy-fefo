import { ProductForm } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateProductDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  genericName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  brand?: string;

  @IsEnum(ProductForm)
  form!: ProductForm;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  strength?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  barcode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  atcCode?: string;

  /** BR-1: stock math is in base units; pack size must be ≥ 1. Defaults to 1 if omitted. */
  @IsOptional()
  @IsInt()
  @Min(1)
  unitsPerPack?: number;

  /** BR-17: low-stock threshold in base units. */
  @IsOptional()
  @IsInt()
  @Min(0)
  reorderPoint?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
