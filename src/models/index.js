const mongoose = require('mongoose');

const { Schema } = mongoose;
const { ObjectId } = Schema.Types;
const options = { timestamps: true, versionKey: false };

const agentSchema = new Schema(
  { name: { type: String, required: true, unique: true } },
  options
);

const userSchema = new Schema(
  {
    firstName: { type: String, required: true },
    dob: Date,
    address: String,
    phone: String,
    state: String,
    zipCode: String,
    email: { type: String, required: true, lowercase: true },
    gender: String,
    userType: String,
  },
  options
);
// The sheet contains different people sharing an email, so email alone is not an identity.
userSchema.index({ email: 1, firstName: 1 }, { unique: true });

const accountSchema = new Schema(
  {
    accountName: { type: String, required: true },
    userId: { type: ObjectId, ref: 'User', required: true },
  },
  options
);
accountSchema.index({ userId: 1, accountName: 1 }, { unique: true });

const lobSchema = new Schema(
  { categoryName: { type: String, required: true, unique: true } },
  options
);

const carrierSchema = new Schema(
  { companyName: { type: String, required: true, unique: true } },
  options
);

const policySchema = new Schema(
  {
    policyNumber: { type: String, required: true, unique: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    premiumAmount: Number,
    categoryId: { type: ObjectId, ref: 'Lob', required: true },
    companyId: { type: ObjectId, ref: 'Carrier', required: true },
    userId: { type: ObjectId, ref: 'User', required: true, index: true },
    agentId: { type: ObjectId, ref: 'Agent', required: true },
  },
  options
);

// Messages waiting for their time. Stored so they survive a server restart.
const scheduledMessageSchema = new Schema(
  {
    message: { type: String, required: true },
    runAt: { type: Date, required: true, index: true },
  },
  options
);

const messageSchema = new Schema(
  {
    message: { type: String, required: true },
    scheduledFor: { type: Date, required: true },
    insertedAt: { type: Date, required: true },
  },
  { versionKey: false }
);

module.exports = {
  Agent: mongoose.model('Agent', agentSchema, 'agents'),
  User: mongoose.model('User', userSchema, 'users'),
  Account: mongoose.model('Account', accountSchema, 'accounts'),
  Lob: mongoose.model('Lob', lobSchema, 'lobs'),
  Carrier: mongoose.model('Carrier', carrierSchema, 'carriers'),
  Policy: mongoose.model('Policy', policySchema, 'policies'),
  ScheduledMessage: mongoose.model('ScheduledMessage', scheduledMessageSchema, 'scheduled_messages'),
  Message: mongoose.model('Message', messageSchema, 'messages'),
};
