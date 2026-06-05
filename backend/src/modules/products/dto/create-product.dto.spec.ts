import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { CreateProductDto } from './create-product.dto';

// BR-1: stock math is in base units; unitsPerPack must be ≥ 1.
describe('CreateProductDto — BR-1 (unitsPerPack ≥ 1)', () => {
  const base = { name: 'Amoxicillin', form: 'CAPSULE' };

  const errorsFor = (payload: Record<string, unknown>) =>
    validate(plainToInstance(CreateProductDto, payload));

  it('rejects unitsPerPack below 1 (BR-1)', async () => {
    const errors = await errorsFor({ ...base, unitsPerPack: 0 });
    expect(errors.map((e) => e.property)).toContain('unitsPerPack');
  });

  it('rejects a non-integer unitsPerPack (BR-1)', async () => {
    const errors = await errorsFor({ ...base, unitsPerPack: 2.5 });
    expect(errors.map((e) => e.property)).toContain('unitsPerPack');
  });

  it('accepts unitsPerPack ≥ 1 (BR-1)', async () => {
    const errors = await errorsFor({ ...base, unitsPerPack: 100 });
    expect(errors).toHaveLength(0);
  });

  it('allows omitting unitsPerPack (defaults to 1 at persistence) (BR-1)', async () => {
    const errors = await errorsFor(base);
    expect(errors).toHaveLength(0);
  });
});
