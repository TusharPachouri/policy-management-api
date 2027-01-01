const { User, Policy } = require('../models');

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const join = (from, localField, as) => [
  { $lookup: { from, localField, foreignField: '_id', as } },
  { $unwind: { path: `$${as}`, preserveNullAndEmptyArrays: true } },
];

/** Finds the policies of every user whose first name contains `username`. */
async function searchByUsername(username, { page, limit }) {
  const users = await User.find({ firstName: new RegExp(escapeRegex(username), 'i') })
    .select('_id')
    .lean();
  const filter = { userId: { $in: users.map((user) => user._id) } };

  const [total, policies] = await Promise.all([
    Policy.countDocuments(filter),
    Policy.find(filter)
      .sort({ startDate: -1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('userId', '-createdAt -updatedAt')
      .populate('categoryId', 'categoryName')
      .populate('companyId', 'companyName')
      .populate('agentId', 'name')
      .lean(),
  ]);

  const data = policies.map(({ userId, categoryId, companyId, agentId, ...policy }) => ({
    ...policy,
    user: userId,
    category: categoryId,
    company: companyId,
    agent: agentId,
  }));
  return { page, limit, total, data };
}

/** Groups policies by user: count, total premium, covered period and the policies themselves. */
async function aggregateByUser({ page, limit }) {
  const [result] = await Policy.aggregate([
    {
      $group: {
        _id: '$userId',
        totalPolicies: { $sum: 1 },
        totalPremium: { $sum: '$premiumAmount' },
        firstStartDate: { $min: '$startDate' },
        lastEndDate: { $max: '$endDate' },
      },
    },
    {
      $facet: {
        meta: [{ $count: 'total' }],
        data: [
          { $sort: { totalPolicies: -1, _id: 1 } },
          { $skip: (page - 1) * limit },
          { $limit: limit },
          // Joins run after paging, so only the users on this page are looked up.
          ...join('users', '_id', 'user'),
          {
            $lookup: {
              from: 'policies',
              localField: '_id',
              foreignField: 'userId',
              as: 'policies',
              pipeline: [
                { $sort: { startDate: -1, _id: 1 } },
                ...join('lobs', 'categoryId', 'category'),
                ...join('carriers', 'companyId', 'company'),
                {
                  $project: {
                    _id: 0,
                    policyNumber: 1,
                    startDate: 1,
                    endDate: 1,
                    premiumAmount: 1,
                    category: '$category.categoryName',
                    company: '$company.companyName',
                  },
                },
              ],
            },
          },
          {
            $project: {
              _id: 0,
              user: { _id: '$_id', firstName: '$user.firstName', email: '$user.email' },
              totalPolicies: 1,
              totalPremium: { $round: ['$totalPremium', 2] },
              firstStartDate: 1,
              lastEndDate: 1,
              policies: 1,
            },
          },
        ],
      },
    },
  ]);
  return { page, limit, total: result.meta[0]?.total ?? 0, data: result.data };
}

module.exports = { searchByUsername, aggregateByUser };
