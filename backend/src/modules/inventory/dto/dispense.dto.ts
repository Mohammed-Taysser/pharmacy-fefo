import { IsEnum, IsInt, IsOptional, IsUUID, Min } from 'class-validator';

import { ReceiveUnit } from './receive-batch.dto';

export class DispenseDto {
  @IsUUID()
  productId!: string;

  @IsInt()
  @Min(1)
  quantity!: number;

  /** Interpret `quantity` as base units (default) or whole packs (BR-2). */
  @IsOptional()
  @IsEnum(ReceiveUnit)
  unit?: ReceiveUnit;
}
