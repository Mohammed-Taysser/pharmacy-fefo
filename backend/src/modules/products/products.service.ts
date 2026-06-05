import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BatchStatus, Prisma } from '@prisma/client';

import { AuditService } from '../../common/audit/audit.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../infra/prisma/prisma.service';

import { CreateProductDto } from './dto/create-product.dto';
import { QueryProductsDto } from './dto/query-products.dto';
import { UpdateProductDto } from './dto/update-product.dto';

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  /** ADMIN/MANAGER. Creates a catalog product for the caller's tenant. */
  async create(user: AuthUser, dto: CreateProductDto) {
    try {
      const product = await this.prisma.scoped.product.create({
        data: {
          // The extension injects tenantId at runtime; create() needs it statically.
          tenantId: user.tenantId,
          name: dto.name,
          genericName: dto.genericName,
          brand: dto.brand,
          form: dto.form,
          strength: dto.strength,
          barcode: dto.barcode,
          atcCode: dto.atcCode,
          unitsPerPack: dto.unitsPerPack,
          reorderPoint: dto.reorderPoint,
          isActive: dto.isActive,
        },
      });
      await this.audit.record({
        action: 'product.create',
        entityType: 'Product',
        entityId: product.id,
        after: product,
      });
      return product;
    } catch (err) {
      throw this.mapBarcodeConflict(err);
    }
  }

  /** Paginated list/search, tenant-scoped. Returns `{ data, page, limit, total }`. */
  async list(dto: QueryProductsDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;

    const where: Prisma.ProductWhereInput = {};
    if (dto.isActive !== undefined) where.isActive = dto.isActive;
    if (dto.q) {
      where.OR = [
        { name: { contains: dto.q, mode: 'insensitive' } },
        { genericName: { contains: dto.q, mode: 'insensitive' } },
        { brand: { contains: dto.q, mode: 'insensitive' } },
        { barcode: { contains: dto.q, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.scoped.product.findMany({
        where,
        orderBy: { name: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.scoped.product.count({ where }),
    ]);

    return { data, page, limit, total };
  }

  /** Product detail including current on-hand (BR-3). */
  async findOne(id: string) {
    const product = await this.prisma.scoped.product.findUnique({
      where: { id },
    });
    if (!product) throw new NotFoundException('Product not found');

    const onHand = await this.onHandUnits(id);
    return { ...product, onHand };
  }

  async update(id: string, dto: UpdateProductDto) {
    const before = await this.prisma.scoped.product.findUnique({
      where: { id },
    });
    if (!before) throw new NotFoundException('Product not found');

    try {
      const after = await this.prisma.scoped.product.update({
        where: { id },
        data: {
          name: dto.name,
          genericName: dto.genericName,
          brand: dto.brand,
          form: dto.form,
          strength: dto.strength,
          barcode: dto.barcode,
          atcCode: dto.atcCode,
          unitsPerPack: dto.unitsPerPack,
          reorderPoint: dto.reorderPoint,
          isActive: dto.isActive,
        },
      });
      await this.audit.record({
        action: 'product.update',
        entityType: 'Product',
        entityId: id,
        before,
        after,
      });
      return after;
    } catch (err) {
      throw this.mapBarcodeConflict(err);
    }
  }

  /**
   * BR-3: a product's on-hand is the sum of `quantityUnits` over its `ACTIVE`
   * batches only — `QUARANTINED` and `DEPLETED` are excluded. Reused by inventory.
   */
  async onHandUnits(productId: string): Promise<number> {
    const agg = await this.prisma.scoped.batch.aggregate({
      where: { productId, status: BatchStatus.ACTIVE },
      _sum: { quantityUnits: true },
    });
    return agg._sum.quantityUnits ?? 0;
  }

  /** Maps the (tenantId, barcode) unique violation to a 409. */
  private mapBarcodeConflict(err: unknown): unknown {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      return new ConflictException(
        'A product with this barcode already exists'
      );
    }
    return err;
  }
}
