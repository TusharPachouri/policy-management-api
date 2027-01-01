const mongoose = require('mongoose');

async function connect(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  // Uploads rely on the unique indexes, so wait for them before taking requests.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}

module.exports = { connect, disconnect: () => mongoose.disconnect() };
