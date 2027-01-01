const { Agent, User, Account, Lob, Carrier, Policy } = require('../models');
const { parseDateOnly } = require('../utils/dates');

const text = (value) => String(value ?? '').trim();
const userKey = (user) => JSON.stringify([user.email, user.firstName]);

/** Drops blank values so an empty cell never overwrites stored data. */
const withoutBlanks = (object) =>
  Object.fromEntries(Object.entries(object).filter(([, value]) => value !== '' && value != null));

/** Converts a raw sheet row. Returns { error } when the row cannot be stored. */
function toRecord(row) {
  const record = {
    agent: text(row.agent),
    account: text(row.account_name),
    category: text(row.category_name),
    company: text(row.company_name),
    user: {
      firstName: text(row.firstname),
      email: text(row.email).toLowerCase(),
      dob: parseDateOnly(row.dob),
      address: text(row.address),
      phone: text(row.phone),
      state: text(row.state),
      zipCode: text(row.zip),
      gender: text(row.gender),
      userType: text(row.userType),
    },
    policy: {
      policyNumber: text(row.policy_number),
      startDate: parseDateOnly(row.policy_start_date),
      endDate: parseDateOnly(row.policy_end_date),
    },
  };

  const required = {
    agent: record.agent,
    firstname: record.user.firstName,
    email: record.user.email,
    account_name: record.account,
    category_name: record.category,
    company_name: record.company,
    policy_number: record.policy.policyNumber,
    policy_start_date: record.policy.startDate,
    policy_end_date: record.policy.endDate,
  };
  const invalid = Object.keys(required).filter((name) => !required[name]);
  if (invalid.length) return { error: `Missing or invalid: ${invalid.join(', ')}` };

  const premium = text(row.premium_amount);
  if (premium !== '') {
    record.policy.premiumAmount = Number(premium);
    if (!Number.isFinite(record.policy.premiumAmount)) return { error: 'Missing or invalid: premium_amount' };
  }
  return { record };
}

const upsert = (filter, values = filter) => ({
  updateOne: { filter, update: { $set: values }, upsert: true },
});

/** Makes sure every name exists in a lookup collection. Returns a name -> _id map. */
async function upsertNames(Model, field, names) {
  const unique = [...new Set(names)];
  const { upsertedCount } = await Model.bulkWrite(unique.map((name) => upsert({ [field]: name })));
  const docs = await Model.find({ [field]: { $in: unique } }).lean();
  return { ids: new Map(docs.map((doc) => [doc[field], doc._id])), created: upsertedCount };
}

/** Stores a batch of records. Returns how many documents were created per collection. */
async function importBatch(records) {
  const [agents, lobs, carriers, userWrite] = await Promise.all([
    upsertNames(Agent, 'name', records.map((r) => r.agent)),
    upsertNames(Lob, 'categoryName', records.map((r) => r.category)),
    upsertNames(Carrier, 'companyName', records.map((r) => r.company)),
    User.bulkWrite(
      records.map(({ user }) =>
        upsert({ email: user.email, firstName: user.firstName }, withoutBlanks(user))
      )
    ),
  ]);

  const users = await User.find({ email: { $in: records.map((r) => r.user.email) } })
    .select('email firstName')
    .lean();
  const userIds = new Map(users.map((user) => [userKey(user), user._id]));

  const [accountWrite, policyWrite] = await Promise.all([
    Account.bulkWrite(
      records.map((r) => upsert({ userId: userIds.get(userKey(r.user)), accountName: r.account }))
    ),
    Policy.bulkWrite(
      records.map((r) =>
        upsert(
          { policyNumber: r.policy.policyNumber },
          {
            ...r.policy,
            agentId: agents.ids.get(r.agent),
            categoryId: lobs.ids.get(r.category),
            companyId: carriers.ids.get(r.company),
            userId: userIds.get(userKey(r.user)),
          }
        )
      )
    ),
  ]);

  return {
    agents: agents.created,
    users: userWrite.upsertedCount,
    accounts: accountWrite.upsertedCount,
    lobs: lobs.created,
    carriers: carriers.created,
    policies: policyWrite.upsertedCount,
  };
}

module.exports = { toRecord, importBatch };
