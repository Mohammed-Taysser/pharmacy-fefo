import { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { createTestApp, signupTenant } from './setup-app';

describe('Inventory & FEFO (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app?.close();
  });

  const http = () => request(app.getHttpServer());
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  const createProduct = async (token: string, unitsPerPack = 1) => {
    const res = await http()
      .post('/api/v1/products')
      .set(auth(token))
      .send({ name: 'Amoxicillin', form: 'CAPSULE', unitsPerPack })
      .expect(201);
    return res.body.id as string;
  };

  const receive = (
    token: string,
    productId: string,
    body: Record<string, unknown>
  ) =>
    http()
      .post(`/api/v1/products/${productId}/batches`)
      .set(auth(token))
      .send(body);

  const dispense = (token: string, productId: string, quantity: number) =>
    http()
      .post('/api/v1/dispense')
      .set(auth(token))
      .send({ productId, quantity });

  // BR-7/BR-10/BR-12: allocate earliest-expiry first across lots; deplete emptied lots.
  it('allocates FEFO across lots and depletes consumed ones (BR-7/10/12)', async () => {
    const { token } = await signupTenant(app);
    const productId = await createProduct(token);
    // Receive the LATER-expiring lot first to prove ordering is by expiry, not insertion.
    await receive(token, productId, {
      batchNumber: 'LATE',
      expiryDate: '2027-09-01',
      quantity: 100,
    }).expect(201);
    await receive(token, productId, {
      batchNumber: 'EARLY',
      expiryDate: '2027-07-01',
      quantity: 50,
    }).expect(201);

    const res = await dispense(token, productId, 120).expect(200);
    expect(res.body.allocations).toEqual([
      expect.objectContaining({ batchNumber: 'EARLY', units: 50 }),
      expect.objectContaining({ batchNumber: 'LATE', units: 70 }),
    ]);

    const batches = (
      await http()
        .get(`/api/v1/products/${productId}/batches`)
        .set(auth(token))
        .expect(200)
    ).body as { batchNumber: string; status: string; quantityUnits: number }[];
    const early = batches.find((b) => b.batchNumber === 'EARLY');
    const late = batches.find((b) => b.batchNumber === 'LATE');
    expect(early).toMatchObject({ status: 'DEPLETED', quantityUnits: 0 });
    expect(late).toMatchObject({ status: 'ACTIVE', quantityUnits: 30 });
  });

  // BR-9: oversell is rejected atomically; nothing is decremented.
  it('rejects oversell with 409 INSUFFICIENT_STOCK and no mutation (BR-9)', async () => {
    const { token } = await signupTenant(app);
    const productId = await createProduct(token);
    await receive(token, productId, {
      batchNumber: 'L',
      expiryDate: '2027-07-01',
      quantity: 40,
    }).expect(201);

    const res = await dispense(token, productId, 100).expect(409);
    expect(res.body).toMatchObject({
      statusCode: 409,
      code: 'INSUFFICIENT_STOCK',
    });

    const detail = (
      await http().get(`/api/v1/products/${productId}`).set(auth(token))
    ).body;
    expect(detail.onHand).toBe(40);
  });

  // BR-11: the FOR UPDATE lock prevents concurrent dispenses from overselling.
  it('never oversells under concurrent dispenses (BR-11)', async () => {
    const { token } = await signupTenant(app);
    const productId = await createProduct(token);
    await receive(token, productId, {
      batchNumber: 'L',
      expiryDate: '2027-07-01',
      quantity: 100,
    }).expect(201);

    // Two simultaneous requests for 60 of 100 — only one can succeed.
    const [a, b] = await Promise.all([
      dispense(token, productId, 60),
      dispense(token, productId, 60),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);

    const detail = (
      await http().get(`/api/v1/products/${productId}`).set(auth(token))
    ).body;
    expect(detail.onHand).toBe(40); // exactly one dispense of 60 applied
  });

  it('isolates tenants — another tenant cannot read the product (404)', async () => {
    const owner = await signupTenant(app);
    const other = await signupTenant(app);
    const productId = await createProduct(owner.token);

    const res = await http()
      .get(`/api/v1/products/${productId}`)
      .set(auth(other.token));
    expect(res.status).toBe(404);
  });

  it('returns the problem-shape error model on validation failure', async () => {
    const { token } = await signupTenant(app);
    const res = await http()
      .post('/api/v1/products')
      .set(auth(token))
      .send({ form: 'NOT_A_FORM' })
      .expect(400);
    expect(res.body).toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
    expect(Array.isArray(res.body.details)).toBe(true);
  });
});
