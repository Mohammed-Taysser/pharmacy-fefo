import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';

const toBoolean = ({ value }: { value: unknown }) =>
  value === 'true' || value === true;

export class QueryInventoryDto {
  /** Only products at/below reorder point (BR-18 threshold). */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  lowStock?: boolean;

  /** Only products with a batch inside a near-expiry window (BR-14). */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  nearExpiry?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}
