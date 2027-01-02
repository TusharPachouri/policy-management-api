const { expect } = require('chai');
const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const SAMPLE = path.join(__dirname, '..', 'sample', 'policies.csv');

let mongo;
let app;
let db;
let models;
let messages;

before(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongo.getUri('policy_test');
  // Loaded after MONGO_URI is set, because the config is read on first require.
  app = require('../src/app')();
  db = require('../src/config/db');
  models = require('../src/models');
  messages = require('../src/services/message.service');
  await db.connect(process.env.MONGO_URI);
});

after(async () => {
  await db?.disconnect();
  await mongo?.stop();
});

beforeEach(() => Promise.all(Object.values(models).map((model) => model.deleteMany({}))));

const uploadSample = () => request(app).post('/api/upload').attach('file', SAMPLE);
const uploadText = (content, name = 'data.csv') =>
  request(app).post('/api/upload').attach('file', Buffer.from(content), name);

describe('POST /api/upload', () => {
  it('splits a CSV into six collections', async () => {
    const res = await uploadSample();
    expect(res.status).to.equal(201);
    expect(res.body).to.containSubset({
      totalRows: 4,
      importedRows: 4,
      skippedRows: 0,
      created: { agents: 2, users: 3, accounts: 3, lobs: 4, carriers: 2, policies: 4 },
    });

    const policy = await models.Policy.findOne({ policyNumber: 'DEMO-0003' }).lean();
    const user = await models.User.findById(policy.userId).lean();
    expect(user).to.containSubset({ firstName: 'Ravi Test', zipCode: '37011', phone: '5550100002' });
    expect(await models.Lob.findById(policy.categoryId).lean()).to.containSubset({ categoryName: 'Personal Auto' });
    expect(await models.Carrier.findById(policy.companyId).lean()).to.containSubset({ companyName: 'Example Insurance Co' });
  });

  it('does not duplicate data when the same file is uploaded again', async () => {
    await uploadSample();
    const res = await uploadSample();
    expect(Object.values(res.body.created).every((count) => count === 0)).to.equal(true);
    expect(await models.Policy.countDocuments()).to.equal(4);
  });

  it('reads XLSX files, including date cells', async () => {
    const res = await request(app).post('/api/upload').attach('file', SAMPLE.replace('.csv', '.xlsx'));
    expect(res.status).to.equal(201);
    expect(res.body).to.containSubset({ importedRows: 4, skippedRows: 0 });
    const policy = await models.Policy.findOne({ policyNumber: 'DEMO-0001' }).lean();
    expect(policy.startDate.toISOString()).to.equal('2024-01-15T00:00:00.000Z');
  });

  it('skips bad rows and reports them', async () => {
    const [header, first, second] = fs.readFileSync(SAMPLE, 'utf8').split(/\r?\n/);
    const res = await uploadText([header, first, second.replace('2024-03-01', '2024-02-31')].join('\n'));
    expect(res.body).to.containSubset({
      importedRows: 1,
      skippedRows: 1,
      errors: [{ row: 2, reason: 'Missing or invalid: policy_start_date' }],
    });
  });

  it('rejects unusable uploads', async () => {
    expect((await request(app).post('/api/upload')).status).to.equal(400);
    expect((await uploadText('hello', 'notes.txt')).status).to.equal(400);
    expect((await uploadText('agent,email\nA,b@example.com')).body.error).to.match(/Missing columns/);
    expect((await uploadText('')).status).to.equal(400);
    expect((await uploadText('not a workbook', 'broken.xlsx')).status).to.equal(400);
  });
});

describe('GET /api/policies', () => {
  beforeEach(uploadSample);

  it('finds policies by username, ignoring case', async () => {
    const res = await request(app).get('/api/policies/search').query({ username: 'asha' });
    expect(res.status).to.equal(200);
    expect(res.body.total).to.equal(2);
    expect(res.body.data[0]).to.containSubset({
      policyNumber: 'DEMO-0002',
      user: { firstName: 'Asha Demo' },
      category: { categoryName: 'Homeowners' },
      company: { companyName: 'Sample Mutual' },
      agent: { name: 'Agent One' },
    });
  });

  it('treats the username as plain text, not a pattern', async () => {
    const res = await request(app).get('/api/policies/search').query({ username: '.*' });
    expect(res.body.total).to.equal(0);
  });

  it('validates query parameters', async () => {
    expect((await request(app).get('/api/policies/search')).status).to.equal(400);
    expect((await request(app).get('/api/policies/aggregate?limit=0')).status).to.equal(400);
  });

  it('aggregates policies per user', async () => {
    const res = await request(app).get('/api/policies/aggregate');
    expect(res.body.total).to.equal(3);
    expect(res.body.data[0]).to.containSubset({
      user: { firstName: 'Asha Demo' },
      totalPolicies: 2,
      totalPremium: 1801.33,
      policies: [{ policyNumber: 'DEMO-0002' }, { policyNumber: 'DEMO-0001' }],
    });
  });
});

describe('browser access', () => {
  it('answers a preflight request', async () => {
    const res = await request(app).options('/api/messages');
    expect(res.status).to.equal(204);
    expect(res.headers['access-control-allow-origin']).to.equal('*');
    expect(res.headers['access-control-allow-headers']).to.equal('Content-Type');
  });
});

describe('Vercel entry point', () => {
  it('delivers due messages when a request comes in', async () => {
    await models.ScheduledMessage.create({ message: 'Due', runAt: new Date(Date.now() - 1000) });
    const res = await request(require('../api')).get('/api/messages');
    expect(res.status).to.equal(200);
    expect(res.body).to.have.length(1);
    expect(res.body[0].message).to.equal('Due');
  });
});

describe('/api/messages', () => {
  it('inserts the message only once its time has come', async () => {
    const res = await request(app)
      .post('/api/messages')
      .send({ message: 'Renewal reminder', day: '2099-01-03', time: '10:30' });
    expect(res.status).to.equal(201);

    const runAt = new Date(2099, 0, 3, 10, 30);
    await messages.deliverDue(new Date(runAt - 1000));
    expect(await models.Message.countDocuments()).to.equal(0);

    await messages.deliverDue(runAt);
    await messages.deliverDue(runAt);
    const stored = await models.Message.find().lean();
    expect(stored).to.have.length(1);
    expect(stored[0]).to.containSubset({ message: 'Renewal reminder', scheduledFor: runAt });
    expect(await models.ScheduledMessage.countDocuments()).to.equal(0);
  });

  it('reads day and time in the time zone of the caller', async () => {
    const res = await request(app)
      .post('/api/messages')
      .send({ message: 'x', day: '2099-01-03', time: '10:30', utcOffsetMinutes: 330 });
    expect(res.body.scheduledFor).to.equal('2099-01-03T05:00:00.000Z');
  });

  for (const body of [
    {},
    { message: 'x', day: '2099-01-01', time: '10:00', utcOffsetMinutes: 'IST' },
    { message: 'x', day: '2099-02-30', time: '10:00' },
    { message: 'x', day: '2099-01-01', time: '25:00' },
    { message: 'x', day: '2020-01-01', time: '10:00' },
  ]) {
    it(`rejects ${JSON.stringify(body)}`, async () => {
      expect((await request(app).post('/api/messages').send(body)).status).to.equal(400);
    });
  }
});
