import { PartialType } from '@nestjs/swagger';

import { CreateProductDto } from './create-product.dto';

/** All fields optional; same validators apply when a field is present. */
export class UpdateProductDto extends PartialType(CreateProductDto) {}
