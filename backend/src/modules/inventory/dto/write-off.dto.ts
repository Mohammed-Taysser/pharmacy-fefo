import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class WriteOffDto {
  @IsUUID()
  batchId!: string;

  /** Base units to remove from the lot. */
  @IsInt()
  @Min(1)
  quantityUnits!: number;

  /**
   * Mandatory per BR-16 — validated in the service so a blank/missing reason
   * surfaces as `422 REASON_REQUIRED` rather than a generic validation error.
   */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
